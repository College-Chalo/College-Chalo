import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {database} from '../rides.ts';

test('sixty independent commuters can refresh their trip screens in the same minute',async t=>{
  const directory=mkdtempSync(join(tmpdir(),'college-morning-'));
  const file=join(directory,'demo.sqlite');
  const db=database(file),cookies=[];
  for(let i=0;i<60;i++){
    const member=db.prepare("INSERT INTO member(name,role,mail,affiliation,adult) VALUES(?,'Student',1,1,1)").run('Test '+i);
    const token=randomBytes(32).toString('hex');
    db.prepare('INSERT INTO session VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'),member.lastInsertRowid,Date.now()+600000);
    cookies.push('sid='+token);
  }
  db.close();
  const child=spawn(process.execPath,['server.ts'],{env:{...process.env,APP_ENV:'demo',NODE_ENV:'test',DB_PATH:file,PORT:'31204'},stdio:['ignore','pipe','inherit']});
  t.after(async()=>{if(child.exitCode===null){const end=once(child,'exit');child.kill();await end;}rmSync(directory,{recursive:true,force:true});});
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server failed to start');})]);
  for(let round=0;round<11;round++){
    await Promise.all(cookies.map(async cookie=>{
      const response=await fetch('http://127.0.0.1:31204/api/home',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:'{}'});
      assert.equal(response.status,200);assert.equal((await response.json()).user.role,'Student');
    }));
  }
});
