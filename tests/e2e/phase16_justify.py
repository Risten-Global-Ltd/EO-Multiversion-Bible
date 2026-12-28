"""Affirmation body text is justified, last line left, hyphenated, no overflow.

Usage: python3 tests/e2e/phase16_justify.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8387
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(n, c, e=''):
    res.append(bool(c)); print('PASS' if c else 'FAIL', n, e)
B = f'http://localhost:{PORT}/'
CS = "(s)=>{const e=document.querySelector(s),c=getComputedStyle(e);return {a:c.textAlign,l:c.textAlignLast,h:c.hyphens,sw:document.documentElement.scrollWidth,iw:innerWidth,r:e.getBoundingClientRect().right}}"
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, w, h, mob in (('320', 320, 640, True), ('375', 375, 667, True), ('390', 390, 844, True), ('desktop', 1280, 800, False)):
            ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
            ctx.add_init_script("try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}")
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(B); pg.wait_for_selector('.today'); pg.wait_for_timeout(500)
            t = f'[{label}]'
            pg.click('#tab-aff'); pg.wait_for_selector('.today__text--aff', state='visible'); pg.wait_for_timeout(200)
            c = pg.evaluate(CS, '#dashboard .today__text--aff')
            ok(f'{t} Home affirmation tab is justified, last line left, hyphenated', c['a'] == 'justify' and c['l'] == 'left' and c['h'] == 'auto', str(c))
            ok(f'{t} Home: no horizontal overflow', c['sw'] <= c['iw'])
            pg.click('.today__source'); pg.wait_for_selector('.aff-page__text'); pg.wait_for_timeout(300)
            c = pg.evaluate(CS, '.aff-page__text')
            ok(f'{t} Affirmation page is justified, last line left, hyphenated', c['a'] == 'justify' and c['l'] == 'left' and c['h'] == 'auto', str(c))
            ok(f'{t} Affirmation page: no horizontal overflow', c['sw'] <= c['iw'])
            ok(f'{t} title and label are not justified', pg.evaluate("getComputedStyle(document.querySelector('.aff-page__title')).textAlign") == 'center')
            ok(f'{t} text and actions still present', len(pg.inner_text('.aff-page__text')) > 300 and pg.locator('.aff-actions .aff-act').count() >= 3)
            ok(f'{t} no script errors', not errs, str(errs))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed'); sys.exit(0 if all(res) else 1)
