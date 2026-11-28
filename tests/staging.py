"""Two phone-sized browser contexts plus an independent reviewer, using fictional mail."""
import os
import subprocess
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'http://127.0.0.1:31201'
addresses = ['driver@example.test', 'passenger@example.test', 'reviewer@example.test']


def api(page, op, **body):
    response = page.request.post(f'{URL}/api/{op}', data=body)
    assert response.ok, (op, response.status)
    return response.json()


def rehearse(directory, pw):
    db = directory / 'pilot.sqlite'
    mail = directory / 'mail'
    env = dict(os.environ, APP_ENV='pilot', NODE_ENV='test', PORT='31201',
               PILOT_TEST_MAILBOX=str(mail), PILOT_EMAIL_DOMAINS='example.test',
               PILOT_REVIEWERS=addresses[2], PILOT_INVITE_ONLY='1',
               PILOT_INVITED_EMAILS=','.join(addresses),
               PILOT_DRIVER_EVIDENCE='Check fictional driver', PILOT_VEHICLE_EVIDENCE='Check fictional car')

    def start(path):
        proc = subprocess.Popen(['node', 'server.ts'], env=dict(env, DB_PATH=str(path)), cwd=ROOT,
                                stdout=subprocess.PIPE, text=True)
        assert 'College - Chalo' in proc.stdout.readline()
        return proc

    def stop(proc):
        proc.terminate()
        proc.wait(timeout=10)

    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    proc = start(db)
    try:
        pages = [browser.new_context(viewport={'width': 360, 'height': 780}).new_page() for _ in addresses]
        driver, passenger, reviewer = pages
        for page, address in zip(pages, addresses):
            page.goto(URL)
            page.get_by_label('CU email').fill(address)
            page.get_by_role('button', name='Send sign-in code').click()
            expect(page.get_by_label('Code from your email')).to_be_visible()
            code = next(s.split('\n\n')[1] for s in (p.read_text() for p in mail.glob('*.eml'))
                        if s.startswith(f'To: {address}\n'))
            page.get_by_label('Code from your email').fill(code)
            page.get_by_role('button', name='Sign in', exact=True).click()
            expect(page.get_by_text(f'Verified mailbox · {address}')).to_be_visible()
        for page in [driver, passenger]:
            api(page, 'pilot-request-role', role='Faculty')
        for request in api(reviewer, 'pilot-queue'):
            api(reviewer, 'pilot-decide', id=request['id'], decision='Approved', adultConfirmed=True)
        tomorrow = (datetime.now(timezone(timedelta(hours=5, minutes=30))) + timedelta(days=1)).date().isoformat()
        api(driver, 'pilot-request-driving', kind='Driver')
        api(driver, 'pilot-request-driving', kind='Vehicle', vehicle='Rehearsal car')
        for request in api(reviewer, 'pilot-driving-queue'):
            api(reviewer, 'pilot-decide-driving', id=request['id'], decision='Approved', confirmed=True, expires=tomorrow)
        for page in [driver, passenger]:
            page.goto(URL + '/rides')
            page.get_by_role('button', name='Account', exact=True).click()
            page.get_by_label('Gender declaration').select_option('Woman')
            page.get_by_role('checkbox', name='Share my gender on ride cards').check()
            page.get_by_role('button', name='Save declaration').click()
            expect(page.get_by_text('Saved.', exact=True)).to_be_visible()
        driver.get_by_role('button', name='Offer a ride', exact=True).click()
        driver.get_by_label('Vehicle type').select_option('Bike')
        expect(driver.get_by_label('Seats available')).to_have_value('1')
        driver.get_by_label('Vehicle type').select_option('Car')
        driver.get_by_label('Seats available').fill('2')
        driver.get_by_role('button', name='Publish offer').click()
        expect(driver.get_by_text('2 seats available', exact=True)).to_be_visible()
        passenger.get_by_role('button', name='Find a ride', exact=True).click()
        expect(passenger.get_by_text('Faculty driver · Female', exact=True)).to_be_visible()
        passenger.get_by_role('button', name='Request one seat').click()
        expect(passenger.get_by_text('Pending', exact=True)).to_be_visible()
        driver.get_by_role('button', name='My trips').click()
        driver.get_by_role('button', name='Accept', exact=True).click()

        def verify():
            for page in [passenger, driver]:
                page.reload()
                expect(page.get_by_text('Accepted', exact=True)).to_be_visible()
                assert len(api(page, 'home')['bookings']) == 1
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
    finally:
        stop(proc)
        browser.close()


with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
    rehearse(Path(directory), pw)
