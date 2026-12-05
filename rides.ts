import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';

import {day,service as createService,type Launch} from './domain.ts';
export {day,check,roles,roleList,filters} from './domain.ts';
export function database(path:string,seed=true,pilot=false){
  mkdirSync(dirname(path),{recursive:true});
  const db=new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
  db.exec('BEGIN IMMEDIATE');
  try{
    const version=db.prepare('PRAGMA user_version').get()!.user_version;
    const pilotId=1129664588;
    const marked=db.prepare('PRAGMA application_id').get()!.application_id===pilotId;
    if(version && pilot!==marked)throw Error('Choose a separate database for pilot and classroom modes.');
    if(!version){
      if(pilot)db.exec('PRAGMA application_id='+pilotId);
      db.exec(readFileSync(new URL('./migrations/001.sql',import.meta.url),'utf8'));
      if(seed&&!pilot){
        const ins=db.prepare('INSERT INTO member(id,name,role,woman,mail,affiliation,adult,driver_until,vehicle_until,vehicle,mod) VALUES(?,?,?,?,1,1,1,?,?,?,?)');
        for(const [id,name,role,woman,driver,mod] of [[1,'Meera','Faculty',1,1,0],[2,'Simran','Student',1,0,0],[3,'Kabir','Student',0,0,0],[4,'Aman','Staff',0,1,0],[5,'Noor','Staff',0,0,1]] as const){
          ins.run(id,name,role,woman,driver?day(365):'',driver?day(365):'',driver?'Demo blue hatchback · DEMO '+id:'',mod);
        }
        db.exec("INSERT INTO member(id,name,role,woman,mail,affiliation,adult,driver_until,vehicle_until,vehicle) VALUES(6,'Jas','Student',0,0,0,0,'','','Demo silver hatchback · DEMO 6')");
        db.prepare("INSERT INTO ride(driver,a,b,day,minute,capacity,roles,women) VALUES(1,0,3,?,480,2,'Faculty',0)").run(day(1));
      }
    }
    if(db.prepare('PRAGMA user_version').get()!.user_version===1)
      db.exec(readFileSync(new URL('./migrations/002.sql',import.meta.url),'utf8'));
    if(db.prepare('PRAGMA user_version').get()!.user_version===2)db.exec(readFileSync(new URL('./migrations/003.sql',import.meta.url),'utf8'));
    if(db.prepare('PRAGMA user_version').get()!.user_version===3)db.exec(readFileSync(new URL('./migrations/004.sql',import.meta.url),'utf8'));
    if(db.prepare('PRAGMA user_version').get()!.user_version===4)db.exec(readFileSync(new URL('./migrations/005.sql',import.meta.url),'utf8'));
    if(db.prepare('PRAGMA user_version').get()!.user_version===5)db.exec(readFileSync(new URL('./migrations/006.sql',import.meta.url),'utf8'));
    db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');db.close();throw e}
  return db;
}
export function service(db:DatabaseSync,launch?:Launch){
  return createService(db,{contact:process.env.CAMPUS_SUPPORT||'',hours:process.env.SUPPORT_HOURS||''},launch);
}
