"""Phase 6 Compare workspace: parallel columns on desktop, stacked on phones.

Usage: python3 tests/e2e/phase6_compare.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8377
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)
URL = f'http://localhost:{PORT}/'
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob in (('desktop', {'width': 1440, 'height': 900}, False), ('phone', {'width': 390, 'height': 844}, True)):
            ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB')
            ctx.add_init_script("try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}")
            ctx.grant_permissions(['clipboard-read', 'clipboard-write']) if not mob else None
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
            pg.goto(URL + '#/compare/JHN/3?v=16'); pg.wait_for_selector('.cmp__row', timeout=10000)
            ok(f'[{label}] John 3 has 36 verse rows', pg.locator('.cmp__row').count() == 36, str(pg.locator('.cmp__row').count()))
            ok(f'[{label}] five translations shown by default', pg.locator('.cmp__row').nth(15).locator('.cmp__cell').count() == 5)
            ok(f'[{label}] verse 16 is highlighted and scrolled into view', pg.locator('#cv16.is-focus').count() == 1 and pg.locator('#cv16').is_visible())
            t16 = pg.locator('#cv16 .cmp__cell').all_inner_texts()
            ok(f'[{label}] Scripture text present in every translation', all(len(x) > 40 for x in t16), str([len(x) for x in t16]))
            x = pg.locator('#cv16 .cmp__cell').evaluate_all('els => els.map(e => Math.round(e.getBoundingClientRect().left))')
            y = pg.locator('#cv16 .cmp__cell').evaluate_all('els => els.map(e => Math.round(e.getBoundingClientRect().top))')
            if label == 'desktop':
                ok('[desktop] translations sit in parallel columns', len(set(y)) == 1 and len(set(x)) == 5, f'x={x}')
                ok('[desktop] column heads stick under the header', pg.locator('.cmp__head').evaluate('e => getComputedStyle(e).position') == 'sticky')
            else:
                ok('[phone] translations stack in one column', len(set(x)) == 1 and len(set(y)) == 5)
                ok('[phone] each stacked text is labelled with its translation', pg.locator('#cv16 .cmp__cell').first.evaluate("e => getComputedStyle(e, '::before').content") != 'none')
                ok('[phone] no sideways scrolling', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
            pg.locator('.cmpview__chip', has_text='YLT').click(); pg.wait_for_timeout(200)
            ok(f'[{label}] hiding a translation removes its column', pg.locator('#cv16 .cmp__cell').count() == 4)
            for _ in range(4):
                pg.locator('.cmpview__chip[aria-pressed="true"]').last.click(); pg.wait_for_timeout(100)
            ok(f'[{label}] at least two translations always stay', pg.locator('.cmpview__chip[aria-pressed="true"]').count() == 2)
            pg.reload(); pg.wait_for_selector('.cmp__row')
            ok(f'[{label}] the choice is remembered', pg.locator('#cv1 .cmp__cell').count() == 2)
            small = pg.locator('.cmpview__chip, .cmpview__nav button').evaluate_all('els => els.filter(e => e.getBoundingClientRect().height < 43.5).length')
            ok(f'[{label}] controls meet the 44px target', small == 0, f'({small} small)')
            pg.locator('.cmpview__nav button', has_text='Next').click(); pg.wait_for_selector('.cmpview .page-title')
            pg.wait_for_function("document.querySelector('.cmpview .page-title').textContent.includes('John 4')")
            ok(f'[{label}] next chapter works', True)
            # entry from the reader's verse sheet
            pg.goto(URL + '#/read/webster/JHN/3'); pg.wait_for_selector('.v')
            ok(f'[{label}] no script errors', not errs, str(errs[:3]))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print(f"{sum(res)}/{len(res)} passed")
sys.exit(0 if all(res) else 1)
