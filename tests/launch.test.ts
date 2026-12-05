import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import test,{type TestContext} from 'node:test';
import {database,day,service} from '../rides.ts';

function setup(t:TestContext){
  const dir=mkdtempSync(join(tmpdir(),'college-chalo-launch-'));
  const db=database(join(dir,'pilot.sqlite'),false,true);
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const insert=db.prepare(`INSERT INTO member(id,name,role,woman,mail,affiliation,adult,driver_until,vehicle_until,vehicle,mod,declaration,vehicle_photo)
    VALUES(?,?,?,1,1,1,1,?,?,?,?,'Woman',?)`);
  for(const [id,name,role,mod] of [[1,'Provider','Faculty',0],[2,'Student','Student',0],[3,'Staff','Staff',0],[4,'Moderator','Staff',1],[5,'Faculty','Faculty',0]] as const){
    insert.run(id,name,role,day(30),day(30),'Demo car',mod,'reviewed-photo');
  }
  const {act,pickups}=service(db,{facultyStudents:true});
  const stop=pickups().find(point=>point.name==='GBP Crest').id;
  const route={a:stop,b:3,day:day(2),minute:480};
  const query={...route,gender:'Women-only ride',roles:['Staff'],width:240};
  function configure(){
    act(4,'stop-location',{id:stop,latitude:30.1,longitude:76.1,minutes:30});
    act(4,'stop-location',{id:3,latitude:30.2,longitude:76.2});
    act(4,'stop-state',{id:stop,value:true});
  }
  return {act,db,pickups,route,query,configure,stop};
}

test('launch opens configured Corridor A routes and enforces community and timing',t=>{
  const {act,db,pickups,route,query,configure,stop}=setup(t);
  assert.deepEqual(pickups().map(p=>p.name),['GBP Crest','Modern Valley','Amarya']);
  assert.throws(()=>act(4,'stop-state',{id:stop,value:true}));
  assert.throws(()=>act(3,'search',query));
  configure();
  assert.throws(()=>act(1,'offer',{...route,a:0,capacity:2}));
  assert.throws(()=>act(1,'offer',{...route,capacity:1,vehicleType:'Bike'}));
  act(1,'offer',{...route,capacity:2});
  const [offer]=act(3,'search',{...query,minute:495});
  assert.equal(offer.vehicleType,'Car');
  assert.equal(act(3,'search',{...query,minute:496}).length,0);
  assert.equal(act(2,'search',{...query,roles:['Faculty']}).length,0);
  assert.throws(()=>act(2,'request',{...query,id:offer.id}));
  const launchWithoutPermission=service(db,{facultyStudents:false});
  assert.throws(()=>launchWithoutPermission.act(1,'student-carry',{value:true}));
  act(1,'student-carry',{value:true});
  assert.equal(act(2,'search',query)[0].carryStudents,true);
  assert.equal(launchWithoutPermission.act(2,'search',query).length,0);
  act(2,'request',{...query,id:offer.id});
  act(1,'student-carry',{value:false});
  assert.equal(act(2,'home').bookings[0].status,'Unavailable');
  assert.equal(act(1,'home').user.vehicle_photo,undefined);
});

test('launch accepts a recurring request atomically and shares payment and vehicle only after confirmation',t=>{
  const {act,route,query,configure}=setup(t);
  configure();
  act(1,'upi',{address:'provider@upi'});
  act(1,'offer',{...route,capacity:1,weeks:2,costShare:12});
  const [offer]=act(3,'search',query);
  act(3,'request',{...query,id:offer.id,weeks:2});
  act(3,'request',{...query,id:offer.id,weeks:2});
  const [second,first]=act(3,'home').bookings;
  assert.equal(first.requestSeries,second.requestSeries);
  assert.equal(first.upi,null);
  assert.equal(first.vehiclePhoto,null);
  act(5,'request',{...query,day:second.day,id:second.ride});
  const [conflict]=act(5,'home').bookings;
  act(1,'accept',{id:conflict.id});
  assert.throws(()=>act(1,'accept-series',{id:first.id}));
  assert.deepEqual(act(3,'home').bookings.map(b=>b.status),['Pending','Pending']);
  act(5,'cancel',{id:conflict.id});
  act(1,'accept-series',{id:first.id});
  act(1,'upi',{address:'changed@upi'});
  assert.deepEqual(act(3,'home').bookings.map(b=>[b.status,b.costShare,b.upi,b.vehiclePhoto]),[
    ['Accepted',12,'provider@upi','/vehicle-photo/'+second.id],
    ['Accepted',12,'provider@upi','/vehicle-photo/'+first.id],
  ]);
  assert.equal(act(1,'home').bookings.find(b=>b.id===first.id).upi,null);
  assert.throws(()=>act(1,'arrive',{id:first.id}));
  assert.throws(()=>act(3,'board',{id:first.id}));
});

test('passengers can request several days within a single week of a daily offer',t=>{
  const {act,route,query,configure}=setup(t);
  configure();
  const days=[0,1,2,3,4,5,6];
  act(1,'offer',{...route,capacity:1,weeks:1,days});
  const [offer]=act(3,'search',query);
  act(3,'request',{...query,id:offer.id,weeks:1,days});
  const bookings=act(3,'home').bookings;
  assert.equal(bookings.length,7);
  act(1,'accept-series',{id:bookings[0].id});
  assert.deepEqual(act(3,'home').bookings.map(b=>b.status),Array(7).fill('Accepted'));
});

test('pilot upgrade removes unsupported future seats and preserves boarded or past bookings',t=>{
  const dir=mkdtempSync(join(tmpdir(),'college-chalo-launch-upgrade-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'pilot.sqlite'),legacy=new DatabaseSync(path);
  legacy.exec('PRAGMA application_id=1129664588');
  for(const version of ['001','002','003','004','005']){
    legacy.exec(readFileSync(new URL('../migrations/'+version+'.sql',import.meta.url),'utf8'));
  }
  legacy.exec("INSERT INTO member(id,name,role) VALUES(1,'Driver','Faculty'),(2,'One','Faculty'),(3,'Two','Faculty')");
  legacy.exec("INSERT INTO pickup(id,name,minutes,corridor) VALUES(9,'GBP Crest',30,'Corridor A')");
  const offer=legacy.prepare("INSERT INTO ride(id,driver,a,b,day,minute,capacity,vehicle_type) VALUES(?,1,?,3,?,480,2,?)");
  offer.run(1,0,day(1),'Car');
  offer.run(2,9,day(2),'Bike');
  offer.run(3,0,day(-2),'Car');
  offer.run(4,9,day(3),'Car');
  legacy.exec(`INSERT INTO booking(id,ride,passenger,status,boarded) VALUES
    (1,1,2,'Accepted',NULL),(2,1,3,'Accepted',1),(3,2,2,'Pending',NULL),
    (4,3,2,'Accepted',NULL),(5,4,2,'Pending',NULL)`);
  legacy.close();
  const db=database(path,false,true);
  try{
    assert.deepEqual(db.prepare('SELECT status FROM booking ORDER BY id').all().map(b=>b.status),
      ['Cancelled','Accepted','Unavailable','Accepted','Pending']);
    assert.deepEqual(db.prepare('SELECT closed FROM ride ORDER BY id').all().map(r=>r.closed),[0,1,0,0]);
    assert.equal(db.prepare('SELECT count(*) AS n FROM notice').get()?.n,4);
    assert.equal(db.prepare('SELECT enabled FROM pickup WHERE id=9').get()?.enabled,0);
  }finally{db.close();}
});
