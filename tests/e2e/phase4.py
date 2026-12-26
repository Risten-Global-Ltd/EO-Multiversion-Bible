"""Phase 4: responsive layouts and appearance modes. Run from the repository root: python3 tests/e2e/phase4.py ."""
import sys, subprocess, time
from playwright.sync_api import sync_playwright
root = sys.argv[1]; res = []
def ok(n, c, x=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, x)
srv = subprocess.Popen(['python3', '-m', 'http.server', '8349', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
B = 'http://localhost:8349/'
ROUTES = ['index.html', 'index.html#/read/webster/JHN/3', 'index.html#/read/webster/1TH/5', 'index.html#/read/webster/PSA/119', 'index.html#/library', 'index.html#/library/OT',
          'index.html#/library/book/PSA', 'index.html#/search', 'index.html#/study', 'index.html#/plans', 'index.html#/settings', 'welcome.html', 'bible/john/3.html', 'bible/psalms.html', 'about.html', 'translations.html', 'how-to-use.html']
OFF = """()=>{const vw=innerWidth;const bad=[...document.querySelectorAll('body *')].filter(e=>{if(e.closest('.sr-only,.sheet,.sheet-backdrop,svg,.toast'))return false;const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')return false;const r=e.getBoundingClientRect();return r.width&&(r.right>vw+1||r.left<-1)}).slice(0,3).map(e=>(e.className||e.tagName).toString().slice(0,30));return [document.documentElement.scrollWidth<=vw,bad]}"""
def ctx(b, w, h, theme=None, scheme='light', extra=''):
    c = b.new_context(viewport={'width': w, 'height': h}, locale='en-GB', service_workers='block', color_scheme=scheme)
    pg = c.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    s = "localStorage.setItem('eo.bible.v1.gate','x');" + (f"localStorage.setItem('eo.bible.v1.settings',JSON.stringify({{theme:'{theme}'{extra}}}))" if theme else '')
    pg.add_init_script(f"try{{{s}}}catch(e){{}}"); return pg
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- no horizontal overflow at 10 sizes, plus large text
    for w, h in ((320, 568), (360, 740), (390, 844), (430, 932), (768, 1024), (1024, 768), (1280, 800), (1440, 900), (844, 390), (667, 375)):
        pg = ctx(b, w, h); bad = []
        for r in ROUTES:
            pg.goto(B + r); pg.wait_for_timeout(350); fits, off = pg.evaluate(OFF)
            if not fits or off: bad.append((r, off))
        ok(f'{w}x{h}: no overflow on {len(ROUTES)} pages', not bad and not pg.errs, str(bad[:2] or pg.errs[:1])); pg.context.close()
    for w, fs in ((390, 150), (320, 150), (390, 200)):
        pg = ctx(b, w, 800); bad = []
        for r in ROUTES:
            pg.goto(B + r); pg.wait_for_timeout(350); pg.evaluate(f"document.documentElement.style.fontSize='{fs}%'"); pg.wait_for_timeout(120)
            fits, off = pg.evaluate(OFF)
            if not fits or off: bad.append((r, off))
        ok(f'{w}px wide at {fs}% text: no overflow', not bad, str(bad[:2])); pg.context.close()
    pg = ctx(b, 320, 800, extra=',textSize:30')
    bad = []
    for r in ROUTES[:4]:
        pg.goto(B + r); pg.wait_for_timeout(350); fits, off = pg.evaluate(OFF)
        if not fits or off: bad.append(r)
    ok('320px with reader text size 30px: no overflow', not bad, str(bad)); pg.context.close()

    # ---- specific layouts
    pg = ctx(b, 390, 844); pg.goto(B + 'index.html#/read/webster/1TH/5'); pg.wait_for_selector('.chapter-nav'); pg.wait_for_timeout(400)
    r = pg.evaluate("[...document.querySelectorAll('.chapter-nav .btn')].map(e=>{const r=e.getBoundingClientRect();return [r.left>=0,r.right<=innerWidth,r.height>=44]}).flat().every(Boolean)")
    ok('chapter navigation buttons fit and stay 44 px ("2 Thessalonians 1")', r); pg.context.close()
    pg = ctx(b, 320, 640); pg.goto(B + 'index.html'); pg.wait_for_timeout(500)
    ok('320px Home: brand button visible and 44 px', pg.evaluate("(()=>{const r=document.getElementById('brand-btn').getBoundingClientRect();return getComputedStyle(document.getElementById('brand-btn')).display!=='none'&&r.width>=43.5&&r.height>=43.5})()"))
    pg.goto(B + 'index.html#/plans'); pg.wait_for_timeout(600)
    ok('320px: inner header stays on one row, title readable (two lines max, not clipped)', pg.evaluate("(()=>{const t=document.getElementById('view-title'),b=document.getElementById('settings-btn').getBoundingClientRect();return t.scrollHeight<=t.clientHeight+1&&b.top<64})()")); pg.context.close()
    pg = ctx(b, 844, 390); pg.goto(B + 'index.html#/library'); pg.wait_for_timeout(500)
    ok('landscape phone: bar is slim (44 px) and header scrolls away', pg.evaluate("document.querySelector('.nav').getBoundingClientRect().height") <= 48
       and pg.evaluate("getComputedStyle(document.querySelector('.topbar')).position") == 'static'); pg.context.close()
    pg = ctx(b, 1280, 800); pg.goto(B + 'index.html#/library'); pg.wait_for_timeout(500)
    ok('desktop: side rail, header spans the width, band is a panel', pg.evaluate("document.querySelector('.nav').getBoundingClientRect().width") < 300
       and pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.band')).borderTopLeftRadius)") > 0); pg.context.close()

    # ---- appearance modes
    NAVY, IVORY, SEPIA = 'rgb(11, 21, 41)', 'rgb(248, 246, 240)', 'rgb(242, 234, 220)'
    for theme, bg, meta in (('night', NAVY, '#0B1529'), ('sepia', SEPIA, '#F2EADC'), ('day', IVORY, '#F8F6F0')):
        pg = ctx(b, 390, 844, theme); pg.goto(B + 'index.html#/study'); pg.wait_for_timeout(500)
        ok(f'saved theme "{theme}" is honoured', pg.evaluate("document.documentElement.dataset.theme") == theme and pg.evaluate("getComputedStyle(document.body).backgroundColor") == bg)
        ok(f'  {theme}: browser theme-colour follows', pg.evaluate("document.querySelector('meta[name=theme-color]').content") == meta); pg.context.close()
    for scheme, want in (('dark', 'night'), ('light', 'day')):
        pg = ctx(b, 390, 844, 'auto', scheme); pg.goto(B + 'index.html#/study'); pg.wait_for_timeout(500)
        ok(f'"Auto" follows a {scheme} device', pg.evaluate("document.documentElement.dataset.theme") == want); pg.context.close()
    for scheme, bg in (('dark', NAVY), ('light', IVORY)):
        for page_ in ('bible/john/3.html', 'welcome.html', 'about.html'):
            pg = ctx(b, 390, 844, None, scheme); pg.goto(B + page_); pg.wait_for_timeout(300)
            ok(f'static page {page_} on a {scheme} device', pg.evaluate("getComputedStyle(document.body).backgroundColor") == bg); pg.context.close()
    pg = ctx(b, 390, 844, 'day', 'dark'); pg.goto(B + 'index.html#/study'); pg.wait_for_timeout(500)
    ok('saved "Day" wins over a dark device', pg.evaluate("getComputedStyle(document.body).backgroundColor") == IVORY); pg.context.close()
    # reduced motion
    c = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce', service_workers='block'); pg = c.new_page()
    pg.add_init_script("localStorage.setItem('eo.bible.v1.gate','x')"); pg.goto(B + 'index.html'); pg.wait_for_timeout(400)
    ok('reduced motion: transitions are effectively off', pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.nav__item')).transitionDuration)") < 0.01); c.close()
    b.close()
finally: srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED'); sys.exit(0 if all(res) else 1)
