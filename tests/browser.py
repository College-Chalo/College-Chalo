"""Two independent signed-in browser contexts against a disposable real database."""
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = 'http://127.0.0.1:31184'

def run():
    with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
        env = dict(os.environ, PORT='31184', APP_ENV='demo', NODE_ENV='test',
                   DB_PATH=str(Path(directory) / 'demo.sqlite'))
        subprocess.run(['node', '--input-type=module', '-e', '''
            import {database} from './rides.ts';
            const db=database(process.env.DB_PATH);
            const add=db.prepare(`INSERT INTO member(name,role,mail,affiliation,adult,declaration,woman,share_declaration)
              VALUES(?,'Faculty',1,1,1,?,?,1)`);
            add.run('Asha','Woman',1);
            add.run('Vinay','Man',0);
            db.close();
        '''], cwd=ROOT, env=env, check=True)
        def start():
            proc = subprocess.Popen(['node', 'server.ts'], cwd=ROOT, env=env,
                                    stdout=subprocess.PIPE, text=True)
            assert 'College - Chalo' in proc.stdout.readline()
            return proc
        def stop(proc):
            proc.terminate()
            proc.wait(timeout=10)
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),
                                     args=['--no-sandbox'])
        proc = start()
        try:
            driver = browser.new_context(viewport={'width': 1280, 'height': 850}).new_page()
            rider = browser.new_context(viewport={'width': 360, 'height': 780}).new_page()
            student = browser.new_page()
            observer = browser.new_page()
            another_rider = browser.new_page()
            def click(page, name):
                page.get_by_role('button', name=name, exact=True).click()
            for page, name in [(driver, 'Meera Faculty'), (rider, 'Priya Faculty'),
                               (student, 'Simran Student')]:
                page.goto(URL)
                expect(page.get_by_role('heading', name='Where to?')).to_be_visible()
                if page is driver:
                    page.get_by_role('button', name='CU VIP Gate').click()
                    expect(page.get_by_role('combobox', name='Destination')).to_have_value('5')
                    page.get_by_role('button', name='CU Gate No. 2').click()
                swap = page.get_by_role('button', name='Swap pickup and destination')
                swap.click()
                expect(page.get_by_label('Pickup landmark')).to_have_value('3')
                swap.click()
                click(page, 'Find a ride')
                expect(page.get_by_role('status')).to_have_text('Choose a demo profile to see eligible rides.')
                click(page, name)
                expect(page.get_by_role('heading', name='Available rides')).to_be_visible()
            expect(student.get_by_text('No matching rides.', exact=False)).to_be_visible()
            click(driver, 'My trips')
            rider.get_by_role('checkbox', name='Women-only rides').check()
            click(rider, 'Find matching rides')
            expect(rider.get_by_role('checkbox', name='Women-only rides')).to_be_checked()
            expect(rider.get_by_text('2 seats available')).to_be_visible()
            expect(rider.get_by_text('Faculty driver · Female', exact=True)).to_be_visible()
            expect(rider.get_by_text('IST · Car', exact=False)).to_be_visible()
            expect(rider.get_by_role('list', name='Passenger seats').locator('.seat-available')).to_have_count(2)
            assert rider.evaluate('document.documentElement.scrollWidth <= innerWidth')
            screenshot_path = os.environ.get('MOBILE_PREVIEW')
            if screenshot_path:
                rider.screenshot(path=screenshot_path, animations='disabled')
            click(rider, 'Request one seat')
            expect(rider.get_by_text('Pending', exact=True)).to_be_visible()
            driver.reload()
            click(driver, 'Accept')
            expect(driver.get_by_text('1 seat available', exact=True)).to_be_visible()
            observer.goto(URL)
            click(observer, 'Asha Faculty')
            expect(observer.get_by_role('list', name='Passenger seats').locator('.seat-female')).to_contain_text('Female · Booked')
            expect(observer.get_by_role('button', name='Request one seat')).to_be_visible()
            stop(proc)
            proc = start()
            for page in (driver, rider):
                page.reload()
                expect(page.get_by_text('Accepted', exact=True)).to_be_visible()
                expect(page.get_by_text('Boarding vehicle', exact=False)).to_be_visible()
            rider.once('dialog', lambda d: d.accept())
            click(rider, 'Cancel booking')
            expect(rider.get_by_text('Cancelled', exact=True)).to_be_visible()
            driver.reload()
            expect(driver.get_by_text('2 seats available')).to_be_visible()
            click(rider, 'Find a ride')
            expect(rider.get_by_text('2 seats available')).to_be_visible()
            another_rider.goto(URL)
            click(another_rider, 'Vinay Faculty')
            click(another_rider, 'Request one seat')
            driver.reload()
            click(driver, 'Accept')
            observer.reload()
            expect(observer.get_by_role('list', name='Passenger seats').locator('.seat-male')).to_contain_text('Male · Booked')
            observer.get_by_role('checkbox', name='Women-only rides').check()
            click(observer, 'Find matching rides')
            expect(observer.get_by_text('No matching rides.', exact=True)).to_be_visible()
            click(rider, 'Account')
            rider.get_by_role('button', name='Swap pickup and destination').click()
            rider.get_by_label('Pickup landmark').select_option('5')
            rider.get_by_label('Destination', exact=True).select_option('1')
            rider.get_by_label('Mon', exact=True).check()
            rider.get_by_label('Fri', exact=True).check()
            rider.get_by_label('Usual pickup time').fill('09:10')
            click(rider, 'Save weekly commute')
            expect(rider.get_by_label('Fri', exact=True)).to_be_checked()
            click(rider, 'Find a ride')
            expect(rider.get_by_label('Pickup time · IST')).to_have_value('09:10')
            expect(rider.get_by_label('Pickup landmark')).to_have_value('5')
            expect(rider.get_by_label('Destination', exact=True)).to_have_value('1')
            print('PASS same-community booking, women-only filter, seat display, mobile, restart and cancellation')
        finally:
            browser.close()
            stop(proc)
if __name__ == '__main__':
    run()
