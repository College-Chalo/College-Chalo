import test from 'node:test';
import assert from 'node:assert/strict';
import {database,service,day} from '../rides.ts';
function setup(){
 const db=database(':memory:'),{act}=service(db),q={a:0,b:2,day:day(1),minute:480,width:30,roles:[],gender:'Any'};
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
test('direction, intermediate pickup, timing and date',()=>{const s=setup();s.edit();assert.equal(s.search(2,{a:1,minute:495,width:0}).length,1);for(const f of [{a:2,b:0},{day:day(2)},{minute:600}])assert.equal(s.search(2,f).length,0);s.act(1,'offer',{...s.q,a:2,b:0,capacity:1});assert.equal(s.search(2,{a:2,b:0}).length,1)});
test('fictional onboarding requires moderator approval',()=>{const s=setup();s.edit();assert.equal(s.search(6).length,0);s.act(6,'onboard');assert.throws(()=>s.act(6,'verify',{id:1}));s.act(5,'verify',{id:1});assert.equal(s.search(6).length,1)});
