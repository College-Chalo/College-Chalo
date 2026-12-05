"""Rehearse private bookings on two phone-sized browser contexts with fictional accounts."""
import base64
import os
import re
import sqlite3
import subprocess
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'http://127.0.0.1:31201'
IST = timezone(timedelta(hours=5, minutes=30))
ADDRESSES = [f'{role}@example.test' for role in ('driver', 'passenger', 'reviewer', 'operator')]
PICKUP = {'latitude': 30.74, 'longitude': 76.62}
REGISTRATION = 'DEMO BLUE 42'
UPI = 'rehearsal@upi'


def api(page, op, **body):
    response = page.request.post(f'{URL}/api/{op}', data=body)
    assert response.ok, (op, response.status, response.text())
    return response.json()


def arrange_pickup_now(path, ride):
    # Move the restored fictional booking into its pickup window without making CI wait overnight.
    now = datetime.now(IST)
    minute = now.hour * 60 + now.minute
    with sqlite3.connect(path) as db:
        db.execute('UPDATE ride SET day=?, minute=? WHERE id=?', (now.date().isoformat(), minute, ride))


def rehearse(directory, pw):
    db = directory / 'pilot.sqlite'
    mail = directory / 'mail'
    env = dict(os.environ, APP_ENV='pilot', NODE_ENV='test', PORT='31201',
               PILOT_TEST_MAILBOX=str(mail), PILOT_EMAIL_DOMAINS='example.test',
               PILOT_REVIEWERS=ADDRESSES[2], PILOT_MODERATORS=ADDRESSES[3], PILOT_INVITE_ONLY='1',
               PILOT_INVITED_EMAILS=','.join(ADDRESSES),
               PILOT_DRIVER_EVIDENCE='Check fictional driver', PILOT_VEHICLE_EVIDENCE='Check fictional car')

    def start(path):
        proc = subprocess.Popen(['node', 'server.ts'], env=dict(env, DB_PATH=str(path)), cwd=ROOT,
                                stdout=subprocess.PIPE, text=True)
        assert 'College - Chalo' in proc.stdout.readline()
        return proc

    def stop(proc):
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)

    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    proc = start(db)
    try:
        pages = [
            browser.new_context(viewport={'width': 360, 'height': 780},
                                geolocation={**PICKUP, 'accuracy': 10},
                                permissions=['geolocation']).new_page()
            for _ in ADDRESSES
        ]
        driver, passenger, reviewer, operator = pages
        for page, address in zip(pages, ADDRESSES):
            page.goto(URL)
            page.get_by_label('CU email').fill(address)
            page.locator('input[name=adultConfirmed]').check()
            page.get_by_role('button', name='Send sign-in code').click()
            expect(page.get_by_label('Code from your email')).to_be_visible()
            code = next(s.split('\n\n')[1] for s in (p.read_text() for p in mail.glob('*.eml'))
                        if s.startswith(f'To: {address}\n'))
            page.get_by_label('Code from your email').fill(code)
            page.get_by_role('button', name='Sign in', exact=True).click()
            expect(page.get_by_text(f'Verified mailbox · {address}')).to_be_visible()
        for page, role in [(driver, 'Faculty'), (passenger, 'Staff'), (operator, 'Staff')]:
            api(page, 'pilot-request-role', role=role)
        for request in api(reviewer, 'pilot-queue'):
            display_name = request['email'].split('@')[0].capitalize() + ' Rehearsal'
            api(reviewer, 'pilot-decide', id=request['id'], decision='Approved',
                adultConfirmed=True, displayName=display_name)

        stops = operator.request.get(URL + '/api/stops').json()
        pickup = next(stop['id'] for stop in stops if stop['name'] == 'GBP Crest')
        api(operator, 'stop-location', id=pickup, **PICKUP, minutes=25)
        api(operator, 'stop-location', id=3, latitude=30.77, longitude=76.58)
        api(operator, 'stop-state', id=pickup, value=True)
        api(operator, 'meeting-point', id=pickup, instruction='By the fictional pickup sign')
        tomorrow = (datetime.now(IST) + timedelta(days=1)).date().isoformat()

        driver.get_by_role('button', name='Refresh status').click()
        driver.get_by_role('button', name='Request driver review').click()
        expect(driver.get_by_text('Latest request · Pending', exact=True)).to_be_visible()
        driver.get_by_label('Car registration number').fill(REGISTRATION)
        jpeg = driver.evaluate("""() => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 24;
            const paint = canvas.getContext('2d');
            paint.fillStyle = '#123456';
            paint.fillRect(0, 0, 24, 24);
            return canvas.toDataURL('image/jpeg').split(',')[1];
        }""")
        driver.get_by_label('Car photo', exact=True).set_input_files({
            'name': 'fixture.jpg', 'mimeType': 'image/jpeg', 'buffer': base64.b64decode(jpeg),
        })
        driver.get_by_role('button', name='Request vehicle review').click()
        expect(driver.locator('#checks form').filter(has_text='Vehicle approval')
               .get_by_text('Latest request · Pending', exact=True)).to_be_visible()
        reviewer.get_by_role('button', name='Refresh status').click()
        for kind, evidence in [
            ('Driver', 'I checked the driving licence and eligibility'),
            ('Vehicle', 'I checked the vehicle papers and matched the registration number and car photo'),
        ]:
            review = reviewer.locator('#drivingQueue form').filter(has_text=f'{kind} · {ADDRESSES[0]}')
            if kind == 'Vehicle':
                review.get_by_role('button', name='View submitted car photo').click()
                expect(review.locator('img')).to_have_js_property('naturalWidth', 24)
            review.get_by_label(evidence).check()
            review.get_by_label('Approval valid through (IST)').fill(tomorrow)
            review.get_by_role('button', name=f'Approve {kind.lower()}').click()
            expect(review).to_have_count(0)
        api(driver, 'upi', address=UPI)

        for page in [driver, passenger]:
            page.goto(URL + '/rides')
            page.get_by_role('button', name='Account', exact=True).click()
            page.get_by_label('Gender declaration').select_option('Woman')
            page.get_by_role('checkbox', name='Share my gender on ride cards').check()
            page.get_by_role('button', name='Save declaration').click()
            expect(page.get_by_text('Saved.', exact=True)).to_be_visible()
        driver.get_by_role('button', name='Offer a ride', exact=True).click()
        driver.get_by_label('Pickup landmark').select_option(str(pickup))
        driver.get_by_label('Destination', exact=True).select_option('3')
        driver.get_by_label('Date', exact=True).fill(tomorrow)
        driver.get_by_label('Pickup time · IST').fill('08:00')
        driver.get_by_label('Seats available').fill('2')
        driver.locator('input[name=costShare]').fill('25')
        driver.get_by_role('button', name='Publish offer').click()
        expect(driver.get_by_text('2 seats available', exact=True)).to_be_visible()
        passenger.get_by_role('button', name='Find a ride', exact=True).click()
        passenger.get_by_label('Pickup landmark').select_option(str(pickup))
        passenger.get_by_label('Destination', exact=True).select_option('3')
        passenger.get_by_label('Date', exact=True).fill(tomorrow)
        passenger.get_by_label('Pickup time · IST').fill('08:16')
        passenger.get_by_role('button', name='Find matching rides').click()
        expect(passenger.get_by_text('No matching rides.', exact=True)).to_be_visible()
        passenger.get_by_label('Pickup time · IST').fill('08:15')
        passenger.get_by_role('button', name='Find matching rides').click()
        expect(passenger.get_by_text('Faculty driver · Female', exact=True)).to_be_visible()
        expect(passenger.get_by_text(REGISTRATION, exact=False)).to_have_count(0)
        expect(passenger.get_by_role('link', name='Open UPI app')).to_have_count(0)
        passenger.get_by_role('button', name='Request one seat').click()
        expect(passenger.get_by_text('Pending', exact=True)).to_be_visible()
        driver.get_by_role('button', name='My trips').click()
        driver.get_by_role('button', name='Accept', exact=True).click()

        def verify():
            for page in [passenger, driver]:
                page.reload()
                expect(page.get_by_text('Accepted', exact=True)).to_be_visible()
                assert len(api(page, 'home')['bookings']) == 1
            expect(passenger.get_by_text(REGISTRATION, exact=False)).to_be_visible()
            expect(passenger.get_by_role('img', name='Approved car for this ride')).to_have_js_property('naturalWidth', 24)
            expect(passenger.get_by_text('By the fictional pickup sign', exact=True)).to_be_visible()
            payment = passenger.get_by_role('link', name='Open UPI app')
            expect(payment).to_be_visible()
            uri = urlparse(payment.get_attribute('href'))
            assert (uri.scheme, uri.netloc) == ('upi', 'pay')
            params = parse_qs(uri.query)
            assert params['pa'] == [UPI] and float(params['am'][0]) == 25 and params['cu'] == ['INR']
            assert api(driver, 'home')['offers'][0]['seats'] == 1
            assert all(c['validUntil'] == tomorrow for c in api(driver, 'pilot-status')['driving']['checks'])

        verify()
        backup = directory / 'snapshot.sqlite'
        restored = directory / 'restored.sqlite'
        def copy(source, destination):
            subprocess.run(['node', 'deploy/snapshot.mjs', source, destination], cwd=ROOT, check=True)
        copy(db, backup)
        stop(proc)
        proc = start(db)
        verify()
        stop(proc)
        copy(backup, restored)
        proc = start(restored)
        verify()

        booked_ride = api(driver, 'home')['bookings'][0]['ride']
        stop(proc)
        arrange_pickup_now(restored, booked_ride)
        proc = start(restored)
        driver.reload()
        driver.get_by_role('button', name='Check in and get boarding code').click()
        boarding = driver.locator('.boarding-code')
        expect(boarding).to_have_text(re.compile(r'^\d{6}$'))
        passenger.reload()
        passenger.get_by_label('Boarding code').fill(boarding.inner_text())
        passenger.get_by_role('button', name='Confirm boarding', exact=True).click()
        expect(passenger.get_by_text('Passenger boarded', exact=True)).to_be_visible()
        assert api(passenger, 'home')['bookings'][0]['boarded']
    finally:
        stop(proc)
        browser.close()


with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
    rehearse(Path(directory), pw)
