import {DatabaseSync} from 'node:sqlite';
import {mkdir,statfs} from 'node:fs/promises';
import {join} from 'node:path';
import {snapshot} from './snapshot.mjs';

const [operation,file,directory]=process.argv.slice(2);
if(!file)throw Error('Supply the pilot database path.');
process.umask(0o077);
if(operation==='backup'){
  if(!directory)throw Error('Supply a private backup directory on a separate persistent mount.');
  await mkdir(directory,{recursive:true,mode:0o700});
  await snapshot(file,join(directory,'college-chalo-'+new Date().toISOString().replaceAll(':','-')+'.sqlite'));
}else if(operation==='check'){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    const count=db.prepare('SELECT count(*) AS n FROM pilot_alert WHERE delivered IS NULL AND (attempts>=3 OR next_at<? AND next_at<>0)').get(Date.now()-300000).n;
    const {bavail,bsize}=await statfs(file);
    if(count||bavail*bsize<64*1024*1024)throw Error('Check mail backlog and available disk space.');
    console.log('Database readable, disk space and retry queue OK.');
  }finally{db.close();}
}else throw Error('Choose backup or check.');
