# Private staging rehearsal

This setup runs one Node.js 24 process on a Linux VM with systemd, persistent storage and Caddy. Use a dedicated hostname for staging. The public browser demo has a separate origin and release process.

## Configure the host

1. Point the staging hostname to the VM. Allow inbound HTTPS and the HTTP traffic needed for Caddy certificate issuance. Install Caddy, systemd and Node.js 24. Check `/usr/bin/node --version` against the path in the service file.
2. Check out the reviewed commit at `/opt/college-chalo`, readable by the service account. Use a persistent disk for `/var/lib/college-chalo`. The service creates this private directory and places SQLite there. Keep one application instance behind the proxy.
3. Install the following files as a host administrator. For an existing Caddy installation, add just the new site's block to its configuration.

   ```sh
   cd /opt/college-chalo
   install -d -m 0700 /etc/college-chalo
   install -m 0600 deploy/pilot.env.example /etc/college-chalo/pilot.env
   install -m 0644 deploy/college-chalo.service /etc/systemd/system/college-chalo.service
   ```

4. Replace the example origin, email domains, invited addresses and sender in the protected environment file. A Resend sending key and verified sender domain enable delivery via HTTPS. An existing sendmail relay is also supported with `PILOT_SENDMAIL`. Keep keys in host secrets and leave `PILOT_TEST_MAILBOX` unset on the hosted instance. Include two participant inboxes, a separate authorized reviewer and a duty moderator in the invite list. Use team test identities and fictional evidence. Include at least one adult faculty participant and one staff participant. Keep `PILOT_FACULTY_STUDENTS` off unless the campus operator has authorized the faculty-to-student option.
5. Replace the hostname in the Caddy block in `deploy/Caddyfile.example` with the exact host from `PILOT_ORIGIN`. Validate the resulting Caddy configuration before reload. Start the application:

   ```sh
   systemctl daemon-reload
   systemctl enable --now college-chalo.service
   caddy validate --config /etc/caddy/Caddyfile
   systemctl reload caddy
   ```

6. Open the HTTPS hostname from both phones. Confirm the age attestation precedes sign-in code delivery and each invited inbox receives its own code. Check that uninvited addresses are refused. The sign-in page and draft legal pages are reachable by URL. Member actions require sign-in and review. Use an existing private network or access gateway if the rehearsal pages need network access controls.

## Rehearse one shared ride

1. In **Moderator desk**, verify the coordinates of the chosen Corridor A pickup and gate. For the pickup, enter estimated minutes to campus. Enter meeting instructions and reopen only the confirmed pickup. Repeat for each stop before expanding the rehearsal. Use phone location at the approved stopping point during the physical test.
2. On phone A request Faculty. On B request Staff. Have the reviewer approve both roles and independently check the fictional driver evidence, car papers, registration and rehearsal photo for A. The campus operator checks the provider UPI address through the approved verification process if rehearsing direct contributions.
3. From A, offer two seats in the approved car between the confirmed pickup and gate. Publish a recurring offer and choose multiple dates from that same provider on B. Check that the selected commute times match within 15 minutes. Accept one date on A and refresh both devices. Check that they show the same ride, approved registration and car photo and one remaining seat. When a per-seat contribution is configured, check that the passenger's UPI app opens with the expected recipient and amount using approved test details. Stop before authorizing a transfer during rehearsal.
4. At the approved pickup, enable location on each phone. On A request a six-digit pickup code. On B submit the code with location before its two-minute expiry. Both reported positions must be within 150 metres of the pickup and have reported accuracy of 100 metres or better. Check that boarding is refused for expired codes and locations outside that range. Record outcomes and delivery times while omitting codes, precise member locations and cookies.

Restart `college-chalo` on the VM. Refresh both phones and confirm the booking, approvals and seat count again.

## Back up and restore

Run the following on the host as an operator with read access to the live DB and write access to a private backup directory. Choose a new filename each time. The script snapshots SQLite while it is running, verifies integrity and refuses to overwrite an existing destination.

```sh
umask 077
node deploy/snapshot.mjs /var/lib/college-chalo/pilot.sqlite /secure-backups/rehearsal-01.sqlite
node deploy/snapshot.mjs /secure-backups/rehearsal-01.sqlite /isolated-restore/pilot.sqlite
```

Create the two private destination directories beforehand. Keep an access-controlled off-host copy of the backup. To rehearse recovery, start a separate loopback instance against the restored file, with its own port, local test mailbox and fictional addresses. Use the local settings from PILOT.md in a clean environment. Verify the booking, seats and approvals. Backups include session and sign-in state; restrict access to the restored instance and retain it only for the rehearsal.

## Automated coverage

`npm test` exercises invite filtering, provider request construction, failure recovery and consistent backups. With Python Playwright and Chromium installed, run `python tests/staging.py`. It uses two mobile browser contexts plus a reviewer, the local file mailbox, a process restart and a separate restored instance. Real HTTPS, inbox receipt, physical devices and the host disk require the hosted rehearsal above.

## Operator rehearsal

Configure PILOT_MODERATORS with the individual duty addresses and include them in the staging invite list. A different reviewer must approve the operator's campus role. Restart after changing the list. Set CAMPUS_SUPPORT and SUPPORT_HOURS to the staffed contact and actual coverage. Test the pilot's /healthz endpoint through its HTTPS hostname from an external monitor. Alert the duty operator when the endpoint fails or delivery retries accumulate. The pending mail backlog can be inspected without exposing addresses or messages:

```sql
SELECT count(*) AS pending, max(attempts) AS largest_attempt_count
FROM pilot_alert WHERE delivered IS NULL;
```

Test one known Corridor A pickup and gate in each direction. Confirm travel times reflect actual stop order and that only confirmed pickup points are open. Inspect forward and return matching around the 15-minute boundary. Verify student-only matching and the joint faculty/staff group. If authorized to set `PILOT_FACULTY_STUDENTS=1`, test that a student sees a faculty driver's offer only after that driver opts in.

Use two invited accounts and an approved duty moderator to rehearse:
- Request, accept and cancel with both phones locked. Confirm receipt in each actual inbox. Resend retries reuse the event ID. A sendmail relay may duplicate a message after interruption.
- Suspend the driver or revoke the vehicle after acceptance. Future unboarded bookings cancel. An already-boarded booking opens an operator case. Contact the participants before confirming a safe conclusion in the desk.
- Check in at the pickup with both phones, exchange the single-use code and verify boarding. Completion requires boarding and the scheduled end time. A five-minute wait only enables a manual no-show.
- Add an authorized team inbox as a trusted contact. Rehearse SOS delivery with and without a trip link. Confirm the app reports email send outcomes, inspect receipt and verify that the trip link expires after ending the booking. Check that the combined action and direct fallback open the 112 dialler. Stop at the dialler during rehearsal.
- Submit an access, correction or deletion request under Account. The moderator handles it privately and marks it resolved after fulfilling it. Set operator-approved retention periods, backup expiry, a confidential contact outside the app and a process for suspended members before inviting real people. Case closure alone does not delete data.
- Check the seven-day aggregate of explicitly submitted eligible searches. Compare it with booking outcomes and participant feedback. Review actual uptime, locked-phone delivery and off-host restore evidence before opening another route.

A daily systemd timer and oneshot service are in `deploy/college-chalo-backup.*`. Mount a private encrypted backup destination at /var/backups/college-chalo before enabling the timer. Install both units into /etc/systemd/system, reload systemd and enable the timer. Check the first backup exists, copy off host using the operator's storage policy and perform a restore drill. Run `node deploy/maintenance.mjs check /var/lib/college-chalo/pilot.sqlite` from monitoring with authorized read access. A non-zero exit signals a failed check. Set the external alert recipient and retention policy on the deployment host.

Before admitting real members, publish the approved operator contact, terms and privacy notice. Obtain the campus operator's sign-off on eligibility, route, recipient verification, incident coverage and the direct cost-sharing arrangement. [Campus pilot operating guide](../PILOT.md)
