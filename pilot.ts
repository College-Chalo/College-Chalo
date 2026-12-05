import {bookingAlerts} from './alerts.ts';
import {createHash,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import type {DatabaseSync} from 'node:sqlite';
import {drivingReviews} from './driving.ts';
import {roles,check} from './domain.ts';

export function pilotService(db:DatabaseSync,launch=false){
  const list=(key:string)=>new Set((process.env[key]||'').toLowerCase().split(',').map(v=>v.trim()).filter(Boolean));
  const domains=list('PILOT_EMAIL_DOMAINS'), reviewers=list('PILOT_REVIEWERS');
  const mailbox=process.env.PILOT_TEST_MAILBOX, mailer=process.env.PILOT_SENDMAIL;
  const invites=list('PILOT_INVITED_EMAILS');
  const resend=process.env.RESEND_API_KEY, sender=process.env.PILOT_EMAIL_FROM;
  const inviteOnly=process.env.PILOT_INVITE_ONLY==='1'||!!invites.size;
  const admitted=(address:string)=>domains.has(address.split('@')[1])&&(!inviteOnly||invites.has(address));
  const email=(value:unknown)=>{
    const address=String(value??'').trim().toLowerCase();
    check(address.length<=254 && /^[a-z0-9][a-z0-9._+-]*@[a-z0-9.-]+$/.test(address) && domains.has(address.split('@')[1]),'Choose an allowed campus email address.');
    check(!inviteOnly||invites.has(address),'Choose an invited pilot email address.');
    return address;
  };
  if(!domains.size||!reviewers.size||[mailbox,mailer,resend].filter(Boolean).length!==1 || (resend&&!sender) || (inviteOnly&&!invites.size)||(mailbox&&process.env.NODE_ENV==='production'))
    throw Error('Configure pilot domains, reviewers and one permitted mail delivery method.');
  invites.forEach(email);
  reviewers.forEach(email);
  const moderators=list('PILOT_MODERATORS');
  moderators.forEach(email);
  db.exec(`
    CREATE TABLE IF NOT EXISTS pilot_identity(member INTEGER PRIMARY KEY REFERENCES member,email TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS pilot_code(email TEXT PRIMARY KEY,hash TEXT NOT NULL,issued INTEGER NOT NULL,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS role_request(id INTEGER PRIMARY KEY,member INTEGER NOT NULL REFERENCES pilot_identity(member),
      role TEXT NOT NULL CHECK(role IN ('Student','Faculty','Staff')),status TEXT NOT NULL DEFAULT 'Pending',
      requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,reviewer INTEGER REFERENCES pilot_identity(member),decided_at TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS pending_role ON role_request(member) WHERE status='Pending';`);
  // Only configured, role-approved pilot identities receive moderator controls.
  const syncModerators=()=>{
    db.exec('UPDATE member SET mod=0 WHERE mod<>0 AND id IN (SELECT member FROM pilot_identity)');
    for(const address of moderators)db.prepare('UPDATE member SET mod=1 WHERE affiliation=1 AND id=(SELECT member FROM pilot_identity WHERE email=?)').run(address);
  };
  transaction(()=>{
    syncModerators();
    const revoke=db.prepare('DELETE FROM session WHERE member=?');
    for(const identity of db.prepare('SELECT member,email FROM pilot_identity').all()){
      if(!admitted(String(identity.email)))revoke.run(identity.member);
    }
  });
  const driving=drivingReviews(db,launch);
  const digest=(code:string)=>createHash('sha256').update(code).digest('hex');
  function transaction<T>(fn:()=>T){
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result}catch(error){db.exec('ROLLBACK');throw error}
  }
  async function deliver(address:string,subject:string,text:string,key:string){
    const message='To: '+address+'\nSubject: '+subject+'\n\n'+text+'\n';
      if(mailbox){
        await mkdir(mailbox,{recursive:true,mode:0o700});
        await writeFile(join(mailbox,randomBytes(16).toString('hex')+'.eml'),message,{mode:0o600,flag:'wx'});
      }else if(resend){
        const response=await fetch('https://api.resend.com/emails',{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
          headers:{Authorization:'Bearer '+resend,'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},
          body:JSON.stringify({from:sender,to:[address],subject,text})
        });
        if(!response.ok)throw Error('Mail delivery failed.');
      }else await new Promise<void>((resolve,reject)=>{
        const child=spawn(mailer!,['-i','-t'],{stdio:['pipe','ignore','ignore'],timeout:15000});
        child.on('error',reject);child.stdin.on('error',reject);
        child.on('close',status=>status===0?resolve():reject(Error('Mail delivery failed.')));
        child.stdin.end(message);
      });
  }
  db.exec(`CREATE TRIGGER IF NOT EXISTS invalidate_pending_driving AFTER UPDATE OF driver_until,vehicle_until,suspended ON member
    BEGIN UPDATE driving_review SET status='Replaced' WHERE member=NEW.id AND status='Pending' AND
      (NEW.suspended=1 OR (kind='Driver' AND OLD.driver_until<>'' AND NEW.driver_until='') OR
       (kind='Vehicle' AND OLD.vehicle_until<>'' AND NEW.vehicle_until='')); END;`);
  const alerts=bookingAlerts(db,async(address,subject,text,key)=>{
    if(admitted(address))await deliver(address,subject,text,key);
  },process.env.PILOT_ORIGIN||'');
  async function sendCode(value:unknown){
    const address=email(value),code=randomBytes(12).toString('hex'),now=Date.now();
    const inserted=db.prepare(`INSERT INTO pilot_code VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE
      SET hash=excluded.hash,issued=excluded.issued,expires=excluded.expires WHERE pilot_code.issued<=?`)
      .run(address,digest(code),now,now+10*60000,now-60000);
    if(!inserted.changes)return;
    try{await deliver(address,'College Chalo sign-in code',code+'\n\nExpires in 10 minutes.','');
    }catch(error){db.prepare('DELETE FROM pilot_code WHERE email=? AND hash=?').run(address,digest(code));throw error}
  }
  function redeem(value:unknown,code:unknown){
    const address=email(value);
    return transaction(()=>{
      const used=db.prepare('DELETE FROM pilot_code WHERE email=? AND hash=? AND expires>?').run(address,digest(String(code).trim()),Date.now());
      check(used.changes,'Check the code or request a new one.');
      const known=db.prepare('SELECT member FROM pilot_identity WHERE email=?').get(address);
      if(known)return Number(known.member);
      const member=Number(db.prepare(`INSERT INTO member(name,role,mail,affiliation,adult,driver_until,vehicle_until,vehicle)
        VALUES(?,'',1,0,0,'','','')`).run('Member '+randomBytes(4).toString('hex')).lastInsertRowid);
      db.prepare('INSERT INTO pilot_identity VALUES(?,?)').run(member,address);
      return member;
    });
  }
  function identity(id:number){
    return db.prepare('SELECT i.email,m.role,m.affiliation,m.adult,m.suspended FROM pilot_identity i JOIN member m ON m.id=i.member WHERE m.id=?').get(id);
  }
  function handle(id:number,op:string,v:any){
    const user=identity(id);
    check(user&&!user.suspended,'Access unavailable.');
    const reviewer=reviewers.has(String(user.email));
    if(op==='pilot-status')return {email:user.email,role:user.role,approved:!!user.affiliation,reviewer,driving:user.affiliation?driving.status(id):null,
      latest:db.prepare('SELECT role,status,decided_at FROM role_request WHERE member=? ORDER BY id DESC LIMIT 1').get(id)};
    if(op==='pilot-request-role'){
      check(!user.affiliation&&roles.includes(v.role),'Choose a valid role before approval.');
      const inserted=db.prepare(`INSERT INTO role_request(member,role)
        SELECT id,? FROM member WHERE id=? AND affiliation=0 AND suspended=0
        AND NOT EXISTS(SELECT 1 FROM role_request WHERE member=? AND status='Pending')`).run(v.role,id,id);
      check(inserted.changes,'Check your existing role request.');return {};
    }
    if(op==='pilot-request-driving')return transaction(()=>driving.request(id,v));
    check(reviewer,'Access unavailable.');
    if(op==='pilot-driving-queue')return driving.queue(id);
    if(op==='pilot-driving-photo')return driving.photo(id,v.id);
    if(op==='pilot-decide-driving')return transaction(()=>driving.decide(id,v));
    if(op==='pilot-queue')return db.prepare(`SELECT r.id,r.role,i.email,r.requested_at FROM role_request r JOIN pilot_identity i
      ON i.member=r.member WHERE r.status='Pending' AND r.member<>? ORDER BY r.id`).all(id);
    check(op==='pilot-decide'&&['Approved','Rejected'].includes(v.decision));
    return transaction(()=>{
      const request=db.prepare("SELECT member,role FROM role_request WHERE id=? AND status='Pending' AND member<>?").get(v.id,id);
      check(request,'Access unavailable.');
      if(v.decision==='Approved'){
        check(v.adultConfirmed===true,'Check the adult eligibility before approval.');
        db.prepare('UPDATE member SET role=?,affiliation=1,adult=1 WHERE id=?').run(request.role,request.member);
      }
      if(v.decision==='Approved'){
        const display=String(v.displayName??'').trim();
        if(display){check(display.length<=50,'Choose a shorter display name.');db.prepare('UPDATE member SET name=? WHERE id=?').run(display,request.member);}
        syncModerators();
      }
      db.prepare('UPDATE role_request SET status=?,reviewer=?,decided_at=CURRENT_TIMESTAMP WHERE id=?').run(v.decision,id,v.id);
      return {};
    });
  }
  return {sendCode,redeem,identity,handle,alerts,sendSafety:deliver};
}
