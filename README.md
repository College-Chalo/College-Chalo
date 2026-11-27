# College - Chalo

A free campus carpool demo for the Chandigarh University community in Gharuan. Two independent sessions share one transactional database. All identities, verification records and boarding details are fictional. Stops and journey times are proposed.

## Run on Linux

Install Node.js 24. From the project directory run:

```sh
npm start
```

Open **http://127.0.0.1:3030** in a normal window and a private window. No npm install, account, maps key, Docker or paid service is needed. A TypeScript HTTP server serves ordinary HTML, CSS and JavaScript. Node's built-in SQLite driver creates the schema and seed on first start. SQLite keeps this one-machine classroom demo self-contained. For a hosted pilot, design and load-test the deployment and migrate to PostgreSQL if multiple app machines need shared storage.

The seed is for **tomorrow in Asia/Kolkata on first startup**. To repeat the presentation with a fresh seed while preserving previous runs, start with a new filename, e.g. `DB_PATH=data/rehearsal-02.sqlite npm start`. Reuse the same path to resume. After the seeded journey date, Meera can publish a new offer through the UI. Optional settings are in `.env.example`. The app listens exclusively on loopback. Production mode disables the entire demo API, including all demo sessions and moderator switching.

## Two-minute classroom script

| Time | Account | Click and observe |
|---|---|---|
| 0:00 | Normal window · Meera (Faculty) | Open **My trips**. Tomorrow's Kharar Bus Stand → Gharuan Campus Gate offer departs 08:00 IST, arrives 08:30, has two seats and permits Faculty. |
| 0:20 | Private window · Simran (Student) | **Find a ride** opens with the same date and public stops. **Preferences** shows all driver roles. Search. The faculty-only offer is absent. |
| 0:40 | Meera | **My trips → Edit ride conditions → All verified members → Save ride conditions**. |
| 0:55 | Simran | Refresh. The offer has two seats. To show both sides have a choice, select only Student under driver roles and search, then restore All verified members and search. Click **Request one seat**. The booking is Pending. |
| 1:20 | Meera | Refresh **My trips → Accept**. One seat remains. Both accounts can see the fictional boarding vehicle after refresh. |
| 1:45 | Simran | **My trips → Cancel booking** and confirm. Meera refreshes and sees two available seats. Simran can search again. |

Account → Switch demo account changes only that browser session. Ordinary tabs in the same profile share a cookie. Use a private window or two browser profiles. Noor moderates, Aman offers a staff-driven ride, Kabir has no gender declaration, and Jas starts with pending checks. Jas can submit fictional records from Account; Noor can approve them in Moderation.

## How the app works

- A proposed three-stop Punjab corridor supports both directions, inclusive subroutes, pickup windows and campus-local dates. Each leg takes a simulated 15 minutes. A booking occupies one seat for the entire offer.
- Drivers and passengers choose any subset of campus roles independently. Clearing all roles admits all three. Account defaults prefill future trips. Each request stores its route and preferences. A woman can request a woman driver on a mixed ride or require an expressly women-only offer. Gender is voluntary and editable in Account.
- Search, request and acceptance use the same eligibility function. Edits invalidate incompatible pending requests and reject changes that break an accepted booking. Confirmed bookings determine capacity inside a SQLite write transaction. A partial unique index allows one active request per person and offer.
- My trips handles declines, withdrawals, cancellations, completed trips, private feedback and trip-linked reports. Drivers can mark a booking completed after scheduled arrival. Blocks cancel active bookings together and prevent future matching in either direction. Feedback, reports and the moderation audit are restricted to the classroom moderator. Pause and suspension stop new matches while leaving view/cancel available.
- Account displays persistent in-app notifications. Email, push, real verification, payments, location collection and emergency dispatch are absent. The 112 link opens the device dialler. Configure a staffed campus contact and hours together for a live pilot.
- Demo membership proves only possession of the selected fictional persona. Anyone using the local chooser can play the moderator. Live authentication and operator permissions require implementation before hosting.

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
| migrations/001.sql | Initial tables, constraints and active-booking index |
| static/app.js, static/en.js | Mobile UI, page templates and shared English labels. Translate the remaining template copy alongside the shared strings. |
| static/*.svg | Editable symbol, wordmark, monochrome and favicon |
| PILOT.md | Permissions, privacy, operating duties, alternatives, survey and scorecard |

## Push the supplied commit to GitHub

The release archive includes a Git bundle so the original commit can be pushed unchanged. For an authenticated GitHub CLI on your own computer, from the unpacked directory containing the bundle:

```sh
git clone College-Chalo.bundle College-Chalo-git
cd College-Chalo-git
git remote rename origin delivery
gh repo create SushantVerma7969/College-Chalo --private --source=. --remote=origin --push
```

If you already created a private empty repository, use the following in the cloned project after renaming the bundle remote. First confirm it is the intended private project.

```sh
git remote add origin https://github.com/SushantVerma7969/College-Chalo.git
git push -u origin main
```

For an existing initialized project, inspect its history and use a feature branch/PR. Never force-push over existing work.
