ALTER TABLE member ADD COLUMN carry_students INTEGER NOT NULL DEFAULT 0 CHECK(carry_students IN (0,1));
ALTER TABLE member ADD COLUMN upi TEXT NOT NULL DEFAULT '';
ALTER TABLE member ADD COLUMN vehicle_photo TEXT NOT NULL DEFAULT '';
ALTER TABLE ride ADD COLUMN series INTEGER REFERENCES ride;
ALTER TABLE ride ADD COLUMN cost_share INTEGER;
ALTER TABLE booking ADD COLUMN cost_share INTEGER;
ALTER TABLE booking ADD COLUMN payee_upi TEXT;
ALTER TABLE booking ADD COLUMN request_series INTEGER REFERENCES booking;
CREATE TABLE stop_location(stop INTEGER PRIMARY KEY, latitude REAL NOT NULL, longitude REAL NOT NULL);
CREATE UNIQUE INDEX ride_series_day ON ride(series,day) WHERE series IS NOT NULL;
CREATE INDEX booking_request_series ON booking(request_series) WHERE request_series IS NOT NULL;

-- The pilot operator supplies the coordinates and travel times before opening these stops.
UPDATE pickup SET corridor='Corridor A',enabled=0
WHERE name IN ('GBP Crest','Modern Valley','Amarya')
  AND (SELECT application_id FROM pragma_application_id)=1129664588;
INSERT INTO pickup(id,name,minutes,enabled,corridor)
SELECT (SELECT max(5,coalesce(max(id),5))+1 FROM pickup),'GBP Crest',0,0,'Corridor A'
WHERE (SELECT application_id FROM pragma_application_id)=1129664588
  AND NOT EXISTS (SELECT 1 FROM pickup WHERE name='GBP Crest');
INSERT INTO pickup(id,name,minutes,enabled,corridor)
SELECT (SELECT max(5,coalesce(max(id),5))+1 FROM pickup),'Modern Valley',0,0,'Corridor A'
WHERE (SELECT application_id FROM pragma_application_id)=1129664588
  AND NOT EXISTS (SELECT 1 FROM pickup WHERE name='Modern Valley');
INSERT INTO pickup(id,name,minutes,enabled,corridor)
SELECT (SELECT max(5,coalesce(max(id),5))+1 FROM pickup),'Amarya',0,0,'Corridor A'
WHERE (SELECT application_id FROM pragma_application_id)=1129664588
  AND NOT EXISTS (SELECT 1 FROM pickup WHERE name='Amarya');

CREATE TEMP TABLE v1_unsupported_rides AS
SELECT r.id FROM ride r
WHERE (SELECT application_id FROM pragma_application_id)=1129664588
  AND r.closed=0
  AND CAST(strftime('%s',r.day||'T00:00:00+05:30') AS INTEGER)+r.minute*60>CAST(strftime('%s','now') AS INTEGER)
  AND (r.vehicle_type<>'Car' OR NOT EXISTS (
    SELECT 1 FROM pickup p WHERE p.corridor='Corridor A'
      AND ((r.a IN (3,4,5) AND p.id=r.b) OR (r.b IN (3,4,5) AND p.id=r.a))
  ));
CREATE TEMP TABLE v1_booking_changes AS
SELECT b.id,b.passenger,r.driver,CASE b.status WHEN 'Pending' THEN 'Unavailable' ELSE 'Cancelled' END AS status
FROM booking b JOIN ride r ON r.id=b.ride
WHERE r.id IN (SELECT id FROM v1_unsupported_rides)
  AND b.status IN ('Pending','Accepted') AND coalesce(b.boarded,0)=0;
INSERT INTO notice(member,message)
SELECT passenger,'Booking #'||id||' · '||status||' · Outside the V1 pilot route or vehicle scope' FROM v1_booking_changes
UNION ALL
SELECT driver,'Booking #'||id||' · '||status||' · Outside the V1 pilot route or vehicle scope' FROM v1_booking_changes;
UPDATE booking SET status=(SELECT status FROM v1_booking_changes WHERE id=booking.id)
WHERE id IN (SELECT id FROM v1_booking_changes);
UPDATE ride SET closed=1 WHERE id IN (SELECT id FROM v1_unsupported_rides)
  AND NOT EXISTS (SELECT 1 FROM booking b WHERE b.ride=ride.id AND b.status='Accepted' AND b.boarded>0);
DROP TABLE v1_booking_changes;
DROP TABLE v1_unsupported_rides;
PRAGMA user_version=6;
