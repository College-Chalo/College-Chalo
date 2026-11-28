# College Chalo

College Chalo helps Chandigarh University students, faculty and staff share rides with others in their own verified campus community. A commuter can save their usual pickup, gate and class-day schedule, then request a seat on a matching trip in either direction.

**Try the free browser demo → [College Chalo](https://college-chalo-cu.agilecherry8.chatgpt.site/)**

## Project status

| | Current state |
|---|---|
| **Public demo** | Live. Anyone can try fictional accounts. Each browser profile stores its own bookings. |
| **Private CU pilot** | Implemented on `main` and tested with fictional records and a test mailbox. The next milestone is a hosted, two-phone rehearsal. |
| **January 2027 target** | A free, invite-only morning commute on one confirmed corridor. Campus onboarding opens after the team confirms the route, operators, permissions and support coverage. |

<img src="docs/mobile-preview.png" width="270" alt="Mobile ride search showing Kharar Bus Stand and CU Gate No. 2">

## Try a booking in two minutes

Build the browser demo from this checkout and open it in **two tabs of the same browser profile**. Select **Meera · Faculty** in one and **Priya · Faculty** in the other.

1. In Priya’s **Find a ride**, find Meera’s sample 08:00 IST car ride from **Kharar Bus Stand to CU Gate No. 2**. It shows the driver’s declaration and two gray passenger seats. The same offer is unavailable to Simran’s student account.
2. Turn on **Women-only rides**, then choose **Request one seat**. In Meera’s **My trips**, refresh and **Accept**.
3. Both accounts now show **Accepted** and the boarding vehicle. Meera’s offer shows one pink booked seat and one gray available seat. Cancel from Priya’s tab and refresh Meera’s to see both seats available again.

The sample ride is dated for the day after the demo is first opened in that browser. Returning later? Publish a fresh offer as Meera and search for the same date as Priya. Use fictional details throughout.

## How the private pilot works

| Stage | What a member can do |
|---|---|
| **Join** | Sign in with a single-use email code valid for ten minutes. A designated reviewer confirms campus role and adult eligibility before the member can book. Offering seats also requires current approvals for the driver and the specific vehicle. |
| **Match** | Choose a listed pickup and CU Gate No. 2, Gate No. 3 or VIP Gate. Students ride with students, faculty with faculty, and staff with staff. Members who declare Woman can filter for a woman driver and women passengers for the entire ride. |
| **Check seats** | Offers show car or bike, the driver’s shared declaration, and the passenger seats. Blue marks booked male, pink marks booked female, and light gray marks available. Booked seats with private or undisclosed gender have their own label. |
| **Plan the week** | Save pickup, gate, direction, days and time. Drivers can publish one journey or repeat it across four weeks. Every occurrence must fit the driver and vehicle approval periods. |
| **Meet and board** | An accepted booking shows the vehicle, configured meeting instructions and duty contact. The driver marks arrival and the passenger confirms boarding. The suggested five-minute wait starts at the later of scheduled pickup and actual driver arrival. The driver can then record a no-show manually. |
| **Finish or get help** | After boarding and scheduled arrival, the driver can complete the trip. Members can report a booking, block another member or submit a private data request. Revoking approval cancels affected unboarded bookings and routes already-boarded cases to the duty operator. |

**Pricing.** The planned pilot is free. The app can model a contribution ₹5–₹10 below a verified one-way public transport fare for the same route and direction. The first five completed driver journeys carry zero estimated platform fee. Three passengers sharing one journey count once. The fee after journey five is undecided, and the app collects no payments.

## Run locally

Use **Node.js 24**. The server uses Node’s built-in SQLite support and runs directly from the checkout.

```sh
git clone https://github.com/College-Chalo/College-Chalo.git
cd College-Chalo
npm start
```

Open **http://127.0.0.1:3030**. For this server-based demo, use a normal window for Meera and a private window for Priya. They get separate sign-in cookies and share one SQLite database. The database persists across restarts. For a fresh rehearsal, use a new path such as `DB_PATH=data/rehearsal-02.sqlite npm start`.

To build the public browser version, run `node preview/build.mjs` and serve `dist/` at the root of a static host. The build verifies the downloaded sql.js engine checksum. For an offline build, point `SQL_JS_PATH` at a cached copy of that engine.

## Verification

The November pilot release passed **30 automated Node tests and three browser suites**. Checks include two workers competing for the last seat, 60 commuter sessions making 660 refreshes, and an accepted booking surviving a server restart and restoration from backup. Browser tests use fictional identities and local mail delivery. [Verified release run](https://github.com/College-Chalo/College-Chalo/actions/runs/46188698166) · [Current CI](https://github.com/College-Chalo/College-Chalo/actions/workflows/checks.yml)

```sh
npm run build
npm test

# Browser suites, from a Python virtual environment
python -m pip install playwright==1.56.0
python -m playwright install --with-deps chromium
python tests/staging.py
python tests/browser.py
node preview/build.mjs
python tests/preview.py
```

## Before inviting CU commuters

- **Campus team:** designate an operator, authorized reviewers, staffed contact and escalation hours. Confirm eligibility evidence, approval expiry, retention decisions and how privacy requests will be fulfilled.
- **Route team:** walk the proposed Kharar Bus Stand–Khanpur Chowk–CU Gate No. 2 corridor during the morning commute. Confirm the side of the road, permitted stopping point, gate access and timetable.
- **Technical team:** provision HTTPS hosting and persistent storage, configure an authorized email sender and invited test inboxes, and verify off-host backup recovery. Rehearse a cancellation with the passenger’s phone locked and confirm the message reaches them.
- **Before charging:** confirm local one-way fares, the applicable transport arrangements and insurance coverage.

The campus operating guide covers the proposed trial and review workflows. The staging guide covers host configuration, mail delivery, monitoring, backups and the two-phone rehearsal. [Campus pilot guide](PILOT.md) · [Private staging guide](deploy/STAGING.md)
