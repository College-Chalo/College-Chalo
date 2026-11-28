import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {database} from '../rides.ts';
import {pilotService} from '../pilot.ts';
import {snapshot} from '../deploy/snapshot.mjs';
import {DatabaseSync} from 'node:sqlite';

test('invited mail delivery, retry after provider error and online backup',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'staging-mail-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'pilot.sqlite'),destination=join(dir,'backup.sqlite');
  const db=database(path,false,true);
  t.after(()=>db.close());
  Object.assign(process.env,{PILOT_EMAIL_DOMAINS:'example.test',PILOT_INVITE_ONLY:'1',
    PILOT_INVITED_EMAILS:'review@example.test,member@example.test',PILOT_REVIEWERS:'review@example.test',
    RESEND_API_KEY:'test-only',PILOT_EMAIL_FROM:'demo@example.test'});
  const service=pilotService(db);
  const member='member@example.test';
  let code='';
  const provider=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    const body=JSON.parse(options.body);
    assert.deepEqual(body.to,[member]);
    assert.equal(body.from,'demo@example.test');
    code=body.text.split('\n')[0];
    return new Response(null,{status:provider.mock.callCount()===0?503:200});
  });
  await assert.rejects(service.sendCode('other@example.test'),/invited/);
  assert.equal(provider.mock.callCount(),0);
  await assert.rejects(service.sendCode(member),/delivery failed/);
  await service.sendCode(member);
  const id=service.redeem(member,code);
  db.prepare('INSERT INTO session VALUES(?,?,?)').run('test-session',id,Date.now()+60000);
  process.env.PILOT_INVITED_EMAILS='review@example.test';
  pilotService(db);
  assert.equal(db.prepare('SELECT count(*) n FROM session WHERE member=?').get(id).n,0);
  await snapshot(path,destination);
  await assert.rejects(snapshot(path,destination),{code:'EEXIST'});
  const restored=new DatabaseSync(destination,{readOnly:true});
  try{assert.equal(restored.prepare('SELECT email FROM pilot_identity WHERE member=?').get(id).email,member);}
  finally{restored.close();}
});
