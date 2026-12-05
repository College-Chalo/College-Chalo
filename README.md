# College Chalo

College Chalo helps verified adult Chandigarh University students, faculty and staff share car rides for their campus commute. A commuter can save their pickup, campus gate and schedule, then request seats on compatible trips in either direction.

**Try the free browser demo → [College Chalo](https://college-chalo-cu.agilecherry8.chatgpt.site/)**

## Project status

| | Current state |
|---|---|
| **Public demo** | Anyone can try fictional accounts. Each browser profile stores its own bookings. |
| **Private V1 pilot** | Planned for invited adults on Corridor A, serving GBP Crest, Modern Valley, Amarya and other nearby stops confirmed by the operator. A hosted two-phone rehearsal, campus sign-off and confirmed pickup information precede participant onboarding. |
| **Expansion plan** | Kharar and Morinda are targeted for March 2027, subject to route and operating approval. Chandigarh, Panchkula and Ludhiana are later phases. |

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
| **Join** | Confirm you are 18 or older and sign in with a single-use email code. A designated reviewer confirms campus role and adult eligibility. Drivers need separate manual approvals for their actual licence and specific car, based on its papers, registration and photo. |
| **Match** | Choose a confirmed Corridor A pickup and supported campus gate. Trips match within 15 minutes. Students ordinarily ride with students, and faculty and staff form one group. Faculty may opt into carrying students after the campus operator enables that option. |
| **Book recurring trips** | Drivers can publish one car journey or repeat it daily or on selected weekdays for up to four weeks. Riders choose the dates they want from the same provider’s offer. |
| **Meet and board** | Accepted participants see the approved registration number and car photo, meeting instructions and duty contact. Both phones supply location within 150 metres of the configured pickup. The driver gets a six-digit code valid for two minutes and the passenger enters it to board. |
| **Share costs** | When the provider has set a per-seat contribution and entered a UPI ID, the passenger can review the amount and open their own UPI app from the booking. The transfer goes directly to the provider. The platform fee is zero and V1 carries no ads. |
| **Finish or get help** | Drivers can complete a boarded trip after its scheduled end. Profiles show a simple completed-ride count. SOS opens the 112 dialler and sends email alerts to saved trusted contacts. A trip link can be shared with limited details and an automatic expiry. The duty operator handles reports and private data requests. |

The campus operator must clear the direct cost-sharing arrangement with the competent Punjab transport authority and insurers before real use. Vehicles in V1 are cars. Bikes are a later decision pending clarification of the applicable Punjab rules. [Pilot operating guide](PILOT.md)

## Run locally

Use **Node.js 24**. The server uses Node’s built-in SQLite support and runs directly from the checkout.

```sh
git clone https://github.com/ShreyanshGaur24/College-Chalo.git
cd College-Chalo
npm start
```

Open **http://127.0.0.1:3030**. For this server-based demo, use a normal window for Meera and a private window for Priya. They get separate sign-in cookies and share one SQLite database. The database persists across restarts. For a fresh rehearsal, use a new path such as `DB_PATH=data/rehearsal-02.sqlite npm start`.

To build the public browser version, run `node preview/build.mjs` and serve `dist/` at the root of a static host. The build verifies the downloaded sql.js engine checksum. For an offline build, point `SQL_JS_PATH` at a cached copy of that engine.

## Verification

The check commands below cover the server and browser experiences. Browser suites use fictional identities and local mail delivery. The private pilot additionally requires a hosted two-phone rehearsal with the approved staging configuration. [Current CI](https://github.com/ShreyanshGaur24/College-Chalo/actions/workflows/checks.yml)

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

- **Campus team** designates the operator, reviewers, duty contact and coverage. Review the participant terms and privacy notice with the campus and legal teams. Confirm evidence handling, retention and privacy-request ownership. [Draft terms](static/terms.html) · [Draft privacy notice](static/privacy.html)
- **Route team** visits each proposed Corridor A pickup and campus gate. Record authorized stopping points, verified coordinates, realistic travel times and exact meeting instructions before opening any pickup.
- **Technical team** provisions HTTPS and persistent storage, configures an authorized email sender and runs the two-phone rehearsal. Rehearse boarding, SOS, locked-phone notifications and off-host backup recovery. [Private staging guide](deploy/STAGING.md)
