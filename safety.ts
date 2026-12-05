import {createHash,randomBytes,randomInt,timingSafeEqual} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import {check,roles} from './domain.ts';
import {stops} from './static/routes.js';

const minute=60000;
const codeLifetime=2*minute;
const pickupRadius=150;
const maxAccuracy=100;
const sosWindow=24*60*minute;
const maxSosAlerts=8;
const sharePattern=/^[A-Za-z0-9_-]{43}$/;
const emailPattern=/^[a-z0-9][a-z0-9._+-]*@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');

type Location={latitude:number,longitude:number};
type SafetyOptions={origin:string,send:(address:string,subject:string,text:string,key:string)=>Promise<void>};
type Booking={id:number,driver:number,passenger:number,origin:number,date:string,minute:number,filters:string,
  status:string,closed:number,arrived:number|null,boarded:number|null};

function coordinates(value:unknown): value is Location {
  if(!value||typeof value!=='object')return false;
  const {latitude,longitude}=value as Location;
  return Number.isFinite(latitude)&&Math.abs(latitude)<=90&&Number.isFinite(longitude)&&Math.abs(longitude)<=180;
}

function distance(a:Location,b:Location){
  const radians=Math.PI/180;
  const arc=Math.sin((a.latitude-b.latitude)*radians/2)**2+
    Math.cos(a.latitude*radians)*Math.cos(b.latitude*radians)*Math.sin((a.longitude-b.longitude)*radians/2)**2;
  return 2*6371000*Math.asin(Math.sqrt(Math.min(1,arc)));
}

export function safetyService(db:DatabaseSync,{origin,send}:SafetyOptions){
  db.exec(`CREATE TABLE IF NOT EXISTS boarding_code(
    booking INTEGER PRIMARY KEY REFERENCES booking, salt TEXT NOT NULL, digest TEXT NOT NULL,
    issued INTEGER NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS trip_share(
      hash TEXT PRIMARY KEY, booking INTEGER NOT NULL REFERENCES booking, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS trip_share_expiry ON trip_share(expires);
    CREATE INDEX IF NOT EXISTS trip_share_booking ON trip_share(booking);
    CREATE TABLE IF NOT EXISTS trusted_contact(
      member INTEGER NOT NULL REFERENCES member, email TEXT NOT NULL, PRIMARY KEY(member,email));
    CREATE TABLE IF NOT EXISTS sos_attempt(
      member INTEGER NOT NULL REFERENCES member, sent INTEGER NOT NULL, PRIMARY KEY(member,sent));
    CREATE TRIGGER IF NOT EXISTS clear_ended_booking_safety AFTER UPDATE OF status ON booking
      WHEN OLD.status='Accepted' AND NEW.status<>'Accepted'
      BEGIN
        DELETE FROM boarding_code WHERE booking=NEW.id;
        DELETE FROM trip_share WHERE booking=NEW.id;
      END;`);

  const member=(id:number)=>db.prepare('SELECT * FROM member WHERE id=?').get(id);
  const booking=(id:unknown)=>Number.isSafeInteger(id)?db.prepare(`SELECT b.id,b.passenger,b.filters,b.status,b.arrived,b.boarded,
    r.driver,r.day AS date,r.minute,r.a AS origin,r.closed FROM booking b JOIN ride r ON r.id=b.ride WHERE b.id=?`).get(id as number) as Booking|undefined:undefined;
  const pickup=(id:number)=>db.prepare('SELECT name,minutes FROM pickup WHERE id=?').get(id);
  const name=(id:number)=>String(pickup(id)?.name??stops[id]??'Meeting stop');
  const minutes=(a:number,b:number)=>Math.abs(Number(pickup(a)?.minutes??0)-Number(pickup(b)?.minutes??0));
  const contacts=(id:number)=>db.prepare('SELECT email FROM trusted_contact WHERE member=? ORDER BY email').all(id).map(row=>String(row.email));
  const valid=(user:ReturnType<typeof member>)=>user&&user.mail&&user.affiliation&&user.adult&&!user.suspended&&roles.includes(String(user.role));
  const active=(row:Booking|undefined,id:number):row is Booking=>!!row&&row.status==='Accepted'&&(row.passenger===id||row.driver===id);

  function transaction<T>(fn:()=>T){
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }

  function schedule(row:Booking){
    const {a,b}=JSON.parse(row.filters);
    const pickupMinute=row.minute+minutes(row.origin,a);
    const start=Date.parse(row.date+'T00:00:00+05:30')+pickupMinute*minute;
    return {a,b,pickupMinute,start,end:start+minutes(a,b)*minute};
  }

  function verifyStop(row:Booking,value:any,now:number){
    const {a,start}=schedule(row);
    check(now>=start-15*minute&&now<start+120*minute,'Check the scheduled pickup time before checking in.');
    const expected=db.prepare('SELECT latitude,longitude FROM stop_location WHERE stop=?').get(a);
    if(!coordinates(expected))throw Error('Check the pickup location with the pilot operator.');
    const accuracy=value?.accuracy;
    check(coordinates(value)&&Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=maxAccuracy&&distance(expected,value)<=pickupRadius,
      'Check the phone location. Enable precise location and move closer to the pickup stop.');
    return `${a}:${expected.latitude}:${expected.longitude}`;
  }

  function checkParticipant(id:number,body:any,driverOnly:boolean,now:number){
    const row=booking(body.id);
    if(!active(row,id)||row.closed||row.boarded||(driverOnly?row.driver!==id:row.passenger!==id))throw Error('Check the accepted booking before checking in.');
    const driver=member(row.driver);
    check(valid(driver)&&valid(member(row.passenger))&&String(driver?.driver_until??'')>=row.date&&String(driver?.vehicle_until??'')>=row.date,
      'Check the current member and driving approvals.');
    return {row,site:verifyStop(row,body,now)};
  }

  function makeCode(id:number,body:any){
    return transaction(()=>{
      const now=Date.now(),{row,site}=checkParticipant(id,body,true,now);
      const existing=db.prepare('SELECT issued FROM boarding_code WHERE booking=?').get(row.id);
      check(!existing||Number(existing.issued)+15000<=now,'Check the current boarding code before requesting another.');
      const code=String(randomInt(1000000)).padStart(6,'0'),salt=randomBytes(16).toString('hex'),expiresAt=now+codeLifetime;
      db.prepare('DELETE FROM boarding_code WHERE expires<=?').run(now);
      db.prepare(`INSERT INTO boarding_code(booking,salt,digest,issued,expires) VALUES(?,?,?,?,?)
        ON CONFLICT(booking) DO UPDATE SET salt=excluded.salt,digest=excluded.digest,issued=excluded.issued,
        expires=excluded.expires,attempts=0`).run(row.id,salt,hash(salt+code+site),now,expiresAt);
      if(!row.arrived){
        db.prepare('UPDATE booking SET arrived=? WHERE id=?').run(now,row.id);
        db.prepare('INSERT INTO notice(member,message) VALUES(?,?)').run(row.passenger,'Driver arrived at your pickup.');
      }
      return {code,expiresAt};
    });
  }

  function board(id:number,body:any){
    check(typeof body.code==='string'&&/^\d{6}$/.test(body.code),'Check the six-digit boarding code.');
    const boarded=transaction(()=>{
      const now=Date.now(),{row,site}=checkParticipant(id,body,false,now);
      const entry=db.prepare('SELECT * FROM boarding_code WHERE booking=? AND expires>? AND attempts<5').get(row.id,now);
      if(!entry)return false;
      if(!timingSafeEqual(Buffer.from(String(entry.digest),'hex'),Buffer.from(hash(String(entry.salt)+body.code+site),'hex'))){
        db.prepare('UPDATE boarding_code SET attempts=attempts+1 WHERE booking=?').run(row.id);
        return false;
      }
      db.prepare('DELETE FROM boarding_code WHERE booking=?').run(row.id);
      db.prepare('UPDATE booking SET boarded=? WHERE id=?').run(now,row.id);
      for(const recipient of [row.driver,row.passenger])db.prepare('INSERT INTO notice(member,message) VALUES(?,?)').run(recipient,'Boarding recorded.');
      return true;
    });
    check(boarded,'Check the code or ask the driver for a fresh one.');
    return {ok:true};
  }

  function share(row:Booking,now:number){
    const expires=Math.min(now+24*60*minute,schedule(row).end+120*minute);
    if(expires<=now)return null;
    const token=randomBytes(32).toString('base64url');
    db.prepare('DELETE FROM trip_share WHERE expires<=?').run(now);
    db.prepare('INSERT INTO trip_share VALUES(?,?,?)').run(hash(token),row.id,expires);
    return {url:origin+'/share/'+token,expiresAt:expires};
  }

  function shared(token:string){
    if(!sharePattern.test(token))return null;
    const record=db.prepare('SELECT booking FROM trip_share WHERE hash=? AND expires>?').get(hash(token),Date.now());
    const row=record&&booking(record.booking);
    if(!row||row.status!=='Accepted')return null;
    const {a,b,pickupMinute}=schedule(row);
    const time=[Math.floor(pickupMinute/60),pickupMinute%60].map(part=>String(part).padStart(2,'0')).join(':');
    return {pickup:name(a),destination:name(b),date:row.date,time,status:row.boarded?'Boarded':'Accepted'};
  }

  function saveContacts(id:number,values:unknown){
    if(!Array.isArray(values)||values.length>3||!values.every(value=>typeof value==='string'))throw Error('Choose up to three trusted email contacts.');
    const addresses=[...new Set<string>(values.map(value=>value.trim().toLowerCase()))];
    check(addresses.every(address=>address.length<=254&&emailPattern.test(address)),'Check the trusted contact email addresses.');
    return transaction(()=>{
      db.prepare('DELETE FROM trusted_contact WHERE member=?').run(id);
      for(const address of addresses)db.prepare('INSERT INTO trusted_contact VALUES(?,?)').run(id,address);
      return {emails:contacts(id)};
    });
  }

  async function sos(id:number,bookingId:unknown,user:NonNullable<ReturnType<typeof member>>){
    const {emails,link}=transaction(()=>{
      const emails=contacts(id);
      if(!emails.length)return {emails,link:null};
      const now=Date.now();
      db.prepare('DELETE FROM sos_attempt WHERE member=? AND sent<=?').run(id,now-sosWindow);
      const recent=db.prepare('SELECT count(*) AS total,max(sent) AS latest FROM sos_attempt WHERE member=?').get(id)!;
      check(recent.latest===null||Number(recent.latest)<=now-minute,'Check your previous alert. Wait one minute before sending another.');
      check(Number(recent.total)<maxSosAlerts,'Check your previous alerts. The limit is eight contact alerts in 24 hours. Call 112 in an emergency.');
      db.prepare('INSERT INTO sos_attempt VALUES(?,?)').run(id,now);
      const row=booking(bookingId);
      return {emails,link:active(row,id)?share(row,now)?.url:null};
    });
    const message=String(user.name)+' sent you a College Chalo SOS alert. Try contacting them.'+
      (link?'\nTrip details: '+link:'');
    const results=await Promise.allSettled(emails.map(email=>Promise.resolve().then(()=>send(email,'College Chalo SOS alert',message,randomBytes(16).toString('hex')))));
    return {sent:results.filter(result=>result.status==='fulfilled').length,failed:results.filter(result=>result.status==='rejected').length};
  }

  function handle(id:number,op:string,body:any={}){
    const user=member(id);
    if(!user||!valid(user))throw Error('Access unavailable.');
    if(op==='safety-code')return makeCode(id,body);
    if(op==='safety-board')return board(id,body);
    if(op==='safety-contacts')return saveContacts(id,body.emails);
    if(op==='safety-status')return {emails:contacts(id)};
    if(op==='safety-sos')return sos(id,body.id,user);
    if(op==='safety-share'){
      return transaction(()=>{
        const row=booking(body.id);
        if(!active(row,id))throw Error('Check the accepted booking before sharing.');
        const result=share(row,Date.now());
        check(result,'Check the trip date before sharing.');
        return result;
      });
    }
    throw Error('Access unavailable.');
  }

  return {handle,shared};
}
