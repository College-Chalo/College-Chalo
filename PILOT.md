# One-corridor pilot decision

Keep the classroom demo available while the team seeks a named CU operator for a free, opt-in pilot. Proposed morning commute: Kharar Bus Stand → Khanpur Chowk → CU Gate No. 2, 08:00–08:30 IST. Validate the actual stopping places, directions and journey times in daylight with campus transport staff. No payment, tips, commission or fuel collection in this release.

## Decisions to obtain in writing

| Owner to approach | Exact question and evidence to retain |
|---|---|
| CU Registrar / Student Welfare | Who may operate this service, invite adults, use CU's name or marks, and recruit faculty and staff? Which administrator owns complaints and can stop the pilot? Obtain written scope, dates and accountable contact. Use the original project mark. |
| CU transport, security and relevant road/land manager | Where may a private vehicle legally stop at each proposed landmark, in each direction? Check lighting, pedestrian access, accessible alternatives, congestion and a missed-pickup meeting point. Obtain site approval and verified staffed hours. |
| Punjab State Transport Commissioner / competent local RTA | For a closed CU directory introducing verified adults to private drivers already making their own trips, with no fare, platform fee or compensation, does state law treat the operator as an aggregator or require a licence, permit or other conditions? Ask which current Punjab notification applies. Central aggregator guidance addresses state licensing; it does not settle this project's classification. [MoRTH 2025 guidelines](https://morth.nic.in/sites/default/files/circulars_document/MV-Aggregators-Guidelines-2025%20-%20English%20and%20Hindi.pdf) · [Punjab Transport Department](https://punjab.gov.in/government/departments/department-of-transport/) |
| Same transport authority and each insurer, separately | If riders later contribute actual fuel costs, how do repeated trips, contribution caps, platform collection and private registration affect licensing, permits, tax and insurance? Obtain a new written determination and accounting review before designing payments. |
| Driver, insurer and authorized CU verifier | Does this specific policy cover passenger injury and the proposed free campus arrangement? Ask separately about a per-seat fare ₹5–₹10 below local transport and a platform fee after five completed driver journeys. Obtain a written answer for both pricing phases. Which licence class, RC, vehicle fitness/PUC, insurance and seating checks apply, who verifies them lawfully, and how are expiry and revocation refreshed? Retain the decision, reviewer and expiry, minimize document copies. |
| CU IT, Registrar and designated privacy lead | Can SSO verify mailbox access, a current roster attest campus role, and an authorized service attest 18+ separately? Who can grant reviewer and moderator access with MFA and remove it? Who handles correction, withdrawal, deletion and incident notification? Confirm requirements against the launch date. India's final DPDP Rules have phased commencement. [MeitY Gazette, Rule 1](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf) |
| CU inclusion, security and student representatives | What voluntary self-declaration, eligibility wording, accessibility, appeal and anti-harassment procedures are acceptable? Test both women's options privately. Never infer identity. |
| Staffed duty officer and backup | Who acknowledges routine reports during stated hours, covers staff absence, handles urgent cases and authorizes a pause? Test escalation and publish actual hours. For immediate danger the app offers India's emergency number 112. Reports go to the case queue without dispatch. [Ministry of Home Affairs ERSS](https://www.mha.gov.in/emergency-response-support-system-erss) |

## Data and operation

| Data and purpose | Implemented access and lifecycle | Operator work before launch |
|---|---|---|
| Fictional name, role and verification flags; dated driver and vehicle approval | Account sees its checks. Eligible search cards show driver name and role. Expiry is checked for the ride date. Account identity and preference fields stay off public cards. | Integrate authorized sources, revocations and distinct reviewer decisions. The demo approves bundled fictional records. |
| Stops, departure, campus roles and voluntary declaration | Matching requires the same verified campus role. Members can opt in to displaying their gender on ride cards. Eligible members see the driver's shared declaration and shared declarations for occupied seats without passenger names. Sensitive defaults and request snapshots remain server-side or in the passenger's own session. Sessions expire after eight hours. Vehicle boarding ID appears to the parties only while accepted. | Minimize retained trip details, secure device/browser caches, implement HTTPS, secure cookies, real SSO, MFA and scoped staff roles. |
| Bookings, in-app notices, feedback, trip-linked reports, blocks and audit | Participants see their own bookings. Drivers review their requests. Moderator sees case text and audit. Free text is escaped, capped at 500 characters. No request bodies, plate IDs or case text in application logs. Blocks end active bookings together. | Provide confidential intake outside the app, define evidence access and review deadlines, secure the audit against operator tampering, monitor abuse. |
| Local SQLite database | Demo data persists on disk until the operator removes the demo database. No automated purge, backup, restore service or real identity documents. Session hashes are stored server-side. | Agree written retention periods by purpose. Proposed trial targets: remove routine trip and notice details after 30 days; review case evidence at 90 days and retain only authorized holds. Offer authenticated access, correction and deletion; include backup expiry. |

Before real use, assign the privacy lead, restrict filesystem access, encrypt storage and backups, test restoring a consistent SQLite backup into an isolated environment and record recovery time. To retire a classroom dataset, stop the process, identify its exact DB_PATH and remove that database and its SQLite sidecar files under the owner's deletion policy. Do not copy runtime data into Git. For an incident, the duty officer pauses new bookings, checks immediate safety, limits access, preserves only necessary evidence, escalates to campus security and the privacy lead, assesses notification duties and records the reopening decision. No real roster, insurance policy, campus permission or staffed contact has been verified for this demo.

## Where people already get rides

| Alternative | What to measure on this corridor |
|---|---|
| [Quick Ride](https://quickride.in/help.php) matches routes and times | Does the CU-specific roster plus mutual eligibility improve request acceptance for an 08:30 arrival? |
| [sRide](https://sride.co/) promotes verified commute groups and corridor matching | Do passengers understand driver-role and whole-group choices and find enough eligible seats? |
| [BlaBlaCar India](https://www.blablacar.in/) offers shared-cost trips between places | Does a fixed campus window produce repeat weekday rides? |
| [CU transport](https://www.cuchd.in/student-services/transport-facility.php) offers university bus services | Compare actual pickup reliability, schedule fit and missed rides using opt-in feedback. |
| Informal student groups arrange lifts in chat | Count messages and time needed to secure a seat. Ask whether people feel comfortable declining or cancelling. |

These are hypotheses. The project has no measured local demand or evidence of superior safety, savings or emissions.

## Two-week trial after approval

Suggested owners: **Shreyansh** coordinates permissions, driver recruitment and stop inspections. **Sushant** owns access control, matching, backups and release checks. **Shiv** owns onboarding, usability interviews and daily scorekeeping. A named CU employee owns operational decisions, escalation and staffed coverage. Recruit about five approved drivers and 15–20 consenting adult passengers. Run the inbound morning window first; demonstrate the reverse direction in class.

**Opt-in survey.** Ask: Which proposed stop would you use? Which weekdays and arrival window work? Would you drive, ride or either? How many spare seats could you offer? Would campus roles, a woman driver or a group matched on voluntary declarations affect whether you request? What made your last pickup work or fail? Make identity and preference questions optional, avoid home addresses, and collect follow-up consent separately from answers.

| Daily scorecard | Definition / collection |
|---|---|
| Offered seats | Sum original capacities posted for the window; record late withdrawals separately. |
| Eligible searches | Count searches returning at least one eligible offer / total searches. Use aggregate opt-in observation; demo has no search telemetry. |
| Accepted requests | Count distinct bookings ever accepted / distinct requests. Record status transitions during trial; final status alone loses cancellations. |
| Completed seat-trips | One passenger transported once, confirmed after arrival. Reconcile driver completion with opt-in rider feedback. |
| Cancellations | Separate withdrawals before acceptance, cancellations after acceptance and cancelled offers. Record aggregate reasons voluntarily. |
| Reports | Count cases, open cases and time to first human response. Keep details out of shared scorecards. |
| Repeat riders | Count distinct riders completing trips on two or more days / distinct completed riders. |
| Pickup reliability and fit | Count pickups within the agreed time tolerance and arrivals before 08:30; ask about missed classes and fallback transport. |

Review counts daily and publish only aggregates that avoid identifying a small subgroup. Stop for a critical safety incident or missing staffed coverage. At the end, compare eligible demand with seat supply and repeat usage before recruiting another corridor.

## Member sign-in and role review

Run with Node 24 from the repository root. The following starts a loopback-only pilot with fictional addresses and an operator-readable test mailbox. Each delivered message is a separate file under the ignored data directory.

```sh
APP_ENV=pilot DB_PATH=data/pilot.sqlite \
PILOT_EMAIL_DOMAINS=campus.test PILOT_REVIEWERS=review@campus.test \
PILOT_TEST_MAILBOX=data/test-mailbox npm start
```

1. Open **http://127.0.0.1:3030**. Enter `rider@campus.test` and select **Send sign-in code**. Copy the code from the matching local message into the same form. Each code lasts ten minutes and works once. After one minute, sending again replaces the previous code.
2. The member page shows the verified mailbox. Request **Student**. While the request is pending, the ride API denies access.
3. In a private window sign in as `review@campus.test` using its own message. The reviewer sees the pending request. After checking the campus role and adult eligibility against authorized records, tick the confirmation and approve, or reject. Reviewers cannot decide their own requests. Each decision retains the request, reviewing member and UTC timestamp in SQLite.
4. In the rider's window select **Refresh status**, then **Open rides**. A rejected member sees the decision and can submit a new request. Role approval grants passenger eligibility. A driver still needs independent dated driver and vehicle approvals in their member record. The pilot starts without seeded rides. Follow the driving checks below to publish the first offer.

For hosted delivery, configure an HTTPS reverse proxy to the loopback server, set `APP_ENV=pilot`, `NODE_ENV=production`, `PILOT_ORIGIN=https://your-pilot-host`, and use `PILOT_SENDMAIL=/usr/sbin/sendmail` with an operator-configured mail relay **in place of** the test mailbox. Set `PILOT_EMAIL_DOMAINS` to a comma-separated list of exact CU-approved domains and `PILOT_REVIEWERS` to individually designated addresses in those domains. Restart after configuration changes. No CU domain, reviewer or mail relay is preconfigured. Mailbox ownership alone confers no campus role.

Use a dedicated pilot hostname and database. The server refuses to open a classroom database in pilot mode or a pilot database in classroom mode. It stores code and session digests. Hosted sessions use secure, HTTP-only cookies. Keep development mailbox files local and remove them after the walkthrough. The public static demo continues to use fictional profiles and browser storage.

## Driver and vehicle checks

Use the same private pilot and reviewer configuration as above. Before starting the server, set both evidence instructions for the walkthrough:

```sh
export PILOT_DRIVER_EVIDENCE="Compare the fictional driver record and its expiry."
export PILOT_VEHICLE_EVIDENCE="Match the fictional boarding identifier and check the vehicle record expiry."
```

1. As a role-approved member, open **Your verification → Driving approvals**. Request driver review. Enter a recognizable fictional vehicle identifier such as **DEMO blue 42** and request vehicle review. The member can continue booking rides as a passenger.
2. Sign in as the designated reviewer in a separate session and refresh. Under **Driver and vehicle reviews**, check each request against the instructions shown. For an approval, confirm the evidence and enter the last valid calendar day in India. For a rejection, choose **Reject**. The server records the decision, reviewer, UTC timestamp, instructions used and any expiry against that specific request. The member can refresh to see both results.
3. Once both checks are current, open rides and offer one journey or a weekly series. Choose Car or Bike and enter the number of passenger seats. Every occurrence must fit both validity periods, including the expiry day. A series with an invalid occurrence is rejected in full.
4. Submit another request to renew. An existing approval remains valid through its recorded date during a renewal or after a rejected renewal. Changing the vehicle clears its approval immediately and replaces any pending request for the old identifier. Close today's and future open offers and resolve any outstanding bookings before switching, so passengers keep the vehicle they agreed to.

The pilot stores instructions and reviewer attestations. Evidence is checked outside the app. An unset instruction disables new requests of that kind. Each new request takes a snapshot of the current instructions.

**Decisions for the CU operator.** Confirm the evidence and acceptable sources for each check, who may review it, how to identify a vehicle to passengers, how to choose expiry dates and handle renewals, and how to retain and delete review records. Define the process for urgent suspension, revocation and notifying affected passengers before admitting real drivers.

For the invite-only HTTPS staging deployment, email delivery and backup/restore rehearsal, see [Private staging](deploy/STAGING.md).
