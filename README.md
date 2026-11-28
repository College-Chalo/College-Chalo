# College - Chalo

**Open the browser demo → [College Chalo](https://college-chalo-cu.agilecherry8.chatgpt.site)**

Anyone with the link can try fictional profiles. Each browser keeps its own demo rides. To try both sides, open Meera in one tab and Simran in another tab of the same browser. In Meera’s **My trips**, edit the sample ride and select **All verified members** so Simran can request a seat. Use fictional details only.

College - Chalo connects CU day scholars with students, faculty and staff already driving to campus. Members book a seat between a listed public stop and a named campus gate. The demo is free. The local Node.js version supports independent browser sessions sharing one database. All identities, verification records and boarding details are fictional. Stops and journey times are proposed.

<img src="docs/mobile-preview.png" width="260" alt="Mobile ride search from Kharar Bus Stand to CU Gate No. 2">

## Private pilot sign-in

The Node server also supports a separate email sign-in and reviewer workflow. See [pilot setup and walkthrough](PILOT.md#member-sign-in-and-role-review).

## Start a classroom demo

| Try this | Use this fictional profile |
|---|---|
| Offer seats, edit eligibility and record boarding | Meera · Faculty |
| Find a ride, request a seat and cancel | Simran · Student |
| Manage stops, verify fares and review reports | Noor · Moderator |

## Run on Linux

With Node.js 24 installed and access to the private repository, run:

```sh
git clone https://github.com/SushantVerma7969/College-Chalo.git
cd College-Chalo
npm start
```

Open **http://127.0.0.1:3030** in a normal window and a private window. No npm install, account, maps key, Docker or paid service is needed. A TypeScript HTTP server serves ordinary HTML, CSS and JavaScript. Node's built-in SQLite driver creates the schema and seed on first start. SQLite keeps this one-machine classroom demo self-contained. For a hosted pilot, design and load-test the deployment and migrate to PostgreSQL if multiple app machines need shared storage.

The seed is for **tomorrow in Asia/Kolkata on first startup**. To repeat the presentation with a fresh seed while preserving previous runs, start with a new filename, e.g. `DB_PATH=data/rehearsal-02.sqlite npm start`. Reuse the same path to resume. After the seeded journey date, Meera can publish a new offer through the UI. Optional settings are in `.env.example`. The app listens exclusively on loopback. Production mode disables the entire demo API, including all demo sessions and moderator switching.

## Two-minute booking walkthrough

For the **public browser demo**, use two ordinary tabs in the same browser profile. A private window has its own copy of the rides and cannot see edits from the ordinary window. For the **local Node.js demo**, use a normal window and a private window so each account has its own sign-in cookie. Follow the same booking steps in either version.

| Time | Account | Click and observe |
|---|---|---|
| 0:00 | Meera (Faculty) | Open **My trips**. Tomorrow's Kharar Bus Stand → CU Gate No. 2 offer departs 08:00 IST, arrives 08:30, has two seats and permits Faculty. |
| 0:20 | Simran (Student) | **Find a ride** opens with the same date and public stops. **Preferences** shows all driver roles. Search. The faculty-only offer is absent. |
| 0:40 | Meera | **My trips → Edit ride conditions → All verified members → Save ride conditions**. |
| 0:55 | Simran | Refresh. The offer has two seats. To show both sides have a choice, select only Student under driver roles and search, then restore All verified members and search. Click **Request one seat**. The booking is Pending. |
| 1:20 | Meera | Refresh **My trips → Accept**. One seat remains. Both accounts can see the fictional boarding vehicle after refresh. |
| 1:45 | Simran | **My trips → Cancel booking** and confirm. Meera refreshes and sees two available seats. Simran can search again. |

Use **Account → Switch demo account** to choose another fictional profile. Noor moderates, Aman offers a staff-driven ride, Kabir has no gender declaration, and Jas starts with pending checks. Jas can submit fictional records from Account; Noor can approve them in Moderation.

## How the app works

- Choose CU Gate No. 2, CU Gate No. 3 or CU VIP Gate on the interactive schematic. Kharar Bus Stand and Khanpur Chowk are sample public stops. Swap the endpoints for the return journey. Matching requires the exact gate, direction, valid stop order and pickup window. The original example uses two simulated 15-minute legs. Additional public stops use their moderator-entered duration and match directly to a selected gate. A booking occupies one seat for the entire offer.
- Student drivers carry students only. Faculty and staff drivers may choose any subset of the three roles. Passengers separately choose which driver roles they accept. Clearing a role filter selects all roles permitted for that driver. Account defaults prefill future trips. Each request stores its route and preferences. A woman can request a woman driver on a mixed ride or require an expressly women-only offer. Members may self-declare Woman or Man, or stay undisclosed. A driver can restrict passengers by declaration, and a passenger can choose a woman or man driver. Unrestricted rides accept undisclosed members.
- Search, request and acceptance use the same eligibility function. Edits invalidate incompatible pending requests and reject changes that break an accepted booking. Confirmed bookings determine capacity inside a SQLite write transaction. A partial unique index allows one active request per person and offer.
- My trips handles declines, withdrawals, cancellations, completed trips, private feedback and trip-linked reports. Drivers can mark a booking completed after scheduled arrival. Blocks cancel active bookings together and prevent future matching in either direction. Feedback, reports and the moderation audit are restricted to the classroom moderator. Pause and suspension stop new matches while leaving view/cancel available.
- Account displays persistent in-app notifications. Email, push, real verification, payments, location collection and emergency dispatch are absent. The 112 link opens the device dialler. Configure a staffed campus contact and hours together for a live pilot.
- Demo membership proves only possession of the selected fictional persona. Anyone using the local chooser can play the moderator. Live authentication and operator permissions require implementation before hosting.

## Gates, fares and trip accounting

- The map is a schematic selector. Gates have stable IDs. Noor can add public stops, record their estimated campus travel time, and close or reopen them under **Moderation**. Closing a stop prevents new matches. Existing passengers keep their trip details and cancellation options. There is no arbitrary-address booking, live GPS or verified street-navigation data. Drivers can publish one ride or select multiple weekdays across four weeks. Each occurrence can be cancelled separately. The entire series is validated before saving. Account → My weekly commute saves days and pickup time for the next default search. Explicit search settings take precedence.
- Demo fares are always ₹0. Sign in as **Noor → Moderation → One-way fare reference** to enter a checked baseline for one stop, gate and direction. The default discount is ₹5, configurable up to ₹10. A missing baseline shows **Reference fare pending**. Reverse and intermediate journeys have separate references.
- Example only: enter ₹30 with a ₹5 discount and the passenger sees an estimate of ₹25. Requests snapshot their estimate. Later baseline updates affect future requests.
- Use **My trips → Mark completed after arrival** for passengers who actually travelled. The first completion creates one numbered driver journey. Additional passengers and retries keep that number. Empty and fully cancelled rides do not count. Three completed ₹25 seats on trip five show ₹75 estimated driver share and ₹0 platform fee. From trip six the fee is undecided; no payout or fee is collected.
- Existing databases migrate automatically. The old generic gate retains its historical label. Drivers should cancel active legacy offers and publish replacements for a named gate. Historical bookings keep their statuses; existing requests do not gain a retroactive fare. For a fresh classroom presentation choose a new DB_PATH.

## Pickup and the five-minute wait

1. **My trips** shows the next journey first. An accepted booking displays the pickup, gate, time, other participant and boarding vehicle. Open trip screens check for booking changes approximately every ten seconds; manual refresh also works.
2. At the pickup, the driver selects **I’ve arrived at pickup** for the relevant booking. Arrival is available from 15 minutes before pickup until two hours after it. The passenger sees the recorded arrival. The suggested five-minute wait starts at the later of actual driver arrival and scheduled pickup.
3. The passenger checks the vehicle, then selects **Confirm I boarded this vehicle**. If they are absent after the wait, the driver may manually select and confirm **Mark no-show**. The timer never cancels a seat or charges anyone. A no-show releases that seat and does not increment the completed-trip count. An already boarded passenger cannot be marked absent.
4. Confirm completion after scheduled arrival. Overlap checks cover driver offers and accepted passenger journeys on the same day, including a member switching roles. Pending requests are checked again at acceptance. Back-to-back trips are allowed.

## Demo versus live operation

| Area | In this release | Needed from the team for a live pilot |
|---|---|---|
| Members | Fictional adult profiles and demo moderation | CU-approved affiliation, eligibility and driver verification |
| Pickup | Three CU gate choices, managed public stops and scheduled times | Confirmed landmark, road side, gate, permitted stopping point and timetable |
| Pricing | Free demo and directional estimates with verification date | Confirmed local one-way fares, pricing approval and insurance review |
| Support | Participant updates, no-show handling and private reporting | A staffed campus contact, hours and escalation owner |

## Before a live pilot

Confirm the public pickup points, campus gate access and one-way reference fares. Obtain CU-authorized affiliation and driver checks, insurance and transport determinations for paid trips, and named moderation coverage. See [PILOT.md](PILOT.md). Production authentication, payments and live navigation are outside this classroom release.

## Checks and source map

```sh
npm run build
npm test
# Optional full browser regression in a Python virtual environment
python -m pip install playwright==1.56.0
python -m playwright install chromium
python tests/browser.py
```

Build checks TypeScript/JavaScript syntax. Node executes TypeScript directly. Automated service and HTTP tests use temporary databases, including two independent processes racing for the same seat. The browser regression uses desktop and 360px mobile contexts and restarts the server during an accepted booking. If using system Chromium set CHROMIUM_PATH to the browser executable. Fixed test ports 31182–31184 must be free. CI runs both suites on GitHub.

| File | Responsibility |
|---|---|
| server.ts | Local HTTP API, static allowlist, signed-in session lookup, origin checks, throttling |
| rides.ts | Transactions, matching, moderation, seed and migration startup |
| migrations/*.sql | Versioned schema, estimate snapshots and completed-trip ledger |
| static/app.js, static/en.js | Mobile UI, page templates and shared English labels. Translate the remaining template copy alongside the shared strings. |
| static/*.svg | Editable symbol, wordmark, monochrome and favicon |
| PILOT.md | Permissions, privacy, operating duties, alternatives, survey and scorecard |

## Build the public browser demo

Run `node preview/build.mjs` with Node.js 24, then serve `dist/` at the root of a static host. The build downloads a checksum-verified sql.js engine and creates a new database from fictional fixtures. To use a cached copy of the engine, set `SQL_JS_PATH`. The browser demo stores ride changes in IndexedDB and the active profile in each tab’s session storage.

### January pilot rehearsal

Passengers confirm boarding after driver arrival. Accepted bookings show the meeting instruction and configured duty contact. The pilot can email booking updates, save the usual commute in either direction and accept private data requests. The moderator desk can revoke approvals, handle onboard cases, configure meeting instructions and review aggregate search demand. See the [operator rehearsal](deploy/STAGING.md#operator-rehearsal) for configuration and the checks requiring real infrastructure.
