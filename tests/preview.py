"""Exercise the public demo using two tabs and an independent visitor."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1] / 'dist'
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    context = browser.new_context()
    driver, passenger = context.new_page(), context.new_page()
    outsider = browser.new_page(viewport={'width': 360, 'height': 780})
    for page, name in [(driver, 'Meera Faculty'), (passenger, 'Priya Faculty'), (outsider, 'Priya Faculty')]:
        page.goto(url)
        page.get_by_role('button', name=name).click()
        expect(page.get_by_role('heading', name='Available rides')).to_be_visible()
    driver.get_by_role('button', name='My trips').click()
    expect(passenger.get_by_role('list', name='Passenger seats').locator('.seat-available')).to_have_count(2)
    passenger.get_by_role('button', name='Request one seat').click()
    expect(passenger.get_by_text('Pending', exact=True)).to_be_visible()
    passenger.reload()
    passenger.get_by_role('button', name='My trips').click()
    expect(passenger.get_by_text('Pending', exact=True)).to_be_visible()
    driver.reload()
    driver.get_by_role('button', name='Accept', exact=True).click()
    expect(driver.get_by_text('Female · Booked', exact=True)).to_be_visible()
    outsider.reload()
    expect(outsider.get_by_role('list', name='Passenger seats').locator('.seat-available')).to_have_count(2)
    browser.close()
server.shutdown()
