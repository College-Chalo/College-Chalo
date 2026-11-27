import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';

export const roles=['Student','Faculty','Staff'];
export const stops=['Kharar Bus Stand','Khanpur Chowk','Gharuan Campus Gate'];
export function day(offset=0){return new Date(Date.now()+19800000+offset*86400000).toISOString().slice(0,10)}
export function check(ok:unknown,message='This match is unavailable. Review your settings or choose another ride.'){if(!ok)throw new Error(message)}
export function roleList(value:any=[]){
  check(Array.isArray(value)&&value.every(r=>roles.includes(r)),'Choose valid campus roles.');
  return [...new Set<string>(value.length?value:roles)];
}
function number(v:any,min:number,max:number){check(Number.isInteger(v)&&v>=min&&v<=max,'Check the route, seats and time.');return v}
function route(v:any){
  const a=number(v.a,0,2),b=number(v.b,0,2);
  check(a!==b&&typeof v.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.day)&&new Date(v.day+'T00:00Z').toISOString().startsWith(v.day),'Choose two different stops and a valid date.');
  return {a,b,day:v.day,minute:number(v.minute,0,1439)};
}
export function filters(v:any,user:any){
  check(['Any','Woman driver','Women-only ride'].includes(v.gender)&& (v.gender==='Any'||user.woman));
  return {...route(v),width:number(v.width,0,240),roles:roleList(v.roles),gender:v.gender};
}
export function database(path:string,seed=true){
  mkdirSync(dirname(path),{recursive:true});
  const db=new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
  if(!db.prepare('PRAGMA user_version').get()!.user_version){
    db.exec('BEGIN IMMEDIATE');
    try{
      db.exec(readFileSync(new URL('./migrations/001.sql',import.meta.url),'utf8'));
      if(seed){
        const ins=db.prepare('INSERT INTO member(id,name,role,woman,mail,affiliation,adult,driver_until,vehicle_until,vehicle,mod) VALUES(?,?,?,?,1,1,1,?,?,?,?)');
        for(const [id,name,role,woman,driver,mod] of [[1,'Meera','Faculty',1,1,0],[2,'Simran','Student',1,0,0],[3,'Kabir','Student',0,0,0],[4,'Aman','Staff',0,1,0],[5,'Noor','Staff',0,0,1]] as const){
          ins.run(id,name,role,woman,driver?day(365):'',driver?day(365):'',driver?'Demo blue hatchback · DEMO '+id:'',mod);
        }
        db.exec("INSERT INTO member(id,name,role,woman,mail,affiliation,adult,driver_until,vehicle_until,vehicle) VALUES(6,'Jas','Student',0,0,0,0,'','','Demo silver hatchback · DEMO 6')");
        db.prepare("INSERT INTO ride(driver,a,b,day,minute,capacity,roles,women) VALUES(1,0,2,?,480,2,'Faculty',0)").run(day(1));
      }
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  return db;
}
export function service(db:DatabaseSync){
  const one=(sql:string,...args:any[])=>db.prepare(sql).get(...args) as any;
  const all=(sql:string,...args:any[])=>db.prepare(sql).all(...args) as any[];
  const run=(sql:string,...args:any[])=>db.prepare(sql).run(...args);
  const member=(id:number)=>one('SELECT * FROM member WHERE id=?',id);
  const ride=(id:number)=>one('SELECT * FROM ride WHERE id=?',id);
  const free=(id:number)=>ride(id).capacity-one("SELECT count(*) n FROM booking WHERE ride=? AND status='Accepted'",id).n;
  const blocked=(a:number,b:number)=>!!one('SELECT 1 FROM block WHERE (actor=? AND other=?) OR (actor=? AND other=?)',a,b,b,a);
  const valid=(u:any)=>u&&u.mail&&u.affiliation&&u.adult&&!u.suspended;
  const approved=(u:any,date:string)=>valid(u)&&u.driver_until>=date&&u.vehicle_until>=date;
  const future=(r:any)=>Date.parse(r.day+'T00:00:00+05:30')+r.minute*60000>Date.now();
  const paused=()=>!!one('SELECT paused FROM setting').paused;
  const notes=(u:number,msg:string)=>run('INSERT INTO notice(member,message) VALUES(?,?)',u,msg);
  const active=(id:number)=>all("SELECT * FROM booking WHERE ride=? AND status IN ('Pending','Accepted')",id);
  function change(b:any,status:string){
    run('UPDATE booking SET status=? WHERE id=?',status,b.id);
    for(const u of [ride(b.ride).driver,b.passenger])notes(u,'Booking #'+b.id+' · '+status);
  }
  function eligible(r:any,p:any,f:any){
    const d=member(r.driver),direction=Math.sign(r.b-r.a);
    const pickup=r.minute+15*Math.abs(r.a-f.a);
    return !r.closed&&future(r)&&valid(p)&&approved(d,r.day)&&d.id!==p.id&&!blocked(d.id,p.id)
      &&r.roles.split(',').includes(p.role)&&f.roles.includes(d.role)&&(!r.women||(d.woman&&p.woman))
      &&(f.gender==='Any'||(p.woman&&d.woman&&(f.gender==='Woman driver'||r.women)))
      &&r.day===f.day&&Math.sign(f.b-f.a)===direction&&(f.a-r.a)*direction>=0&&(r.b-f.b)*direction>=0
      &&Math.abs(f.minute-pickup)<=f.width
      &&!active(r.id).some(b=>b.status==='Accepted'&&blocked(b.passenger,p.id));
  }
  function card(r:any){const d=member(r.driver);return {...r,driverName:d.name,driverRole:d.role,seats:free(r.id)}}
  function operate(u:any,op:string,v:any):any{
    const id=v.id??0;
    if(op==='home'){
      const {defaults,vehicle,...rest}=u;
      const bookings=all('SELECT b.* FROM booking b JOIN ride r ON r.id=b.ride WHERE b.passenger=? OR r.driver=? ORDER BY b.id DESC',u.id,u.id).map(b=>{
        const r=ride(b.ride),d=member(r.driver),mine=u.id===d.id,f=JSON.parse(b.filters);
        return {id:b.id,status:b.status,mine,other:mine?member(b.passenger).name:d.name,a:f.a,b:f.b,day:r.day,minute:r.minute+15*Math.abs(r.a-f.a),vehicle:b.status==='Accepted'?d.vehicle:null};
      });
      return {user:{...rest,defaults:JSON.parse(defaults)},offers:all('SELECT * FROM ride WHERE driver=? ORDER BY id DESC',u.id).map(card),bookings,notices:all('SELECT message FROM notice WHERE member=? ORDER BY id DESC LIMIT 30',u.id),paused:paused(),tomorrow:day(1),stops,roles,support:process.env.CAMPUS_SUPPORT||'',hours:process.env.SUPPORT_HOURS||''};
    }
    if(op==='identity'){
      const next=v.woman?1:0;
      if(!next && u.woman){
        check(!one("SELECT 1 FROM ride WHERE driver=? AND women=1 AND closed=0 AND day>=?",u.id,day()),'An accepted or open ride needs the current declaration. Close it first.');
        for(const b of all("SELECT * FROM booking WHERE passenger=? AND status IN ('Pending','Accepted')",u.id)){
          if(ride(b.ride).women||JSON.parse(b.filters).gender!=='Any'){
            check(b.status!=='Accepted','An accepted booking needs your declaration. Cancel it first.');change(b,'Unavailable');
          }
        }
        const d=JSON.parse(u.defaults);d.gender='Any';d.women=false;
        run('UPDATE member SET defaults=? WHERE id=?',JSON.stringify(d),u.id);
      }
      run('UPDATE member SET woman=? WHERE id=?',next,u.id);return;
    }
    if(op==='onboard'){
      check(!u.suspended);
      if(!one("SELECT 1 FROM incident WHERE actor=? AND kind='verification' AND resolved=0",u.id))
        run("INSERT INTO incident(actor,subject,kind,note) VALUES(?,?,'verification','Review fictional campus, age and driver records.')",u.id,u.id);
      return;
    }
    if(op==='defaults'){
      const prefs={drivers:roleList(v.drivers),passengers:roleList(v.passengers),gender:v.gender,women:!!v.women};
      check(['Any','Woman driver','Women-only ride'].includes(prefs.gender)&&(u.woman||(!prefs.women&&prefs.gender==='Any')));
      run('UPDATE member SET defaults=? WHERE id=?',JSON.stringify(prefs),u.id);return;
    }
    if(op==='search'){
      const f=filters(v,u);
      if(paused())return [];
      return all('SELECT * FROM ride WHERE day=? AND closed=0',f.day).filter(r=>eligible(r,u,f)&&free(r.id)>0&&!active(r.id).some(b=>b.passenger===u.id)).map(card);
    }
    if(op==='offer'||op==='edit'){
      check(!paused()&&valid(u));const rolesCsv=roleList(v.roles).join(','),women=Number(!!v.women);check(!women||u.woman);
      if(op==='offer'){
        const f=route(v);check(future(f)&&approved(u,f.day)&&f.minute+15*Math.abs(f.a-f.b)<1440);
        run('INSERT INTO ride(driver,a,b,day,minute,capacity,roles,women) VALUES(?,?,?,?,?,?,?,?)',u.id,f.a,f.b,f.day,f.minute,number(v.capacity,1,4),rolesCsv,women);
      }else{
        const r=ride(id);check(r?.driver===u.id&&!r.closed&&approved(u,r.day)&&future(r));
        run('UPDATE ride SET roles=?,women=? WHERE id=?',rolesCsv,women,id);
        for(const b of active(id)){
          if(eligible(ride(id),member(b.passenger),JSON.parse(b.filters)))continue;
          check(b.status!=='Accepted','An accepted booking needs the current ride conditions.');
          change(b,'Unavailable');
        }
      }return;
    }
    if(op==='request'){
      const r=ride(id),f=filters(v,u);check(r&&!paused()&&eligible(r,u,f));
      if(active(id).some(b=>b.passenger===u.id))return;
      check(free(id)>0);
      run("INSERT INTO booking(ride,passenger,filters,status) VALUES(?,?,?,'Pending')",id,u.id,JSON.stringify(f));notes(r.driver,'A seat request is ready to review.');return;
    }
    if(op==='close'){
      const r=ride(id);check(r?.driver===u.id);run('UPDATE ride SET closed=1 WHERE id=?',id);
      for(const b of active(id))change(b,'Cancelled');return;
    }
    if(['accept','decline','withdraw','cancel','report','feedback','block','complete'].includes(op)){
      const b=one('SELECT * FROM booking WHERE id=?',id);check(b);
      const r=ride(b.ride),driver=u.id===r.driver,other=driver?b.passenger:r.driver;
      check(driver||u.id===b.passenger);
      if(op==='accept'){
        check(driver);if(b.status==='Accepted')return;
        check(b.status==='Pending'&&!paused()&&free(r.id)>0&&eligible(r,member(b.passenger),JSON.parse(b.filters)));change(b,'Accepted');
      }else if(op==='block'){
        run('INSERT OR IGNORE INTO block VALUES(?,?)',u.id,other);
        for(const row of all("SELECT b.* FROM booking b JOIN ride r ON r.id=b.ride WHERE ((b.passenger=? AND r.driver=?) OR (b.passenger=? AND r.driver=?)) AND b.status IN ('Accepted','Pending')",u.id,other,other,u.id))change(row,'Cancelled');
        // Release the blocking member's place if the pair also shares a future ride as passengers.
        for(const row of all("SELECT b.* FROM booking b JOIN booking c ON b.ride=c.ride WHERE b.passenger=? AND c.passenger=? AND b.status IN ('Pending','Accepted') AND c.status IN ('Pending','Accepted')",u.id,other))change(row,'Cancelled');
      }else if(op==='report'||op==='feedback'){
        check(typeof v.note==='string'&&v.note.trim().length>0&&v.note.length<=500,'Write 1–500 characters.');
        run('INSERT INTO incident(booking,actor,subject,kind,note) VALUES(?,?,?,?,?)',id,u.id,other,op,v.note.trim());
        run('INSERT INTO audit(actor,action,object) VALUES(?,?,?)',u.id,op,id);
      }else{
        const rule={decline:[driver,'Pending','Declined'],withdraw:[!driver,'Pending','Withdrawn'],cancel:[true,'Accepted','Cancelled'],complete:[driver&&!future({...r,minute:r.minute+15*Math.abs(r.b-r.a)}),'Accepted','Completed']}[op]!;
        check(rule[0]);if(b.status===rule[2])return;check(b.status===rule[1]);change(b,String(rule[2]));
      }return;
    }
    check(u.mod&&!u.suspended,'Access unavailable.');
    if(op==='cases')return {cases:all('SELECT * FROM incident ORDER BY id DESC'),members:all('SELECT id,name,suspended FROM member WHERE mod=0'),audit:all('SELECT * FROM audit ORDER BY id DESC LIMIT 50')};
    if(op==='pause')run('UPDATE setting SET paused=?',Number(!!v.value));
    else if(op==='suspend'){check(member(id)&&!member(id).mod);run('UPDATE member SET suspended=? WHERE id=?',Number(!!v.value),id)}
    else if(op==='verify'){
      const c=one("SELECT * FROM incident WHERE id=? AND kind='verification' AND resolved=0",id);check(c);
      run('UPDATE member SET mail=1,affiliation=1,adult=1,driver_until=?,vehicle_until=? WHERE id=?',day(90),day(90),c.subject);
      run('UPDATE incident SET resolved=1 WHERE id=?',id);notes(c.subject,'Your fictional verification records were approved.');
    }
    else if(op==='resolve'){check(one('SELECT 1 FROM incident WHERE id=?',id));run('UPDATE incident SET resolved=1 WHERE id=?',id)}
    else throw new Error('Unknown action.');
    run('INSERT INTO audit(actor,action,object) VALUES(?,?,?)',u.id,op+' '+String(v.value??''),id);
  }
  function act(uid:number,op:string,v:any={}){
    db.exec('BEGIN IMMEDIATE');
    try{const result=operate(member(uid),op,v);db.exec('COMMIT');return result??{ok:true}}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  return {act,member};
}
