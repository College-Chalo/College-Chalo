import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {database,day} from '../rides.ts';

// A 16×16 JPEG created for this test. It contains no vehicle or identifying data.
const photo='data:image/jpeg;base64,'+
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/'+
  '2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/'+
  '8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AI2AaM//2Q==';
const photoBytes=Buffer.from(photo.split(',')[1],'base64');
// The JPEG starts with a two-byte SOI followed by an 18-byte JFIF metadata segment.
const reviewedPhoto=Buffer.concat([photoBytes.subarray(0,2),photoBytes.subarray(20)]);

test('pilot mailbox sign-in, separate role review and approved booking',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'college-pilot-')),mailbox=join(dir,'mail'),path=join(dir,'pilot.sqlite');
  const worker=spawn(process.execPath,['server.ts'],{env:{...process.env,APP_ENV:'pilot',NODE_ENV:'test',PORT:'31185',DB_PATH:path,
    PILOT_DRIVER_EVIDENCE:'Inspect fictional driver record',PILOT_VEHICLE_EVIDENCE:'Match fictional vehicle record',
    PILOT_EMAIL_DOMAINS:'campus.test',PILOT_REVIEWERS:'review@campus.test',PILOT_MODERATORS:'operator@campus.test',
    PILOT_TEST_MAILBOX:mailbox},stdio:['ignore','pipe','inherit']});
  t.after(async()=>{if(worker.exitCode===null){const end=once(worker,'exit');worker.kill();await end}rmSync(dir,{recursive:true,force:true})});
  await Promise.race([once(worker.stdout,'data'),once(worker,'exit').then(()=>{throw Error('Startup failed')})]);
  const url='http://127.0.0.1:31185',db=database(path,false,true);
  t.after(()=>db.close());
  const call=(op:string,data={},cookie='')=>fetch(url+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(data)});
  async function codeFor(email:string){
    assert.equal((await call('pilot-send',{email,adultConfirmed:true})).status,200);
    const message=readdirSync(mailbox).map(name=>readFileSync(join(mailbox,name),'utf8')).find(mail=>mail.startsWith('To: '+email+'\n'));
    return message!.split('\n\n')[1];
  }
  async function login(email:string){
    const code=await codeFor(email);
    const results=await Promise.all([call('pilot-redeem',{email,code}),call('pilot-redeem',{email,code})]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
    return results.find(r=>r.ok)!.headers.get('set-cookie')!.split(';')[0];
  }
  assert.throws(()=>database(path),/separate database/);
  const demoPath=join(dir,'demo.sqlite');database(demoPath).close();
  assert.throws(()=>database(demoPath,false,true),/separate database/);
  assert.equal((await call('login',{id:1})).status,403);
  assert.equal((await (await fetch(url+'/api/accounts')).text()).includes('Meera'),false);
  for(const page of ['/terms','/privacy']){
    const response=await fetch(url+page);
    assert.equal(response.status,200);
    assert.match(await response.text(),/Draft for campus and legal review/);
  }
  assert.equal((await call('pilot-send',{email:'minor@campus.test',adultConfirmed:false})).status,400);
  assert.equal((await call('pilot-send',{email:'user@sub.campus.test',adultConfirmed:true})).status,400);
  const expired='expired@campus.test',code=await codeFor(expired);
  db.prepare('UPDATE pilot_code SET expires=0 WHERE email=?').run(expired);
  assert.equal((await call('pilot-redeem',{email:expired,code})).status,400);
  const rider=await login('rider@campus.test'),driver=await login('driver@campus.test'),reviewer=await login('review@campus.test');
  const stops=await (await fetch(url+'/api/stops')).json();
  const pickup=stops.find((stop:{id:number,name:string})=>stop.name==='GBP Crest');
  assert.ok(pickup);
  const trip={a:pickup.id,b:3,day:day(1),minute:480,capacity:2,width:0,gender:'Any',roles:[]};
  for(const op of ['request','offer','home'])assert.equal((await call(op,trip,rider)).status,403);
  assert.equal((await call('pilot-request-driving',{kind:'Driver'},rider)).status,403);
  for(const [cookie,role] of [[rider,'Student'],[driver,'Student'],[reviewer,'Staff']]){
    assert.equal((await call('pilot-request-role',{role},cookie)).status,200);
  }
  assert.equal((await call('pilot-queue',{},rider)).status,403);
  const queue=await (await call('pilot-queue',{},reviewer)).json();
  assert.equal(queue.length,2);
  const decide=(id:number,decision:string,cookie=reviewer,adultConfirmed=true)=>call('pilot-decide',{id,decision,adultConfirmed,role:'Faculty'},cookie);
  assert.equal((await decide(3,'Approved')).ok,false);
  assert.equal((await decide(queue[0].id,'Approved',rider)).status,403);
  assert.equal((await decide(queue[0].id,'Approved',reviewer,false)).ok,false);
  assert.equal((await decide(queue[0].id,'Rejected')).ok,true);
  assert.equal((await decide(queue[0].id,'Approved')).ok,false);
  assert.equal((await call('request',trip,rider)).status,403);
  await call('pilot-request-role',{role:'Student'},rider);
  for(const item of await (await call('pilot-queue',{},reviewer)).json())assert.equal((await decide(item.id,'Approved')).ok,true);
  const decisions=db.prepare("SELECT r.status,r.decided_at,i.email FROM role_request r JOIN pilot_identity i ON i.member=r.reviewer").all();
  assert.equal(decisions.length,3);
  assert.ok(decisions.every(row=>row.email==='review@campus.test'&&row.decided_at));
  const operator=await login('operator@campus.test');
  assert.ok((await call('pilot-request-role',{role:'Staff'},operator)).ok);
  const [operatorRequest]=await (await call('pilot-queue',{},reviewer)).json();
  assert.ok((await decide(operatorRequest.id,'Approved')).ok);
  assert.equal((await call('stop-state',{id:pickup.id,value:true},operator)).ok,false);
  assert.ok((await call('stop-location',{id:pickup.id,latitude:30.74,longitude:76.62,minutes:25},operator)).ok);
  assert.ok((await call('stop-location',{id:3,latitude:30.77,longitude:76.58},operator)).ok);
  assert.ok((await call('stop-state',{id:pickup.id,value:true},operator)).ok);
  const outsider=await login('faculty@campus.test');
  assert.ok((await call('pilot-request-role',{role:'Faculty'},outsider)).ok);
  const [facultyRequest]=await (await call('pilot-queue',{},reviewer)).json();
  assert.ok((await decide(facultyRequest.id,'Approved')).ok);
  assert.equal((await call('pilot-request-role',{role:'Faculty'},rider)).ok,false);
  assert.equal((await call('verify',{id:1},reviewer)).status,403);
  assert.equal((await call('offer',trip,driver)).ok,false);
  const requestCheck=(kind:string,cookie=driver,vehicle='DEMO BLUE 42')=>
    call('pilot-request-driving',kind==='Driver'?{kind}:{kind,vehicle,photo},cookie);
  const pending=async()=>await (await call('pilot-driving-queue',{},reviewer)).json();
  const decideCheck=(id:number,decision:string,expires=day(1),cookie=reviewer)=>call('pilot-decide-driving',{id,decision,expires,confirmed:true},cookie);
  assert.ok((await requestCheck('Driver',rider)).ok); // passenger remains eligible below
  assert.ok((await requestCheck('Driver')).ok);
  assert.ok((await requestCheck('Vehicle')).ok);
  const checks=(await pending()).filter(row=>row.email==='driver@campus.test');
  const driverCheck=checks.find(row=>row.kind==='Driver'),vehicleCheck=checks.find(row=>row.kind==='Vehicle');
  assert.ok(vehicleCheck.hasPhoto);
  assert.equal((await call('pilot-driving-photo',{id:vehicleCheck.id},rider)).status,403);
  assert.equal((await (await call('pilot-driving-photo',{id:vehicleCheck.id},reviewer)).json()).photo,
    'data:image/jpeg;base64,'+reviewedPhoto.toString('base64'));
  assert.equal((await decideCheck(driverCheck.id,'Approved',day(8),rider)).status,403);
  assert.ok((await decideCheck(driverCheck.id,'Approved',day(8))).ok);
  assert.equal((await call('offer',trip,driver)).ok,false);
  assert.ok((await decideCheck(vehicleCheck.id,'Rejected')).ok);
  assert.equal((await call('offer',trip,driver)).ok,false);
  assert.ok((await requestCheck('Vehicle')).ok);
  const retry=(await pending()).find(row=>row.kind==='Vehicle');
  assert.equal((await decideCheck(retry.id,'Approved',day(-1))).ok,false);
  assert.ok((await decideCheck(retry.id,'Approved')).ok);
  assert.equal((await decideCheck(retry.id,'Rejected')).ok,false);
  assert.equal((await call('offer',{...trip,day:day(2)},driver)).ok,false);
  assert.equal((await call('offer',{...trip,weeks:2},driver)).ok,false);
  assert.equal(db.prepare('SELECT count(*) n FROM ride').get().n,0);
  assert.equal((await call('offer',{...trip,vehicleType:'Bike'},driver)).ok,false);
  assert.equal((await call('offer',{...trip,vehicleType:'Car',roles:['Faculty']},driver)).ok,true);
  assert.equal((await call('edit',{id:1,roles:[]},driver)).ok,true);
  assert.deepEqual(await (await call('search',trip,outsider)).json(),[]);
  assert.equal((await call('request',{...trip,id:1,role:'Student',affiliation:1},outsider)).ok,false);
  const [offer]=await (await call('search',trip,rider)).json();
  assert.equal(offer.vehicleType,'Car');
  assert.equal(offer.driverRole,'Student');
  assert.equal(offer.driverGender,'Undisclosed');
  assert.deepEqual(offer.seatGenders,[null,null]);
  assert.equal(JSON.stringify(offer).includes('DEMO BLUE 42'),false);
  assert.equal(JSON.stringify(offer).includes('vehicle-photo'),false);
  assert.equal((await call('request',{...trip,id:1},rider)).ok,true);
  const boardingPhoto=(cookie:string)=>fetch(url+'/vehicle-photo/1',{headers:{cookie}});
  assert.equal((await (await call('home',{},rider)).json()).bookings[0].vehicle,null);
  assert.equal((await boardingPhoto(rider)).status,404);
  assert.equal((await call('accept',{id:1},driver)).ok,true);
  const state=await (await call('home',{},rider)).json();
  assert.equal(state.user.role,'Student');assert.equal(state.bookings[0].status,'Accepted');
  assert.equal(state.bookings[0].vehicle,'DEMO BLUE 42');
  assert.equal(state.bookings[0].vehiclePhoto,'/vehicle-photo/1');
  const image=await boardingPhoto(rider);
  assert.equal(image.status,200);
  assert.equal(image.headers.get('content-type'),'image/jpeg');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),reviewedPhoto);
  assert.equal((await boardingPhoto(driver)).status,200);
  assert.equal((await boardingPhoto(outsider)).status,404);
  assert.equal((await boardingPhoto('')).status,404);
  assert.equal((await call('safety-share',{id:1},outsider)).ok,false);
  const share=await (await call('safety-share',{id:1},rider)).json();
  const shared=await fetch(share.url);
  assert.equal(shared.status,200);
  assert.equal(shared.headers.get('cache-control'),'no-store');
  const sharedHtml=await shared.text();
  assert.match(sharedHtml,/GBP Crest → CU Gate No\. 2/);
  assert.doesNotMatch(sharedHtml,/DEMO BLUE 42|campus\.test|vehicle-photo/);
  assert.ok((await call('safety-contacts',{emails:['trusted@example.test']},rider)).ok);
  assert.deepEqual(await (await call('safety-sos',{id:1},rider)).json(),{sent:1,failed:0});
  assert.ok(readdirSync(mailbox).some(name=>readFileSync(join(mailbox,name),'utf8').includes('To: trusted@example.test\nSubject: College Chalo SOS alert')));
  assert.equal((await requestCheck('Vehicle',driver,'DEMO GREEN 7')).ok,false);
  assert.ok((await call('close',{id:1},driver)).ok);
  assert.equal((await boardingPhoto(rider)).status,404);
  assert.equal((await fetch(share.url)).status,404);
  assert.ok((await requestCheck('Vehicle',driver,'DEMO GREEN 7')).ok);
  assert.equal((await call('offer',trip,driver)).ok,false);
  const replaced=(await pending()).find(row=>row.vehicle==='DEMO GREEN 7');
  assert.ok((await requestCheck('Vehicle',driver,'DEMO WHITE 8')).ok);
  assert.equal((await decideCheck(replaced.id,'Approved')).ok,false);
  const replacement=(await pending()).find(row=>row.vehicle==='DEMO WHITE 8');
  assert.ok((await decideCheck(replacement.id,'Approved',day(15))).ok);
  assert.equal((await call('offer',{...trip,day:day(9)},driver)).ok,false); // driver expires first
  assert.ok((await call('offer',{...trip,weeks:2},driver)).ok);
  const records=db.prepare("SELECT status,reviewed_at,expires,instructions FROM driving_review WHERE reviewer=(SELECT member FROM pilot_identity WHERE email=?)").all('review@campus.test');
  assert.equal(records.length,4);assert.ok(records.every(row=>row.reviewed_at&&row.instructions));
  assert.ok(records.some(row=>row.status==='Rejected'&&row.expires===null));
});
