import type {DatabaseSync} from 'node:sqlite';
import {day,check} from './domain.ts';

type Kind='Driver'|'Vehicle';
const expiryField={Driver:'driver_until',Vehicle:'vehicle_until'} as const;
const photoPrefix='data:image/jpeg;base64,';
const maxPhotoBytes=200*1024;

function carPhoto(value:unknown){
  const invalid='Choose a JPEG car photo up to 200 KB and 1200 pixels on each side.';
  if(typeof value!=='string'||!value.startsWith(photoPrefix)||value.length>photoPrefix.length+4*Math.ceil(maxPhotoBytes/3))throw Error(invalid);
  const encoded=value.slice(photoPrefix.length),bytes=Buffer.from(encoded,'base64');
  check(bytes.length>=4&&bytes.length<=maxPhotoBytes&&bytes.toString('base64')===encoded&&bytes.readUInt16BE(0)===0xffd8,invalid);

  // Keep image data and coding tables. Strip application metadata and comments, including EXIF.
  const sections=[bytes.subarray(0,2)];
  let offset=2,scanStart=-1,frame=false,scans=0;
  while(offset<bytes.length){
    if(scanStart>=0){
      offset=bytes.indexOf(0xff,offset);
      check(offset>=0,invalid);
    }
    const start=offset;
    check(bytes[offset++]===0xff,invalid);
    while(bytes[offset]===0xff)offset++;
    const marker=bytes[offset++];
    if(scanStart>=0){
      if(marker===0||(marker>=0xd0&&marker<=0xd7))continue;
      sections.push(bytes.subarray(scanStart,start));scanStart=-1;
    }
    if(marker===0xd9){
      check(frame&&scans>0&&offset===bytes.length,invalid);
      sections.push(bytes.subarray(start,offset));
      return photoPrefix+Buffer.concat(sections).toString('base64');
    }
    check(marker>=0xc0&&marker!==0xd8&&!(marker>=0xd0&&marker<=0xd7)&&offset+2<=bytes.length,invalid);
    const length=bytes.readUInt16BE(offset),end=offset+length;
    check(length>=2&&end<=bytes.length,invalid);
    if(marker===0xc0||marker===0xc1||marker===0xc2){
      check(!frame&&length>=11&&bytes[offset+2]===8,invalid);
      const height=bytes.readUInt16BE(offset+3),width=bytes.readUInt16BE(offset+5);
      check(height>0&&height<=1200&&width>0&&width<=1200,invalid);frame=true;
    }
    if(marker===0xda){
      check(frame&&length>=6,invalid);
      scanStart=end;scans++;
    }
    if(!(marker>=0xe0&&marker<=0xef)&&marker!==0xfe)sections.push(bytes.subarray(start,end));
    offset=end;
  }
  throw Error(invalid);
}

export function drivingReviews(db:DatabaseSync,launch=false){
  const guidance={
    Driver:process.env.PILOT_DRIVER_EVIDENCE?.trim()||'',
    Vehicle:process.env.PILOT_VEHICLE_EVIDENCE?.trim()||''
  };
  db.exec(`CREATE TABLE IF NOT EXISTS driving_review(
    id INTEGER PRIMARY KEY, member INTEGER NOT NULL REFERENCES pilot_identity(member),
    kind TEXT NOT NULL CHECK(kind IN ('Driver','Vehicle')), vehicle TEXT NOT NULL,
    instructions TEXT NOT NULL, requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'Pending', reviewer INTEGER REFERENCES pilot_identity(member),
    reviewed_at TEXT, expires TEXT, photo TEXT NOT NULL DEFAULT '');
    CREATE UNIQUE INDEX IF NOT EXISTS pending_driving_review ON driving_review(member,kind) WHERE status='Pending';`);
  // Older pilot databases already have a review table. Serialize schema changes with other workers.
  db.exec('BEGIN IMMEDIATE');
  try{
    if(!db.prepare("SELECT 1 FROM pragma_table_info('driving_review') WHERE name='photo'").get())
      db.exec("ALTER TABLE driving_review ADD COLUMN photo TEXT NOT NULL DEFAULT ''");
    db.exec(`CREATE TRIGGER IF NOT EXISTS clear_decided_vehicle_photo AFTER UPDATE OF status ON driving_review
      WHEN NEW.status<>'Pending' AND NEW.photo<>''
      BEGIN UPDATE driving_review SET photo='' WHERE id=NEW.id; END;`);
    if(launch)db.exec("UPDATE driving_review SET status='Replaced' WHERE status='Pending' AND kind='Vehicle' AND photo=''");
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error}

  function current(id:number){
    return db.prepare('SELECT vehicle,vehicle_photo,driver_until,vehicle_until,affiliation,suspended FROM member WHERE id=?').get(id)!;
  }
  function status(id:number){
    const member=current(id);
    return {vehicle:member.vehicle,hasPhoto:!!member.vehicle_photo,launch,today:day(),checks:(['Driver','Vehicle'] as const).map(kind=>({
      kind,instructions:guidance[kind],validUntil:launch&&kind==='Vehicle'&&!member.vehicle_photo?'':member[expiryField[kind]],
      latest:db.prepare('SELECT status,reviewed_at,expires FROM driving_review WHERE member=? AND kind=? ORDER BY id DESC LIMIT 1').get(id,kind)
    }))};
  }
  // The caller holds the same SQLite write lock used to publish or close rides.
  function request(id:number,v:any){
    const member=current(id),kind:Kind=v.kind;
    check(member.affiliation&&!member.suspended,'Access unavailable.');
    check(kind==='Driver'||kind==='Vehicle','Choose driver or vehicle approval.');
    check(guidance[kind],'Check the evidence instructions with the pilot operator.');
    let vehicle='',photo='';
    if(kind==='Vehicle'){
      check(typeof v.vehicle==='string','Choose a vehicle identifier.');
      vehicle=v.vehicle.trim();
      if(launch){
        vehicle=vehicle.toUpperCase();
        check(/^[A-Z0-9][A-Z0-9 -]{1,19}$/.test(vehicle),'Choose a valid car registration number.');
        if(v.photo!=null&&v.photo!=='')photo=carPhoto(v.photo);
        else if(vehicle===member.vehicle)photo=String(member.vehicle_photo);
        check(photo,'Choose a JPEG photo of this car showing its registration number.');
      }else check(vehicle.length>0&&vehicle.length<=80&&!/[\x00-\x1f\x7f]/.test(vehicle),'Choose a vehicle identifier of up to 80 characters.');
    }
    const pending=db.prepare("SELECT photo FROM driving_review WHERE member=? AND kind=? AND status='Pending'").get(id,kind);
    const switching=kind==='Vehicle'&&(vehicle!==member.vehicle||(launch&&photo!==(pending?.photo??member.vehicle_photo)));
    check(!pending||switching,'Check your pending request.');
    if(switching){
      const offer=db.prepare(`SELECT 1 FROM ride r WHERE driver=? AND closed=0 AND
        (day>=? OR EXISTS(SELECT 1 FROM booking b WHERE b.ride=r.id AND b.status IN ('Pending','Accepted'))) LIMIT 1`).get(id,day());
      check(!offer,'Check your trips. Close outstanding offers before changing vehicle.');
      db.prepare("UPDATE driving_review SET status='Replaced' WHERE member=? AND kind='Vehicle' AND status='Pending'").run(id);
      db.prepare("UPDATE member SET vehicle=?,vehicle_until='',vehicle_photo='' WHERE id=?").run(vehicle,id);
    }
    db.prepare('INSERT INTO driving_review(member,kind,vehicle,instructions,photo) VALUES(?,?,?,?,?)').run(id,kind,vehicle,guidance[kind],photo);
    return {};
  }
  function queue(id:number){
    return db.prepare(`SELECT r.id,i.email,r.kind,r.vehicle,r.instructions,r.requested_at,r.photo<>'' AS hasPhoto
      FROM driving_review r JOIN pilot_identity i ON i.member=r.member
      WHERE r.status='Pending' AND r.member<>? ORDER BY r.id`).all(id);
  }
  function photo(reviewer:number,id:number){
    const row=db.prepare("SELECT photo FROM driving_review WHERE id=? AND member<>? AND status='Pending' AND kind='Vehicle'").get(id,reviewer);
    check(row?.photo,'Access unavailable.');
    return row;
  }
  function decide(reviewer:number,v:any){
    const row=db.prepare("SELECT * FROM driving_review WHERE id=? AND member<>? AND status='Pending'").get(v.id,reviewer);
    check(row,'Access unavailable.');
    const member=current(Number(row.member)),kind=row.kind as Kind;
    check(member.affiliation&&!member.suspended&&(kind==='Driver'||member.vehicle===row.vehicle),'Access unavailable.');
    check(['Approved','Rejected'].includes(v.decision),'Choose a decision.');
    let expires=null;
    if(v.decision==='Approved'){
      check(v.confirmed===true,'Check the required evidence before approving.');
      const date=v.expires;
      check(typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date)&&date>=day()&&
        Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date,
        'Choose a valid expiry date, today or later.');
      check(!member[expiryField[kind]]||date>=String(member[expiryField[kind]]),'Choose an expiry covering the current approval.');
      expires=date;
      if(kind==='Vehicle'){
        check(!launch||row.photo,'Check the car photo before approving.');
        db.prepare('UPDATE member SET vehicle_until=?,vehicle_photo=? WHERE id=?').run(date,row.photo,row.member);
      }else db.prepare('UPDATE member SET driver_until=? WHERE id=?').run(date,row.member);
    }
    db.prepare('UPDATE driving_review SET status=?,reviewer=?,reviewed_at=CURRENT_TIMESTAMP,expires=? WHERE id=?')
      .run(v.decision,reviewer,expires,row.id);
    return {};
  }
  return {status,request,queue,photo,decide};
}
