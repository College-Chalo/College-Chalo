ALTER TABLE ride ADD COLUMN vehicle_type TEXT NOT NULL DEFAULT 'Unspecified'
  CHECK(vehicle_type IN ('Car','Bike','Unspecified'));
ALTER TABLE booking ADD COLUMN seat INTEGER;
ALTER TABLE member ADD COLUMN share_declaration INTEGER NOT NULL DEFAULT 0
  CHECK(share_declaration IN (0,1));

UPDATE ride SET roles=(SELECT role FROM member WHERE id=ride.driver)
WHERE driver IN (SELECT id FROM member WHERE role IN ('Student','Faculty','Staff'));

CREATE TEMP TABLE community_booking_changes AS
SELECT b.id,b.passenger,r.driver,CASE b.status WHEN 'Pending' THEN 'Unavailable' ELSE 'Cancelled' END AS status
FROM booking b JOIN ride r ON r.id=b.ride
JOIN member p ON p.id=b.passenger JOIN member d ON d.id=r.driver
WHERE b.status IN ('Pending','Accepted') AND coalesce(b.boarded,0)=0 AND r.closed=0
  AND CAST(strftime('%s',r.day||'T00:00:00+05:30') AS INTEGER)+r.minute*60>CAST(strftime('%s','now') AS INTEGER)
  AND (d.role IS NOT p.role OR d.role IS NULL OR d.role NOT IN ('Student','Faculty','Staff'));

INSERT INTO notice(member,message)
SELECT passenger,'Booking #'||id||' · '||status FROM community_booking_changes
UNION ALL
SELECT driver,'Booking #'||id||' · '||status FROM community_booking_changes;
UPDATE booking SET status=(SELECT status FROM community_booking_changes WHERE id=booking.id)
WHERE id IN (SELECT id FROM community_booking_changes);
DROP TABLE community_booking_changes;

WITH seats AS (
  SELECT id,row_number() OVER(PARTITION BY ride ORDER BY id) AS seat FROM booking WHERE status='Accepted'
)
UPDATE booking SET seat=(SELECT seat FROM seats WHERE seats.id=booking.id) WHERE status='Accepted';
CREATE UNIQUE INDEX accepted_seat ON booking(ride,seat) WHERE status='Accepted';

INSERT INTO member(name,role,woman,mail,affiliation,adult,driver_until,vehicle_until,vehicle,declaration,share_declaration)
SELECT 'Priya','Faculty',1,1,1,1,'','','','Woman',1
WHERE (SELECT application_id FROM pragma_application_id)=0
  AND EXISTS (SELECT 1 FROM member WHERE id=1 AND name='Meera' AND role='Faculty' AND vehicle='Demo blue hatchback · DEMO 1')
  AND NOT EXISTS (SELECT 1 FROM member WHERE name='Priya' AND role='Faculty');
UPDATE member SET share_declaration=1
WHERE (SELECT application_id FROM pragma_application_id)=0 AND declaration='Woman'
  AND ((id=1 AND name='Meera' AND role='Faculty') OR (id=2 AND name='Simran' AND role='Student'))
  AND EXISTS (SELECT 1 FROM member WHERE id=1 AND name='Meera' AND role='Faculty' AND vehicle='Demo blue hatchback · DEMO 1');
UPDATE ride SET vehicle_type='Car'
WHERE id=1 AND driver=1 AND (SELECT application_id FROM pragma_application_id)=0
  AND EXISTS (SELECT 1 FROM member WHERE id=1 AND name='Meera' AND role='Faculty' AND vehicle='Demo blue hatchback · DEMO 1');

PRAGMA user_version=5;
