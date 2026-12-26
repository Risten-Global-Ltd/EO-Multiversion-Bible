"""The full affirmation page has a close button that always returns to Home.

Usage: python3 tests/e2e/phase9_aff_close.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8380
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)
B = f'http://localhost:{PORT}/'
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob in (('phone', {'width': 390, 'height': 844}, True), ('desktop', {'width': 1440, 'height': 900}, False)):
            ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            def home_ready():
                pg.wait_for_selector('.today, .today-bar', timeout=8000); pg.wait_for_timeout(300)
            # 1. from Home: Affirmation tab -> Read full affirmation -> close
            pg.goto(B); pg.wait_for_selector('.today'); pg.wait_for_timeout(600)
            pg.click('#tab-aff'); pg.click('.today__source'); pg.wait_for_selector('.aff-page'); pg.wait_for_timeout(300)
            t = f'[{label}]'
            box = pg.locator('.aff-page__close').bounding_box()
            ok(f'{t} close button is at least 44px', box['width'] >= 43.5 and box['height'] >= 43.5, str(box))
            ok(f'{t} close button is labelled', pg.get_attribute('.aff-page__close', 'aria-label') == 'Close affirmation')
            ok(f'{t} close button stays on screen and clear of the text', box['x'] + box['width'] <= vp['width'] and pg.evaluate("(()=>{const c=document.querySelector('.aff-page__close').getBoundingClientRect(),t=document.querySelector('.aff-page__text').getBoundingClientRect();return c.bottom<=t.top})()"))
            ok(f'{t} full text and all actions still present', len(pg.inner_text('.aff-page__text')) > 300 and pg.locator('.aff-actions .aff-act').count() >= 3 and pg.locator('.aff-actions--share .aff-act').count() >= 3)
            cen = pg.evaluate("(()=>{const m=s=>{const r=document.querySelector(s).getBoundingClientRect();return (r.left+r.right)/2};const a=document.querySelector('.aff-page').getBoundingClientRect();const c=(a.left+a.right)/2;const t=document.querySelector('.aff-page__title');return {label:m('.aff-page__label')-c,title:m('.aff-page__title')-c,align:getComputedStyle(t).textAlign,body:getComputedStyle(document.querySelector('.aff-page__text')).textAlign}})()")
            ok(f'{t} header label and title are centred; the reading text stays left-aligned', abs(cen['label']) <= 1.5 and abs(cen['title']) <= 1.5 and cen['align'] == 'center' and cen['body'] in ('start', 'left'), str(cen))
            ok(f'{t} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
            pg.click('.aff-page__close'); home_ready()
            ok(f'{t} close returns to Home', pg.evaluate('location.hash') in ('', '#/', '#'), pg.evaluate('location.hash'))
            # 2. reached through the bottom bar / rail: still Home
            pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page')
            pg.click('.aff-page__close'); home_ready()
            ok(f'{t} close from the direct page returns to Home', pg.evaluate('location.hash') in ('', '#/', '#'))
            # 3. an earlier entry: close still goes Home, not back to today's
            pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-archive__item', timeout=8000)
            if pg.locator('.aff-archive__item').count():
                pg.locator('.aff-archive__item').first.click(); pg.wait_for_timeout(400)
                pg.click('.aff-page__close'); home_ready()
                ok(f'{t} close from an earlier affirmation returns to Home', pg.evaluate('location.hash') in ('', '#/', '#'))
            else:
                ok(f'{t} (no earlier entries yet; skipped)', True)
            # 4. Escape closes; Escape inside the note box does not
            pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page'); pg.wait_for_timeout(300)
            pg.keyboard.press('Escape'); home_ready()
            ok(f'{t} Escape closes to Home', pg.evaluate('location.hash') in ('', '#/', '#'))
            pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page'); pg.wait_for_timeout(300)
            pg.locator('.aff-act', has_text='Note').first.click(); pg.wait_for_selector('.aff-note__area'); pg.fill('.aff-note__area', 'draft'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            ok(f'{t} Escape inside the note box keeps the page and the draft', pg.evaluate("location.hash").startswith('#/affirmation') and pg.input_value('.aff-note__area') == 'draft')
            # 5. keyboard reachable, focus lands in the page after closing
            pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page'); pg.wait_for_timeout(300)
            pg.focus('.aff-page__close'); pg.keyboard.press('Enter'); home_ready()
            ok(f'{t} Enter on the close button works', pg.evaluate('location.hash') in ('', '#/', '#'))
            # 6. audio stops when closing
            pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page')
            pg.evaluate("window.__stopped=0; const o=speechSynthesis.cancel.bind(speechSynthesis); speechSynthesis.cancel=()=>{window.__stopped++; return o()}")
            pg.click('.aff-page__close'); home_ready()
            ok(f'{t} closing stops any speech', pg.evaluate('window.__stopped') >= 1)
            ok(f'{t} no script errors', not errs, str(errs))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
