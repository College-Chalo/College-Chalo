import assert from 'node:assert/strict';
import test, {type TestContext} from 'node:test';
import {database} from '../rides.ts';
import {safetyService} from '../safety.ts';

const pickup=Date.parse('2030-01-08T02:45:00Z'); // 08:15 IST, the passenger's intermediate stop.
const location={latitude:30.771,longitude:76.575,accuracy:15};

function fixture(t:TestContext,send=async(_:string,_subject:string,_message:string,_key:string)=>{}){
  const db=database(':memory:',false,true);
  t.after(()=>db.close());
  db.exec(`CREATE TABLE IF NOT EXISTS stop_location(stop INTEGER PRIMARY KEY,latitude REAL,longitude REAL);
    INSERT INTO pickup(id,name,minutes,corridor) VALUES(100,'Outer stop',30,'Corridor A'),(101,'Inner stop',15,'Corridor A');
    INSERT INTO stop_location VALUES(100,30.781,76.575),(101,30.771,76.575);
    INSERT INTO member(id,name,role,mail,affiliation,adult,driver_until,vehicle_until,vehicle) VALUES
      (1,'Provider','Faculty',1,1,1,'2030-01-08','2030-01-08','DEMO-123'),
      (2,'Passenger','Staff',1,1,1,'','',''),(3,'Other member','Staff',1,1,1,'','','');
    INSERT INTO ride(id,driver,a,b,day,minute,capacity,roles,women) VALUES(1,1,100,3,'2030-01-08',480,2,'Faculty',0);
    INSERT INTO booking(id,ride,passenger,filters,status,seat) VALUES(1,1,2,'{"a":101,"b":3}','Accepted',1);`);
  let now=pickup;
  t.mock.method(Date,'now',()=>now);
  const safety=safetyService(db,{origin:'https://pilot.example.test',send});
  return {db,safety,setTime:(value:number)=>now=value};
}

test('boarding requires verified participants, both phones at the pickup, and one fresh code',t=>{
  const {db,safety,setTime}=fixture(t),body={id:1,...location};
  setTime(pickup-16*60000);
  assert.throws(()=>safety.handle(1,'safety-code',body),/scheduled pickup/);
  setTime(pickup);
  assert.throws(()=>safety.handle(2,'safety-code',body),/accepted booking/);
  assert.throws(()=>safety.handle(1,'safety-code',{...body,accuracy:120}),/phone location/);
  assert.throws(()=>safety.handle(1,'safety-code',{...body,latitude:30.781}),/phone location/);
  const issued=safety.handle(1,'safety-code',body) as {code:string,expiresAt:number};
  assert.match(issued.code,/^\d{6}$/);
  assert.equal(issued.expiresAt,pickup+120000);
  assert.equal(db.prepare('SELECT arrived FROM booking').get()?.arrived,pickup);
  assert.throws(()=>safety.handle(3,'safety-board',{...body,code:issued.code}),/accepted booking/);
  assert.throws(()=>safety.handle(2,'safety-board',{...body,longitude:77,code:issued.code}),/phone location/);
  db.prepare('UPDATE stop_location SET latitude=? WHERE stop=101').run(30.781);
  assert.throws(()=>safety.handle(2,'safety-board',{...body,latitude:30.781,code:issued.code}),/fresh one/);
  db.prepare('UPDATE stop_location SET latitude=? WHERE stop=101').run(location.latitude);
  setTime(issued.expiresAt);
  assert.throws(()=>safety.handle(2,'safety-board',{...body,code:issued.code}),/fresh one/);
  const next=safety.handle(1,'safety-code',body) as {code:string,expiresAt:number};
  const wrong=next.code==='000000'?'000001':'000000';
  for(let attempts=0;attempts<5;attempts++)assert.throws(()=>safety.handle(2,'safety-board',{...body,code:wrong}),/fresh one/);
  assert.throws(()=>safety.handle(2,'safety-board',{...body,code:next.code}),/fresh one/);
  setTime(issued.expiresAt+15000);
  const final=safety.handle(1,'safety-code',body) as {code:string};
  assert.deepEqual(safety.handle(2,'safety-board',{...body,code:final.code}),{ok:true});
  assert.equal(db.prepare('SELECT boarded FROM booking').get()?.boarded,issued.expiresAt+15000);
  assert.equal(db.prepare('SELECT count(*) AS total FROM boarding_code').get()?.total,0);
  assert.throws(()=>safety.handle(2,'safety-board',{...body,code:final.code}),/accepted booking/);
});

test('trip sharing discloses route and status and revokes access when a booking ends',t=>{
  const {db,safety,setTime}=fixture(t);
  assert.throws(()=>safety.handle(3,'safety-share',{id:1}),/accepted booking/);
  const {url,expiresAt}=safety.handle(2,'safety-share',{id:1}) as {url:string,expiresAt:number};
  assert.match(url,/^https:\/\/pilot\.example\.test\/share\//);
  const token=url.split('/').at(-1)!;
  assert.deepEqual(safety.shared(token),{pickup:'Inner stop',destination:'CU Gate No. 2',date:'2030-01-08',time:'08:15',status:'Accepted'});
  setTime(expiresAt);
  assert.equal(safety.shared(token),null);
  setTime(pickup);
  db.prepare("UPDATE booking SET status='Cancelled' WHERE id=1").run();
  assert.equal(safety.shared(token),null);
});

test('SOS reaches configured contacts with a trip link only for an accepted participant',async t=>{
  const sent:Array<{address:string,message:string}>=[];
  const {safety,setTime}=fixture(t,async(address,_subject,message)=>{
    if(address==='failed@example.com')throw Error('Temporary mail error');
    sent.push({address,message});
  });
  assert.deepEqual(await safety.handle(2,'safety-sos',{id:1}),{sent:0,failed:0});
  assert.throws(()=>safety.handle(2,'safety-contacts',{emails:['other@example.com\nBcc: victim@example.com']}),/email addresses/);
  assert.deepEqual(safety.handle(2,'safety-contacts',{emails:['Trusted@example.com','failed@example.com']}),
    {emails:['failed@example.com','trusted@example.com']});
  assert.deepEqual(await safety.handle(2,'safety-sos',{id:1}),{sent:1,failed:1});
  assert.equal(sent[0].address,'trusted@example.com');
  assert.match(sent[0].message,/Passenger sent you a College Chalo SOS alert\..*\nTrip details: https:\/\/pilot\.example\.test\/share\//);
  await assert.rejects(async()=>safety.handle(2,'safety-sos',{id:1}),/Wait one minute/);
  setTime(pickup+60000);
  assert.deepEqual(await safety.handle(2,'safety-sos',{}),{sent:1,failed:1});
  assert.doesNotMatch(sent[1].message,/Trip details/);
});

test('SOS limits one member across contact changes and after the service reloads',async t=>{
  const {db,safety,setTime}=fixture(t);
  for(let index=0;index<8;index++){
    setTime(pickup+index*60000);
    safety.handle(2,'safety-contacts',{emails:[`contact${index}@example.com`]});
    assert.deepEqual(await safety.handle(2,'safety-sos',{}),{sent:1,failed:0});
  }
  const restarted=safetyService(db,{origin:'https://pilot.example.test',send:async()=>{}});
  setTime(pickup+8*60000);
  await assert.rejects(async()=>restarted.handle(2,'safety-sos',{}),/eight contact alerts in 24 hours/);
  restarted.handle(3,'safety-contacts',{emails:['trusted@example.com']});
  assert.deepEqual(await restarted.handle(3,'safety-sos',{}),{sent:1,failed:0});
  setTime(pickup+24*60*60000);
  assert.deepEqual(await restarted.handle(2,'safety-sos',{}),{sent:1,failed:0});
});
