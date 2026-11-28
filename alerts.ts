import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';

type Send=(address:string,subject:string,text:string,key:string)=>Promise<void>;
export function bookingAlerts(db:DatabaseSync,send:Send,origin:string){
  db.exec(`CREATE TABLE IF NOT EXISTS pilot_alert(
    id INTEGER PRIMARY KEY, member INTEGER NOT NULL REFERENCES member, booking INTEGER NOT NULL REFERENCES booking,
    event TEXT NOT NULL, token TEXT NOT NULL UNIQUE DEFAULT(lower(hex(randomblob(16)))),
    created INTEGER NOT NULL DEFAULT (unixepoch()*1000), attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0, lease TEXT, delivered INTEGER,
    UNIQUE(member,booking,event));
    CREATE TRIGGER IF NOT EXISTS pilot_request_alert AFTER INSERT ON booking WHEN NEW.status='Pending'
    BEGIN INSERT OR IGNORE INTO pilot_alert(member,booking,event) SELECT driver,NEW.id,NEW.status FROM ride WHERE id=NEW.ride; END;
    CREATE TRIGGER IF NOT EXISTS pilot_status_alert AFTER UPDATE OF status ON booking WHEN NEW.status<>OLD.status
    BEGIN
      INSERT OR IGNORE INTO pilot_alert(member,booking,event) VALUES(NEW.passenger,NEW.id,NEW.status);
      INSERT OR IGNORE INTO pilot_alert(member,booking,event) SELECT driver,NEW.id,NEW.status FROM ride WHERE id=NEW.ride;
    END;
    CREATE TRIGGER IF NOT EXISTS pilot_assistance_alert AFTER INSERT ON incident WHEN NEW.kind='On-trip assistance'
    BEGIN
      INSERT OR IGNORE INTO pilot_alert(member,booking,event) SELECT passenger,id,NEW.kind FROM booking WHERE id=NEW.booking;
      INSERT OR IGNORE INTO pilot_alert(member,booking,event) SELECT r.driver,b.id,NEW.kind FROM booking b JOIN ride r ON r.id=b.ride WHERE b.id=NEW.booking;
    END;
    CREATE INDEX IF NOT EXISTS pilot_alert_pending ON pilot_alert(next_at,id) WHERE delivered IS NULL;`);
  async function drain(limit=25){
    for(let i=0;i<limit;i++){
      const now=Date.now(),lease=randomUUID();
      const row=db.prepare(`UPDATE pilot_alert SET lease=?,next_at=?,attempts=attempts+1 WHERE id=(
        SELECT id FROM pilot_alert WHERE delivered IS NULL AND next_at<=? ORDER BY id LIMIT 1)
        RETURNING id,member,booking,event,token,attempts`).get(lease,now+60000,now);
      if(!row)return;
      try{
        const info=db.prepare('SELECT email,status FROM pilot_identity,booking WHERE member=? AND booking.id=?').get(row.member,row.booking);
        if(info&&(info.status===row.event||row.event==='On-trip assistance')){
          await send(String(info.email),'College Chalo booking update',
            'Booking #'+row.booking+' · '+row.event+'. Open My trips for details.'+(origin?' '+origin+'/rides':''),String(row.token));
        }
        db.prepare('UPDATE pilot_alert SET delivered=?,lease=NULL WHERE id=? AND lease=?').run(Date.now(),row.id,lease);
      }catch{
        const delay=Math.min(3600000,10000*2**Math.min(Number(row.attempts),9));
        db.prepare('UPDATE pilot_alert SET next_at=?,lease=NULL WHERE id=? AND lease=?').run(Date.now()+delay,row.id,lease);
      }
    }
  }
  return {drain};
}
