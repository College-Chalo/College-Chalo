import test from 'node:test';
import assert from 'node:assert/strict';
import {database,day,service} from '../rides.ts';
import {bookingAlerts} from '../alerts.ts';

test('alerts survive retries, skip stale status and reuse provider idempotency keys',async t=>{
  const db=database(':memory:');t.after(()=>db.close());
  db.exec("CREATE TABLE pilot_identity(member INTEGER PRIMARY KEY,email TEXT);INSERT INTO pilot_identity VALUES(1,'d@example.test'),(2,'p@example.test')");
  const attempts:string[]=[];
  let fail=true;
  const worker=bookingAlerts(db,async(address,subject,text,key)=>{
    attempts.push(key);
    assert.ok(address.endsWith('@example.test'));assert.match(text,/Booking #1/);
    if(fail)throw Error('temporary');
  },'https://pilot.example.test');
  const {act}=service(db);act(1,'edit',{id:1,roles:[]});
  act(2,'request',{id:1,a:0,b:3,day:day(1),minute:480,width:30,roles:[],gender:'Any'});
  await worker.drain();fail=false;db.exec('UPDATE pilot_alert SET next_at=0');
  await worker.drain();assert.equal(attempts.length,2);assert.equal(attempts[0],attempts[1]);
  act(1,'accept',{id:1});act(1,'cancel',{id:1});
  await worker.drain();await worker.drain();
  assert.equal(attempts.length,4);
  assert.equal(db.prepare('SELECT count(*) n FROM pilot_alert WHERE delivered IS NULL').get().n,0);
});
