import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {database,day} from '../rides.ts';

test('two independent HTTP workers race for one seat and reject a cross-community request',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'chalo-')),path=join(dir,'demo.sqlite');
 const db=database(path);
 db.exec("UPDATE ride SET capacity=1; UPDATE member SET role='Faculty' WHERE id IN (2,3)");
 db.close();
 const workers=[];
 const ports=[31182,31183];
 t.after(async()=>{for(const p of workers){const exit=once(p,'exit');p.kill();await exit}rmSync(dir,{recursive:true})});
 for(const port of ports){
   const p=spawn(process.execPath,['server.ts'],{env:{...process.env,PORT:String(port),DB_PATH:path,APP_ENV:'demo',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']});workers.push(p);
   await Promise.race([once(p.stdout,'data'),once(p,'exit').then(()=>{throw Error('Server failed to start')})]);
 }
 const call=(op:string,data:any,cookie='',port=ports[0])=>fetch('http://localhost:'+port+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(data)});
 async function login(id:number){return (await call('login',{id})).headers.get('set-cookie')!.split(';')[0]}
 const [d,p,q,staff]=await Promise.all([1,2,3,4].map(login));
 const f={id:1,a:0,b:3,day:day(1),minute:480,width:0,gender:'Any',roles:[]};
 assert.equal((await call('edit',{id:1,roles:[]},d)).status,200);
 assert.deepEqual(await (await call('search',f,staff)).json(),[]);
 assert.equal((await call('request',{...f,role:'Faculty'},staff)).status,400);
 for(const cookie of [p,q])assert.equal((await call('request',f,cookie)).status,200);
 const results=await Promise.all(ports.map((port,i)=>call('accept',{id:i+1},d,port)));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
 const state=await (await call('home',{},d)).json();
 assert.equal(state.offers[0].seats,0);assert.equal(state.bookings.filter(b=>b.status==='Accepted').length,1);
 assert.equal(state.offers[0].seatGenders.filter(gender=>gender!==null).length,1);
 assert.equal((await call('home',{})).status,401);
});
