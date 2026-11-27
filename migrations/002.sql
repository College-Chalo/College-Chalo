ALTER TABLE member ADD COLUMN declaration TEXT NOT NULL DEFAULT 'Undisclosed';
UPDATE member SET declaration='Woman' WHERE woman=1;
ALTER TABLE ride ADD COLUMN audience TEXT NOT NULL DEFAULT 'Any';
UPDATE ride SET audience='Woman' WHERE women=1;
ALTER TABLE booking ADD COLUMN quoted_rupees INTEGER;
CREATE TABLE reference_fare (
 a INTEGER NOT NULL, b INTEGER NOT NULL, baseline INTEGER NOT NULL CHECK(baseline>0),
 discount INTEGER NOT NULL CHECK(discount BETWEEN 5 AND 10 AND discount<=baseline),
 PRIMARY KEY(a,b)
);
CREATE TABLE completed_trip (
 ride INTEGER PRIMARY KEY REFERENCES ride(id), driver INTEGER NOT NULL REFERENCES member(id),
 ordinal INTEGER NOT NULL, UNIQUE(driver,ordinal)
);
INSERT INTO completed_trip(ride,driver,ordinal)
SELECT ride,driver,row_number() OVER(PARTITION BY driver ORDER BY first_completion)
FROM (SELECT r.id ride,r.driver,min(b.id) first_completion FROM ride r
 JOIN booking b ON b.ride=r.id WHERE b.status='Completed' GROUP BY r.id);
PRAGMA user_version=2;
