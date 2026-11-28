import test from 'node:test';
import assert from 'node:assert/strict';
import {database,service,day} from '../rides.ts';
function setup(){
 const db=database(':memory:'),{act}=service(db),q={a:0,b:3,day:day(1),minute:480,width:30,roles:[],gender:'Any'};
 const edit=(roles:string[]=[],women=false)=>act(1,'edit',{id:1,roles,women});
 const search=(p=2,f={})=>act(p,'search',{...q,...f});
 const request=(p=2,f={})=>act(p,'request',{...q,...f,id:1});
 const doBooking=(p:number,op:string,id=1)=>act(p,op,{id});
 return {db,act,edit,search,request,doBooking,q};
}
test('faculty-only rejects discovery and direct service booking',()=>{const s=setup();assert.equal(s.search().length,0);assert.throws(()=>s.request())});
test('opening roles reveals the same offer, clearing roles means all',()=>{const s=setup();s.edit();assert.equal(s.search().length,1);s.request()});
test('passenger driver roles are independent; account defaults do not rewrite an existing booking',()=>{const s=setup();s.edit();assert.equal(s.search(2,{roles:['Student']}).length,0);s.request();s.act(2,'defaults',{drivers:['Student'],gender:'Any'});s.doBooking(1,'accept')});
test('woman driver permits mixed ride; whole-ride option requires explicit rule',()=>{const s=setup();s.edit();assert.equal(s.search(2,{gender:'Woman driver'}).length,1);assert.equal(s.search(2,{gender:'Women-only ride'}).length,0)});
test('women-only condition survives later requests and offer edits',()=>{const s=setup();s.edit([],true);s.request(2,{gender:'Women-only ride'});s.doBooking(1,'accept');assert.throws(()=>s.edit());assert.throws(()=>s.request(3));assert.equal(s.search(3).length,0);assert.throws(()=>s.act(2,'identity',{woman:false}))});
test('revalidation closes incompatible pending requests',()=>{const s=setup();s.edit();s.request();s.edit(['Staff']);assert.equal(s.act(2,'home').bookings[0].status,'Unavailable');assert.throws(()=>s.doBooking(1,'accept'))});
test('duplicate requests, accepts, withdrawals and cancellations are idempotent',()=>{const s=setup();s.edit();s.request();s.request();assert.equal(s.act(2,'home').bookings.length,1);for(let i=0;i<2;i++)s.doBooking(2,'withdraw');s.request();for(let i=0;i<2;i++)s.doBooking(1,'accept',2);assert.equal(s.act(1,'home').offers[0].seats,1);for(let i=0;i<2;i++)s.doBooking(2,'cancel',2);assert.equal(s.act(1,'home').offers[0].seats,2)});
test('blocks cancel existing seat and prevent matching in both directions',()=>{const s=setup();s.edit();s.request();s.doBooking(1,'accept');s.doBooking(2,'block');assert.equal(s.search().length,0);assert.throws(()=>s.request());assert.equal(s.act(1,'home').offers[0].seats,2)});
test('suspension, booking pause and separate approval expiries',()=>{const s=setup();s.edit();s.request();s.act(5,'pause',{value:true});assert.throws(()=>s.doBooking(1,'accept'));s.act(5,'pause',{value:false});s.act(5,'suspend',{id:1,value:true});assert.equal(s.search().length,0);s.act(5,'suspend',{id:1,value:false});for(const col of ['driver_until','vehicle_until']){s.db.prepare('UPDATE member SET '+col+'=? WHERE id=1').run(day(-1));assert.equal(s.search().length,0);assert.throws(()=>s.doBooking(1,'accept'));s.db.prepare('UPDATE member SET '+col+'=? WHERE id=1').run(day(10))}});
test('private cases and bookings, boarding vehicle only after acceptance',()=>{const s=setup();s.edit();s.request();s.act(2,'report',{id:1,note:'Demo report'});assert.deepEqual(s.act(3,'home').bookings,[]);assert.throws(()=>s.act(3,'cases'));assert.throws(()=>s.doBooking(3,'cancel'));assert.equal(s.act(2,'home').bookings[0].vehicle,null);s.doBooking(1,'accept');assert.match(s.act(2,'home').bookings[0].vehicle,/DEMO/);assert.equal(s.act(5,'cases').cases.length,1)});
test('direction, intermediate pickup, timing and date',()=>{const s=setup();s.edit();assert.equal(s.search(2,{a:1,minute:495,width:0}).length,1);for(const f of [{a:3,b:0},{day:day(2)},{minute:600}])assert.equal(s.search(2,f).length,0);s.act(1,'close',{id:1});s.act(1,'offer',{...s.q,a:3,b:0,capacity:1});assert.equal(s.search(2,{a:3,b:0}).length,1)});
test('fictional onboarding requires moderator approval',()=>{const s=setup();s.edit();assert.equal(s.search(6).length,0);s.act(6,'onboard');assert.throws(()=>s.act(6,'verify',{id:1}));s.act(5,'verify',{id:1});assert.equal(s.search(6).length,1)});

test('only named gate and public stop pairs match, in either direction',()=>{
  const s=setup();
  for(const gate of [3,4,5]){
    for(const [a,b] of [[0,gate],[gate,0]]){
      for(const offer of s.act(1,'home').offers)s.act(1,'close',{id:offer.id});
      s.act(1,'offer',{...s.q,a,b,capacity:2});
      const matches=s.search(2,{a,b});
      assert.equal(matches.length,1);
      assert.deepEqual([matches[0].a,matches[0].b],[a,b]);
    }
  }
  for(const [a,b] of [[0,1],[3,5],[1,2],[0,99]]){
    assert.throws(()=>s.act(1,'offer',{...s.q,a,b,capacity:1}));
    assert.throws(()=>s.request(2,{a,b}));
  }
});
test('student driver restrictions hold at offer, search, request and acceptance',()=>{
  const s=setup();s.act(6,'onboard');s.act(5,'verify',{id:1});
  assert.throws(()=>s.act(6,'offer',{...s.q,capacity:1,roles:['Faculty']}));
  s.act(6,'offer',{...s.q,capacity:1});
  assert.equal(s.search(1).length,0);assert.equal(s.search(4).length,0);
  assert.throws(()=>s.act(1,'request',{...s.q,id:2}));
  s.act(2,'request',{...s.q,id:2});s.doBooking(6,'accept');
  assert.equal(s.act(6,'home').offers[0].seats,0);
});
test('man-only preferences use voluntary declarations and preserve accepted choices',()=>{
  const s=setup();
  s.act(4,'identity',{declaration:'Man'});s.act(4,'offer',{...s.q,audience:'Man',capacity:1});
  assert.equal(s.search(3,{gender:'Man driver'}).length,0);
  s.act(3,'identity',{declaration:'Man'});
  s.act(3,'request',{...s.q,id:2,gender:'Man driver'});s.doBooking(4,'accept');
  assert.throws(()=>s.act(4,'identity',{declaration:'Undisclosed'}));
  assert.throws(()=>s.act(3,'identity',{declaration:'Undisclosed'}));
  assert.equal(s.search(2).length,0);
});
test('four weekly offers are independent and roll back together if approval expires',()=>{
  const s=setup();s.act(1,'close',{id:1});s.act(1,'offer',{...s.q,capacity:1,weeks:4});
  assert.deepEqual(s.act(1,'home').offers.slice(0,4).map(r=>r.day),[22,15,8,1].map(day));
  s.db.prepare('UPDATE member SET vehicle_until=? WHERE id=1').run(day(10));
  assert.throws(()=>s.act(1,'offer',{...s.q,capacity:1,weeks:4}));
  assert.equal(s.act(1,'home').offers.length,5);
});
test('fare snapshots are directional; three completed passengers count once, including on trip five',()=>{
  const s=setup();s.edit();
  assert.equal(s.search()[0].estimate,null);
  assert.throws(()=>s.act(2,'fare',{a:0,b:3,baseline:30,discount:5}));
  s.act(5,'fare',{a:3,b:0,baseline:30,discount:5});assert.equal(s.search()[0].estimate,null);
  s.act(5,'fare',{a:0,b:3,baseline:30,discount:5});
  for(let n=1;n<=6;n++){
    s.act(1,'offer',{...s.q,minute:510,capacity:3});
    const id=n+1;
    for(const passenger of [2,3,4]){
      s.act(passenger,'request',{...s.q,id});
      s.doBooking(1,'accept',s.act(passenger,'home').bookings[0].id);
    }
    s.db.prepare('UPDATE ride SET day=? WHERE id=?').run(day(-1),id);
    s.db.prepare('UPDATE booking SET boarded=1,arrived=1 WHERE ride=?').run(id);
    for(const passenger of [2,3,4]){
      const booking=s.act(passenger,'home').bookings[0];
      assert.equal(booking.estimate,25);
      s.doBooking(1,'complete',booking.id);s.doBooking(1,'complete',booking.id);
    }
    const home=s.act(1,'home'),offer=home.offers[0];
    assert.equal(home.completedTrips,n);assert.equal(offer.ordinal,n);
    assert.equal(offer.gross,75);
  }
  s.act(5,'fare',{a:0,b:3,baseline:30,discount:10});
  assert.equal(s.act(2,'home').bookings[0].estimate,25);assert.equal(s.search()[0].estimate,20);
});

test('overlapping commitments are rechecked on accept; touching journeys can proceed',()=>{
  const s=setup();s.edit();s.request();
  s.act(4,'offer',{...s.q,minute:490,capacity:1});
  s.act(2,'request',{...s.q,id:2});
  s.doBooking(1,'accept',1);
  assert.throws(()=>s.doBooking(4,'accept',2));
  assert.throws(()=>s.act(1,'offer',{...s.q,minute:509,capacity:1}));
  s.act(1,'offer',{...s.q,minute:510,capacity:1});
  s.doBooking(2,'cancel',1);s.doBooking(4,'accept',2);
});
test('five-minute timer only enables a manual driver decision and can survive retries',t=>{
  const s=setup();s.edit();s.request();s.doBooking(1,'accept');
  const scheduled=Date.parse(s.q.day+'T08:00:00+05:30');
  t.mock.timers.enable({apis:['Date'],now:scheduled-60000});
  assert.throws(()=>s.doBooking(2,'arrive'));
  s.doBooking(1,'arrive');const at=s.act(2,'home').bookings[0].arrived;
  t.mock.timers.tick(299999);s.doBooking(1,'arrive');
  assert.equal(s.act(2,'home').bookings[0].arrived,at);
  assert.throws(()=>s.doBooking(1,'no-show'));
  t.mock.timers.tick(60001);
  assert.equal(s.act(2,'home').bookings[0].status,'Accepted');
  s.doBooking(1,'no-show');s.doBooking(1,'no-show');
  assert.equal(s.act(2,'home').bookings[0].status,'No-show');
  assert.equal(s.act(1,'home').completedTrips,0);
  assert.equal(s.act(1,'home').offers[0].seats,2);
});
test('boarded passenger cannot be marked absent',t=>{
  const s=setup();s.edit();s.request();s.doBooking(1,'accept');
  t.mock.timers.enable({apis:['Date'],now:Date.parse(s.q.day+'T08:00:00+05:30')});
  assert.throws(()=>s.doBooking(1,'board'));s.doBooking(1,'arrive');assert.throws(()=>s.doBooking(1,'board'));s.doBooking(2,'board');
  t.mock.timers.tick(300000);assert.throws(()=>s.doBooking(1,'no-show'));
  assert.ok(s.act(2,'home').bookings[0].boarded);
});
test('weekday series support individual cancellation and saved commute defaults',()=>{
  const s=setup(),days=[1,3,5];s.act(2,'commute',{days,minute:540});
  assert.deepEqual(s.act(2,'home').commute,{days,minute:540});
  s.act(4,'offer',{...s.q,days,weeks:4,capacity:1});
  const offers=s.act(4,'home').offers;assert.equal(offers.length,12);
  assert.ok(offers.every(o=>days.includes(new Date(o.day+'T00:00Z').getUTCDay())));
  s.act(4,'close',{id:offers[0].id});assert.equal(s.act(4,'home').offers.filter(r=>!r.closed).length,11);
});
test('moderated stop lifecycle preserves accepted trips and fare verification dates',()=>{
  const s=setup();
  assert.throws(()=>s.act(2,'add-stop',{name:'Test market',minutes:25}));
  s.act(5,'add-stop',{name:'Test market',minutes:25});
  s.act(5,'fare',{a:6,b:4,baseline:30,discount:5});
  assert.equal(s.act(5,'cases').fares[0].verified,day());
  s.act(4,'offer',{...s.q,a:6,b:4,capacity:2});
  assert.equal(s.search(2,{a:6,b:4}).length,1);
  s.act(2,'request',{...s.q,id:2,a:6,b:4});s.doBooking(4,'accept');
  s.act(5,'stop-state',{id:6,value:false});
  assert.throws(()=>s.act(3,'request',{...s.q,id:2,a:6,b:4}));
  assert.equal(s.act(2,'home').stops[6],'Test market');s.doBooking(2,'cancel');
  s.act(5,'stop-state',{id:6,value:true});assert.equal(s.search(2,{a:6,b:4}).length,1);
});

test('revocation resolves waiting bookings and preserves boarded cases for intervention',()=>{
  const s=setup();s.edit();
  for(const id of [2,3]){s.request(id);s.doBooking(1,'accept',id-1);}
  s.db.prepare('UPDATE booking SET arrived=1,boarded=1 WHERE id=2').run();
  assert.throws(()=>s.act(2,'revoke-vehicle',{id:1}));
  s.act(5,'revoke-vehicle',{id:1});
  assert.equal(s.act(2,'home').bookings[0].status,'Cancelled');
  assert.equal(s.act(3,'home').bookings[0].status,'Accepted');
  const incident=s.act(5,'cases').cases.find(c=>c.kind==='On-trip assistance');
  assert.ok(incident);assert.throws(()=>s.act(5,'resolve',{id:incident.id}));
  s.act(5,'resolve',{id:incident.id,safeConclusion:true});
  assert.equal(s.act(3,'home').bookings[0].status,'Ended with assistance');
  assert.equal(s.search().length,0);assert.equal(s.act(1,'home').completedTrips,0);
});

test('commute endpoints, corridor pickups and directions survive saving',()=>{
  const s=setup();s.edit();
  s.act(5,'add-stop',{name:'Fictional halfway stop',minutes:10,corridor:'Kharar corridor'});
  const stop=s.act(2,'home').points.at(-1).id;
  assert.equal(s.search(2,{a:stop,minute:500}).length,1);
  s.act(2,'commute',{a:5,b:stop,minute:960,days:[1]});
  assert.deepEqual(s.act(2,'home').commute,{a:5,b:stop,minute:960,days:[1]});
  s.act(5,'meeting-point',{id:stop,instruction:'At the marked entrance'});
  assert.ok(s.act(2,'home').meetingPoints.some(p=>p.instruction==='At the marked entrance'));
  s.act(2,'privacy-request',{kind:'Correction',note:'Review my display name'});
  assert.equal(s.act(5,'cases').cases[0].kind,'Privacy · Correction');
});

test('unboarded trips cannot earn completion and unanswered requests expire',()=>{
  const s=setup();s.edit();s.request();s.doBooking(1,'accept');s.request(3);
  s.db.prepare('UPDATE ride SET day=?').run(day(-1));
  assert.throws(()=>s.doBooking(1,'complete'));
  assert.equal(s.act(3,'home').bookings[0].status,'Expired');
  assert.equal(s.act(1,'home').completedTrips,0);
});
