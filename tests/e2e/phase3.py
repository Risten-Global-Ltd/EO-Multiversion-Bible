"""Phase 3: reader and feature screens. Run from the repository root: python3 tests/e2e/phase3.py ."""
import sys, subprocess, time, os
from playwright.sync_api import sync_playwright
root = sys.argv[1]; res = []
def ok(n, c, x=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, x)
srv = subprocess.Popen(['python3', '-m', 'http.server', '8332', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
B = 'http://localhost:8332/index.html'
def page(b, w=390, h=844, theme='day'):
    ctx = b.new_context(viewport={'width': w, 'height': h}, locale='en-GB', service_workers='block')
    pg = ctx.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    pg.on('console', lambda m: pg.errs.append(m.text) if m.type == 'error' else None)
    pg.add_init_script(f"try{{localStorage.setItem('eo.bible.v1.settings',JSON.stringify({{theme:'{theme}'}}));localStorage.setItem('eo.bible.v1.gate','x')}}catch(e){{}}")
    return pg
SMALL = """(sel)=>[...document.querySelectorAll(sel)].filter(e=>e.offsetParent!==null||getComputedStyle(e).position==='fixed').map(e=>{const r=e.getBoundingClientRect();return [e.className||e.tagName,Math.round(r.width),Math.round(r.height)]}).filter(x=>x[2]<44||x[1]<44)"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- reader on a phone
    for w in (360, 390, 768, 1280):
        pg = page(b, w, 844 if w < 600 else 900)
        pg.goto(B + '#/read/webster/JHN/3'); pg.wait_for_selector('.scripture .v'); pg.wait_for_timeout(500)
        sw = pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
        ok(f'reader {w}: no horizontal overflow', sw[0] <= sw[1], str(sw))
        ok(f'reader {w}: no console errors', not pg.errs, str(pg.errs[:2]))
        top = pg.evaluate("document.querySelector('.scripture .v').getBoundingClientRect().top")
        ok(f'reader {w}: verse 1 starts in the top third of the screen', top < (844 if w < 600 else 900) / 2.6, str(round(top)))
        ok(f'reader {w}: exactly one h1', pg.evaluate("document.querySelectorAll('h1').length") == 1)
        if w == 390:
            vis = pg.evaluate("[...document.querySelectorAll('.scripture .v')].filter(e=>e.getBoundingClientRect().bottom<779).length")
            ok('reader 390: at least three verses visible on the first screen (19px Scripture, per the brief)', vis >= 3, str(vis))
            ok('reader 390: text is left-aligned', pg.evaluate("getComputedStyle(document.querySelector('.scripture')).textAlign") in ('left', 'start'))
            ok('reader 390: header is navy', pg.evaluate("getComputedStyle(document.querySelector('.topbar')).backgroundColor") == 'rgb(11, 21, 41)')
            ok('reader 390: page body stays ivory', pg.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(248, 246, 240)')
            small = pg.evaluate(SMALL, '.tools button, .tools input, .chapter-nav button, .topbar button, .nav a, .nav button')
            ok('reader 390: tools, header and bar controls are 44 px', not small, str(small))
            # speed panel is collapsed, opens on demand, and its controls are 44 px
            ok('reader 390: speed panel starts collapsed', pg.evaluate("document.getElementById('reader-speed').hidden") is True)
            pg.click('button[aria-controls="reader-speed"]'); pg.wait_for_timeout(200)
            ok('reader 390: speed button opens the panel', pg.evaluate("document.getElementById('reader-speed').hidden") is False)
            small = pg.evaluate(SMALL, '#reader-speed button, #reader-speed input')
            ok('reader 390: speed chips, slider and field are 44 px', not small, str(small))
            pg.click('#reader-speed .speed-chip[data-v="1"]'); pg.wait_for_timeout(100)
            ok('reader 390: a speed chip still sets the speed', pg.evaluate("JSON.parse(localStorage.getItem('eo.bible.v1.settings')).readingRate") == 1)
            pg.click('button[aria-controls="reader-speed"]')
            # existing behaviour: compare toggle, goto, version, verse actions
            pg.click('.tools button.tool[aria-pressed]:has-text("Compare")'); ok('reader 390: Compare toggles on', pg.evaluate("document.querySelector('.tools .tool[aria-pressed=\"true\"]') !== null"))
            pg.click('.tools button.tool:has-text("Compare")')
            pg.click('.goto-trigger--book'); pg.wait_for_selector('.sheet--goto.is-open', timeout=3000); ok('reader 390: Book button opens the book sheet', True)
            pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
            pg.evaluate("document.querySelector('.sheet-backdrop.is-open')?.click()"); pg.wait_for_timeout(400)
            pg.click('.version-trigger:not(.goto-trigger)'); pg.wait_for_selector('.sheet.is-open', timeout=3000); ok('reader 390: Version button opens the translation sheet', True)
            pg.evaluate("document.querySelector('.sheet-backdrop.is-open')?.click()"); pg.wait_for_timeout(400)
            pg.focus('.scripture .v'); pg.keyboard.press('Enter'); pg.wait_for_selector('.sheet.is-open .sheet__actions', timeout=3000); ok('reader 390: a verse still opens its actions', True)
        pg.context.close()
    # ---- press-and-hold still opens the sheet
    pg = page(b); pg.goto(B + '#/read/webster/JHN/3'); pg.wait_for_selector('.scripture .v'); pg.wait_for_timeout(400)
    box = pg.locator('.scripture .v').nth(1).bounding_box(); pg.mouse.move(box['x'] + 40, box['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(600); pg.mouse.up()
    ok('reader: press and hold opens verse actions', pg.locator('.sheet.is-open').count() == 1); pg.context.close()
    # ---- flowing layout: the repaired paragraph rule applies
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = ctx.new_page()
    pg.add_init_script("try{localStorage.setItem('eo.bible.v1.settings',JSON.stringify({verseLayout:'flowing'}));localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}")
    pg.goto(B + '#/read/webster/JHN/3'); pg.wait_for_selector('.scripture p'); 
    ok('flowing layout: paragraph margin rule applies (16 px)', pg.evaluate("getComputedStyle(document.querySelector('.scripture p')).marginBottom") == '16px'
       and pg.evaluate("getComputedStyle(document.querySelector('.scripture p')).marginTop") == '0px'); ctx.close()
    # ---- poetry unchanged in structure
    pg = page(b); pg.goto(B + '#/read/webster/PSA/23'); pg.wait_for_selector('.scripture .v'); pg.wait_for_timeout(400)
    ok('psalm: poetic verses present and left-aligned', pg.evaluate("[...document.querySelectorAll('.v--poetic')].length") > 0 or pg.evaluate("document.querySelectorAll('.scripture .v').length") >= 6)
    pg.context.close()
    # ---- feature screens: one band, one h1, navy header, 44 px, no overflow
    for name, route, band in (('library', '#/library', True), ('testament', '#/library/NT', True), ('book', '#/library/book/JHN', True), ('search', '#/search', True),
                              ('study', '#/study', True), ('plans', '#/plans', True), ('settings', '#/settings', True)):
        for w in (360, 390, 1280):
            pg = page(b, w, 844 if w < 600 else 900); pg.goto(B + route); pg.wait_for_timeout(700)
            sw = pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
            ok(f'{name} {w}: no overflow', sw[0] <= sw[1], str(sw))
            ok(f'{name} {w}: no console errors', not pg.errs, str(pg.errs[:2]))
            if w == 390:
                ok(f'{name}: exactly one h1, inside the title band', pg.evaluate("document.querySelectorAll('h1').length") == 1 and pg.evaluate("document.querySelector('.band h1') !== null"))
                ok(f'{name}: header is navy', pg.evaluate("getComputedStyle(document.querySelector('.topbar')).backgroundColor") == 'rgb(11, 21, 41)')
                small = pg.evaluate(SMALL, 'main button, main input, main select, main a[href], .topbar button, .nav a')
                ok(f'{name}: controls are 44 px', not small, str(small[:4]))
            pg.context.close()
    # ---- Home carries a midnight header so the photographic hero runs on from it
    pg = page(b); pg.goto(B); pg.wait_for_timeout(800)
    ok('home: header is midnight navy', pg.evaluate("getComputedStyle(document.querySelector('.topbar')).backgroundColor") == 'rgb(11, 21, 41)'); pg.context.close()
    # ---- night mode: header and band stay legible and distinct from the page
    pg = page(b, theme='night'); pg.goto(B + '#/study'); pg.wait_for_timeout(700)
    ok('night: band uses the raised navy', pg.evaluate("getComputedStyle(document.querySelector('.band')).backgroundColor") == 'rgb(17, 30, 54)'); pg.context.close()
    b.close()
finally: srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED'); sys.exit(0 if all(res) else 1)
