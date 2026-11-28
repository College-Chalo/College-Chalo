import type {DatabaseSync} from 'node:sqlite';
import {day,check} from './domain.ts';

type Kind='Driver'|'Vehicle';
const expiryField={Driver:'driver_until',Vehicle:'vehicle_until'} as const;

export function drivingReviews(db:DatabaseSync){
  const guidance={
    Driver:process.env.PILOT_DRIVER_EVIDENCE?.trim()||'',
    Vehicle:process.env.PILOT_VEHICLE_EVIDENCE?.trim()||''
  };
  db.exec(`CREATE TABLE IF NOT EXISTS driving_review(
    id INTEGER PRIMARY KEY, member INTEGER NOT NULL REFERENCES pilot_identity(member),
    kind TEXT NOT NULL CHECK(kind IN ('Driver','Vehicle')), vehicle TEXT NOT NULL,
    instructions TEXT NOT NULL, requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'Pending', reviewer INTEGER REFERENCES pilot_identity(member),
    reviewed_at TEXT, expires TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS pending_driving_review ON driving_review(member,kind) WHERE status='Pending';`);

  function current(id:number){
    return db.prepare('SELECT vehicle,driver_until,vehicle_until,affiliation,suspended FROM member WHERE id=?').get(id)!;
  }
  function status(id:number){
    const member=current(id);
    return {vehicle:member.vehicle,today:day(),checks:(['Driver','Vehicle'] as const).map(kind=>({
      kind,instructions:guidance[kind],validUntil:member[expiryField[kind]],
      latest:db.prepare('SELECT status,reviewed_at,expires FROM driving_review WHERE member=? AND kind=? ORDER BY id DESC LIMIT 1').get(id,kind)
    }))};
  }
  // The caller holds the same SQLite write lock used to publish or close rides.
  function request(id:number,v:any){
    const member=current(id),kind:Kind=v.kind;
    check(member.affiliation&&!member.suspended,'Access unavailable.');
    check(kind==='Driver'||kind==='Vehicle','Choose driver or vehicle approval.');
    check(guidance[kind],'Check the evidence instructions with the pilot operator.');
    let vehicle='';
    if(kind==='Vehicle'){
      check(typeof v.vehicle==='string','Choose a vehicle identifier.');
      vehicle=v.vehicle.trim();
      check(vehicle.length>0&&vehicle.length<=80&&!/[\x00-\x1f\x7f]/.test(vehicle),'Choose a vehicle identifier of up to 80 characters.');
    }
    const switching=kind==='Vehicle'&&vehicle!==member.vehicle;
    if(switching){
      const offer=db.prepare(`SELECT 1 FROM ride r WHERE driver=? AND closed=0 AND
        (day>=? OR EXISTS(SELECT 1 FROM booking b WHERE b.ride=r.id AND b.status IN ('Pending','Accepted'))) LIMIT 1`).get(id,day());
      check(!offer,'Check your trips. Close outstanding offers before changing vehicle.');
      db.prepare("UPDATE driving_review SET status='Replaced' WHERE member=? AND kind='Vehicle' AND status='Pending'").run(id);
      db.prepare("UPDATE member SET vehicle=?,vehicle_until='' WHERE id=?").run(vehicle,id);
    }
    const pending=db.prepare("SELECT 1 FROM driving_review WHERE member=? AND kind=? AND status='Pending'").get(id,kind);
    check(!pending,'Check your pending request.');
    db.prepare('INSERT INTO driving_review(member,kind,vehicle,instructions) VALUES(?,?,?,?)').run(id,kind,vehicle,guidance[kind]);
    return {};
  }
  function queue(id:number){
    return db.prepare(`SELECT r.id,i.email,r.kind,r.vehicle,r.instructions,r.requested_at
      FROM driving_review r JOIN pilot_identity i ON i.member=r.member
      WHERE r.status='Pending' AND r.member<>? ORDER BY r.id`).all(id);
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
      db.prepare('UPDATE member SET '+expiryField[kind]+'=? WHERE id=?').run(date,row.member);
    }
    db.prepare('UPDATE driving_review SET status=?,reviewer=?,reviewed_at=CURRENT_TIMESTAMP,expires=? WHERE id=?')
      .run(v.decision,reviewer,expires,row.id);
    return {};
  }
  return {status,request,queue,decide};
}
