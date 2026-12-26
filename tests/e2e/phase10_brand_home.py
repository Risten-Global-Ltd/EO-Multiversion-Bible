"""The brand at the top left returns to Home from every part of the app.

Usage: python3 tests/e2e/phase10_brand_home.py <repo-root>
"""
import sys, subprocess, time, pathlib, re
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8381
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)
B = f'http://localhost:{PORT}/'
ROUTES = ['#/library', '#/library/OT', '#/read/webster/JHN/3', '#/daily', '#/affirmation', '#/audio', '#/search', '#/study', '#/plans', '#/settings', '#/compare/JHN/3?v=16']
HOME = ('', '#/', '#')
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob in (('phone', {'width': 390, 'height': 844}, True), ('phone375', {'width': 375, 'height': 667}, True), ('phone360', {'width': 360, 'height': 740}, True), ('small', {'width': 320, 'height': 640}, True), ('desktop', {'width': 1440, 'height': 900}, False)):
            ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(B); pg.wait_for_selector('.today, .today-bar'); pg.wait_for_timeout(500)
            box = pg.locator('#brand-btn').bounding_box()
            ok(f'[{label}] Home: brand is visible and at least 44px', box and box['height'] >= 43.5 and box['width'] >= 43.5, str(box))
            if label != 'small':
                ok(f'[{label}] Home: the whole "EO Bibles" wordmark sits inside the button', pg.evaluate("(()=>{const b=document.getElementById('brand-btn').getBoundingClientRect(),w=document.querySelector('.topbar__word').getBoundingClientRect();return w.width>40&&w.left>=b.left&&w.right<=b.right+1})()"))
            ok(f'[{label}] Home: accessible name', pg.get_attribute('#brand-btn', 'aria-label') == 'EO Bibles, go to Home')
            cen = pg.evaluate("(()=>{const b=document.getElementById('brand-btn').getBoundingClientRect();const t=document.getElementById('translation-btn').getBoundingClientRect();const v=[...document.querySelectorAll('#search-btn,#settings-btn')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.getBoundingClientRect());return {mid:(b.left+b.right)/2,vw:document.documentElement.clientWidth,clearL:b.left-t.right,clearR:v.length?Math.min(...v.map(x=>x.left))-b.right:99}})()")
            ok(f'[{label}] Home: brand is centred in the header', abs(cen['mid'] - cen['vw'] / 2) <= 1.5, str(cen))
            ok(f'[{label}] Home: brand clear of Webster pill and search/settings', cen['clearL'] >= 2 and cen['clearR'] >= 2, str(cen))
            hc = pg.evaluate("(()=>{const m=s=>{const r=document.querySelector(s).getBoundingClientRect();return (r.left+r.right)/2};const c=m('.hx-stage');return {title:m('.hx-title')-c,hello:m('.hx-hello')-c,align:getComputedStyle(document.querySelector('.hx-title')).textAlign,tools:document.querySelector('.today__tools').getBoundingClientRect().right<=document.documentElement.clientWidth}})()")
            ok(f'[{label}] Home hero: headline and greeting are centred', abs(hc['title']) <= 1.5 and abs(hc['hello']) <= 1.5 and hc['align'] == 'center' and hc['tools'], str(hc))
            # tap on the wordmark itself (not only the logo)
            pg.evaluate("window.scrollTo(0, 400)"); pg.wait_for_timeout(200)
            y0 = pg.evaluate('window.scrollY')
            pg.click('#brand-btn'); pg.wait_for_timeout(900)
            ok(f'[{label}] Home: brand returns the page to the top', y0 > 100 and pg.evaluate('window.scrollY') < 5, f'{y0} -> {pg.evaluate("window.scrollY")}')
            for r in ROUTES:
                pg.goto(B + r); pg.wait_for_timeout(900)
                if pg.evaluate("document.documentElement.dataset.view") == 'home':
                    ok(f'[{label}] {r} (resolved to Home; skipped)', True); continue
                vis = pg.locator('#brand-btn').is_visible()
                bx = pg.locator('#brand-btn').bounding_box() if vis else None
                good = vis and bx['width'] >= 43.5 and bx['height'] >= 43.5
                ok(f'[{label}] {r}: brand visible, 44px', good, str(bx))
                if good:
                    pg.click('#brand-btn'); pg.wait_for_timeout(700)
                    ok(f'[{label}] {r}: brand goes Home', pg.evaluate('location.hash') in HOME and pg.evaluate("document.documentElement.dataset.view") == 'home', pg.evaluate('location.hash'))
            ok(f'[{label}] no horizontal overflow on Home', (pg.goto(B + '#/') or True) and pg.wait_for_timeout(500) is None and pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
            ok(f'[{label}] no script errors', not errs, str(errs))
            ctx.close()
        b.close()
finally:
    srv.terminate()
# static pages: the brand reaches the app Home
for f in ['welcome.html'] + sorted(str(x.relative_to(root)) for x in (root / 'bible').glob('*.html'))[:1]:
    t = (root / f).read_text()
    m = re.search(r'<a class="(?:w-top__brand|doc__brand)" href="([^"]*)"', t)
    ok(f'static {f}: brand link goes to the app Home', bool(m) and m.group(1) == '/', m.group(1) if m else 'no brand link')
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
