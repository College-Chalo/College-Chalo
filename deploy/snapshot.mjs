import {DatabaseSync,backup} from 'node:sqlite';
import {link,mkdtemp,rm} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';

export async function snapshot(source,destination){
  // Build privately, then publish atomically without replacing an existing file.
  const temporary=await mkdtemp(join(dirname(resolve(destination)),'.pilot-snapshot-'));
  const copy=join(temporary,'copy.sqlite');
  try{
    const db=new DatabaseSync(source,{readOnly:true});
    try{
      db.prepare('SELECT member FROM pilot_identity LIMIT 1').get();
      await backup(db,copy);
    }finally{db.close();}
    const check=new DatabaseSync(copy,{readOnly:true});
    try{
      if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||
         check.prepare('PRAGMA foreign_key_check').get())throw Error('Snapshot integrity check failed.');
    }finally{check.close();}
    await link(copy,destination);
  }finally{await rm(temporary,{recursive:true,force:true});}
}
if(import.meta.main){
  if(process.argv.length!==4)throw Error('Usage: node deploy/snapshot.mjs SOURCE NEW_DESTINATION');
  process.umask(0o077);
  await snapshot(process.argv[2],process.argv[3]);
}
