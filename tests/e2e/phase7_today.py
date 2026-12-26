"""Today card can be closed, reopened from a slim bar, and stays closed for the day.

Usage: python3 tests/e2e/phase7_today.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8378
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)
URL = f'http://localhost:{PORT}/'
vis = "(s)=>{const e=document.querySelector(s);if(!e)return false;const r=e.getBoundingClientRect();return !e.hidden&&r.width>0&&r.height>0}"
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob in (('desktop', {'width': 1440, 'height': 900}, False), ('phone', {'width': 390, 'height': 844}, True)):
            ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(URL); pg.wait_for_selector('.today'); pg.wait_for_timeout(500)
            ok(f'[{label}] card open by default', pg.evaluate(vis, '.today') and not pg.evaluate(vis, '.today-bar'))
            box = pg.locator('.today__close').bounding_box()
            ok(f'[{label}] close button is 44px', box['width'] >= 43.5 and box['height'] >= 43.5, str(box))
            ok(f'[{label}] close button labelled', 'Close' in (pg.get_attribute('.today__close', 'aria-label') or ''))
            top_before = pg.evaluate("document.querySelector('.dash-hero').getBoundingClientRect().top")
            pg.click('.today__close'); pg.wait_for_timeout(250)
            ok(f'[{label}] closing folds the card to the slim bar', not pg.evaluate(vis, '.today') and pg.evaluate(vis, '.today-bar'))
            ok(f'[{label}] focus moves to the bar button', pg.evaluate("document.activeElement.classList.contains('today-bar__btn')"))
            top_after = pg.evaluate("document.querySelector('.dash-hero').getBoundingClientRect().top")
            ok(f'[{label}] content moves up', top_after < top_before - 100, f'{top_before} -> {top_after}')
            ok(f'[{label}] bar shows the verse reference', 'Hebrews' in pg.inner_text('.today-bar') or ':' in pg.inner_text('.today-bar'), pg.inner_text('.today-bar').replace('\n', ' | '))
            bb = pg.locator('.today-bar__btn').bounding_box()
            ok(f'[{label}] bar button >= 44px high', bb['height'] >= 43.5, str(bb))
            ok(f'[{label}] bar has no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
            pg.reload(); pg.wait_for_selector('.today-bar'); pg.wait_for_timeout(400)
            ok(f'[{label}] stays closed after reload', not pg.evaluate(vis, '.today') and pg.evaluate(vis, '.today-bar'))
            # reopen with the keyboard
            pg.focus('.today-bar__btn'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
            ok(f'[{label}] Enter on the bar reopens the card', pg.evaluate(vis, '.today') and not pg.evaluate(vis, '.today-bar'))
            ok(f'[{label}] focus lands inside the card', pg.evaluate("document.querySelector('.today').contains(document.activeElement)"))
            pg.reload(); pg.wait_for_selector('.today'); pg.wait_for_timeout(400)
            ok(f'[{label}] reopened state persists', pg.evaluate(vis, '.today'))
            # Amen collapses
            pg.click('#amen-btn'); pg.wait_for_timeout(250)
            ok(f'[{label}] Amen records done and folds the card', pg.get_attribute('#amen-btn', 'aria-pressed') == 'true' and pg.evaluate(vis, '.today-bar') and not pg.evaluate(vis, '.today'))
            # next day: the card comes back
            pg.evaluate("""()=>{for(const k of Object.keys(localStorage)){if(/todayClosed/.test(k)) localStorage.setItem(k, JSON.stringify('2000-01-01'));}}""")
            pg.reload(); pg.wait_for_selector('.today'); pg.wait_for_timeout(400)
            ok(f'[{label}] returns open the next day', pg.evaluate(vis, '.today'))
            # closing stops listening
            pg.click('.today__close'); pg.wait_for_timeout(200)
            ok(f'[{label}] Daily Word / Affirmations tabs still reachable', pg.locator('nav a, nav button').count() >= 5)
            ok(f'[{label}] no script errors', not errs, str(errs))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
