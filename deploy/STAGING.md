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

4. Replace the example origin, email domains, invited addresses and sender in the protected environment file. A Resend sending key and verified sender domain enable delivery via HTTPS. Alternatively, omit the Resend key and configure an existing sendmail relay using `PILOT_SENDMAIL`. Keep keys in host secrets. Leave `PILOT_TEST_MAILBOX` unset. List the two participant inboxes and a designated reviewer's inbox in the invite list. A reviewer can use a separately authorized address or alias delivered to a team-controlled mailbox. Role approval cannot be self-issued. Use only team test identities and fictional evidence for this rehearsal.
5. Replace the hostname in the Caddy block in `deploy/Caddyfile.example` with the exact host from `PILOT_ORIGIN`. Validate the resulting Caddy configuration before reload. Start the application:

   ```sh
   systemctl daemon-reload
   systemctl enable --now college-chalo.service
   caddy validate --config /etc/caddy/Caddyfile
   systemctl reload caddy
   ```

6. Open the HTTPS hostname from both phones. Confirm each invited inbox receives its own code. An uninvited address should be refused. The web sign-in page is reachable by URL. Member actions require sign-in and review. Use an existing private network or access gateway as well if the sign-in page must be network-private.

## Rehearse one shared ride

On phone A request the Faculty role and on phone B request Student. Have the reviewer approve both roles and separately approve A's driver and fictional vehicle records. On A offer two seats tomorrow between a listed pickup and CU Gate No. 2 and include students. On B request one seat. Accept once on A. Refresh both devices and verify both show Accepted, the same ride and vehicle, and one remaining seat. Record pass/fail and delivery time without recording codes or cookies.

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
