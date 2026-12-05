# Corridor A pilot operating guide

V1 is an invite-only carpool pilot for verified Chandigarh University adults on Corridor A. Begin with GBP Crest, Modern Valley, Amarya and individually confirmed nearby stops. The campus operator confirms each pickup's coordinates, directions and travel time to campus, plus the supported gate locations, before opening the stops. Rehearse the intended commute window with campus transport staff. Kharar and Morinda are targeted for March 2027. Chandigarh, Panchkula and Ludhiana follow in later phases, each subject to route readiness and approval.

## Decisions to obtain in writing

| Owner to approach | Exact question and evidence to retain |
|---|---|
| CU Registrar / Student Welfare | Who may operate this service, invite adults, use CU's name or marks, and recruit faculty and staff? Which administrator owns complaints and can stop the pilot? Obtain written scope, dates and accountable contact. Use the original project mark. |
| CU transport, security and relevant road/land manager | Where may a private vehicle legally stop at each proposed landmark, in each direction? Check lighting, pedestrian access, accessible alternatives, congestion and a missed-pickup meeting point. Obtain site approval and verified staffed hours. |
| Punjab State Transport Commissioner / competent local RTA | Ask for a written determination on the proposed closed-campus arrangement with private cars, recurring trips, an optional per-seat cost contribution paid directly to the provider over UPI, and zero platform commission or advertising. Confirm applicable rules, permits, conditions and contribution limits. Treat any future bike offering as a separate decision. [MoRTH 2025 guidelines](https://morth.nic.in/sites/default/files/circulars_document/MV-Aggregators-Guidelines-2025%20-%20English%20and%20Hindi.pdf) · [Punjab Transport Department](https://punjab.gov.in/government/departments/department-of-transport/) |
| Driver, insurer and authorized CU verifier | Obtain written confirmation of coverage for passengers in the approved cost-sharing arrangement. Agree on the licence class, registration, insurance, fitness or PUC and seating evidence that reviewers must check, who can check it and how expiry and revocation are tracked. Establish a process for verifying that the UPI address belongs to the provider. |
| CU IT, Registrar and designated privacy lead | Confirm the approved roster, age evidence, privileged account access, notice, retention, request handling and incident process. India's DPDP Act addresses verifiable parental consent in section 9. The commencement notification schedules that section for 18 months after Gazette publication, and the final Rules set out the consent mechanism. V1 admits adults only. Confirm the applicable dates and any exceptions with counsel before considering a later change. [DPDP Act, section 9](https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf#page=11) · [Commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf#page=2) · [Final DPDP Rules](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025) |
| CU inclusion, security and student representatives | Decide whether to authorize faculty drivers to carry student passengers on an opt-in basis. Agree on voluntary gender declarations, accessibility, appeals and anti-harassment procedures. Use members' voluntary declarations. |
| Staffed duty officer and backup | Who acknowledges routine reports during stated hours, covers staff absence, handles urgent cases and authorizes a pause? Test escalation and publish actual hours. For immediate danger the app offers India's emergency number 112. Reports go to the case queue without dispatch. [Ministry of Home Affairs ERSS](https://www.mha.gov.in/emergency-response-support-system-erss) |

## Data and operation

| Data and purpose | Implemented access and lifecycle | Operator work before launch |
|---|---|---|
| Account and review records | Members see their own results. Approved reviewers see relevant requests, the car photo and registration for a vehicle review, and record dated decisions. Actual licence and vehicle papers are inspected outside College Chalo. | Adopt manual review from the first member and for at least the first 100 users. Continue the same standard until the campus operator authorizes a replacement. |
| Offers, preferences and bookings | Eligible members see the driver's display name and role and any declarations that members opted to share. An accepted booking also shows the approved registration, car photo, meeting instructions and configured per-seat UPI contribution. | Confirm the route, authorized stopping points, the payment arrangement and ownership of the provider's UPI destination. Remove or suspend outdated approvals promptly. |
| Boarding and SOS | Each participant supplies location for the check at pickup, and the server records arrival and boarding state. Trusted contacts receive email when the member sends an alert. An alert sent from an accepted booking includes an expiring link with limited trip details. | Test both phones at the real pickup, location accuracy, contact consent, alert receipt and operator response. |
| Reports, blocks, privacy requests and audit | Participants see their own bookings. The moderator handles trip-linked reports, blocks, access, correction and deletion requests. SQLite stores application records and its backup includes session state. | Provide confidential intake, publish access and retention decisions, encrypt storage and backups, and rehearse off-host recovery. |

Before real use, designate the accountable operator and privacy contact, publish approved retention and backup expiry periods, and finish campus and legal review of the draft participant terms and privacy notice. Restrict filesystem and privileged account access. For an incident, the duty officer pauses new bookings, checks immediate safety, limits access, preserves necessary evidence, escalates to campus security and the privacy lead, assesses notification duties and records the reopening decision. Keep runtime data out of Git. [Draft terms](static/terms.html) · [Draft privacy notice](static/privacy.html)

## Where people already get rides

| Alternative | What to measure on this corridor |
|---|---|
| [Quick Ride](https://quickride.in/help.php) matches routes and times | Does the CU-specific roster plus mutual eligibility improve request acceptance for the morning commute? |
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
| Eligible searches | Count submitted searches returning at least one eligible offer / total submitted searches. Use the pilot's aggregate and voluntary feedback. |
| Accepted requests | Count distinct bookings ever accepted / distinct requests. Record status transitions during trial; final status alone loses cancellations. |
| Completed seat-trips | One passenger transported once, confirmed after arrival. Reconcile driver completion with opt-in rider feedback. |
| Cancellations | Separate withdrawals before acceptance, cancellations after acceptance and cancelled offers. Record aggregate reasons voluntarily. |
| Reports | Count cases, open cases and time to first human response. Keep details out of shared scorecards. |
| Repeat riders | Count distinct riders completing trips on two or more days / distinct completed riders. |
| Pickup reliability and fit | Count pickups within the agreed time tolerance and arrivals within the agreed campus arrival window. Ask about missed classes and fallback transport. |

Review counts daily and publish only aggregates that avoid identifying a small subgroup. Stop for a critical safety incident or missing staffed coverage. At the end, compare eligible demand with seat supply and repeat usage before recruiting another corridor.

## Member sign-in and role review

Run with Node 24 from the repository root. The following starts a loopback-only pilot with fictional addresses and an operator-readable test mailbox. Each delivered message is a separate file under the ignored data directory.

```sh
APP_ENV=pilot DB_PATH=data/pilot.sqlite \
PILOT_EMAIL_DOMAINS=campus.test PILOT_REVIEWERS=review@campus.test \
PILOT_TEST_MAILBOX=data/test-mailbox npm start
```

1. Open **http://127.0.0.1:3030**. Confirm you are 18 or older, enter `rider@campus.test` and select **Send sign-in code**. Copy the code from the matching local message into the same form. Each code lasts ten minutes and works once. After one minute, sending again replaces the previous code.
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

1. As a role-approved member, open **Your verification → Driving approvals** and request driver review. For the separate vehicle review, enter a fictional registration number and upload a recognizable car photo approved for the rehearsal. Passengers can continue booking during review.
2. In a separate reviewer session, check the licence and vehicle paperwork outside the app. Compare the pending registration and photo with the car and evidence. For an approval, attest to the evidence and enter the last valid calendar day in India. The server records the decision, reviewer, UTC timestamp, instructions and expiry. Rehearse with fictional records only.
3. Once both checks are current, offer one car journey or a series on daily or selected weekly dates over up to four weeks. Enter the number of passenger seats. The driver and vehicle approvals must cover every scheduled occurrence. Riders can select several eligible dates from that provider's offer.
4. Submit another request to renew. An existing approval remains valid through its recorded date during a renewal or after a rejected renewal. Changing the vehicle clears its approval immediately and replaces any pending request for the old identifier. Close today's and future open offers and resolve any outstanding bookings before switching, so passengers keep the vehicle they agreed to.

The pilot stores the instructions and reviewer attestations. An unset instruction disables new requests of that kind. Each request records the instructions in effect when submitted. The car photo and registration become visible to fellow participants once a booking is accepted.

## Matching, settlement and boarding

Open only verified Corridor A stops. Enter pickup coordinates, estimated minutes to campus and meeting instructions. Enter the approved gate coordinates and directions. Match within 15 minutes for outbound or return rides. Students share with students. Faculty and staff can share with one another. Enable `PILOT_FACULTY_STUDENTS=1` only with campus approval for the faculty-to-student option. Each faculty provider then chooses whether to opt in.

The app checks the format of the provider-entered UPI ID. The operator verifies ownership in person or through another approved channel before real use. A provider can set a per-seat cost share in rupees. Riders can use the UPI app handoff from the booking and check the recipient and amount. The rider's UPI app handles authorization, transfer and receipt. The platform charges zero commission and carries no ads.

Both participants use their phone's current location at the pickup. The app checks whether the reported position falls within 150 metres of the configured stop and the reported accuracy is 100 metres or better. The check accepts the location reported by the phone, which can be approximate. The driver gets a six-digit, single-use code valid for two minutes. The passenger checks in at the same stop and enters the code. The duty operator needs an agreed process for missed pickups, inaccurate location and a safe cancellation. After the ride, mark the boarded booking completed once the scheduled end time has passed.

For immediate danger, use SOS to open the dialler for 112 and email up to three saved trusted contacts. The call and email are independent. Members can also open the 112 dialler directly. The app reports email send outcomes. Receipt depends on the mail service and recipient's inbox. Each member can attempt one email alert per minute and eight in a rolling 24-hour period, including failed sends. If the member shares a trip link, anyone with the link can view the pickup, destination, scheduled time and trip status until the earliest of 24 hours after creation, two hours after the scheduled trip end or the booking changing from accepted. [Emergency Response Support System](https://www.mha.gov.in/emergency-response-support-system-erss)

For the invite-only HTTPS staging deployment, email delivery and backup/restore rehearsal, see [Private staging](deploy/STAGING.md).
