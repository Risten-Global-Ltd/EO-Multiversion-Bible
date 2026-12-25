"""Phase 1 checks: design tokens, docked bar, one h1 per route, no overflow, no console errors.
Run from the repository root: python3 tests/e2e/phase1.py ."""
import sys, subprocess, time
from playwright.sync_api import sync_playwright
root = sys.argv[1]
srv = subprocess.Popen(['python3', '-m', 'http.server', '8312', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
res = []
def ok(n, c, x=''): res.append(c); print('PASS' if c else 'FAIL', n, x)
B = 'http://localhost:8312/'
ROUTES = ['', '#/library', '#/library/ot', '#/library/book/JHN', '#/read/webster/JHN/3', '#/search', '#/study', '#/plans', '#/settings']
TOK = {'day': {'--bg': '#f8f6f0', '--text': '#0b1529', '--accent-bright': '#b39349', '--accent': '#7a5f20'},
       'night': {'--bg': '#0b1529', '--text': '#e9ecf2', '--accent': '#b39349'}}
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, toks in TOK.items():
      ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='en-GB', service_workers='block')
      pg = ctx.new_page()
      pg.add_init_script("localStorage.setItem('eo.bible.v1.settings', JSON.stringify({theme:'%s'}))" % theme)
      pg.goto(B); pg.wait_for_selector('.today')
      for k, v in toks.items():
        got = pg.evaluate("k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim().toLowerCase()", k)
        ok(f'{theme}: token {k} = {v}', got == v, got)
      ctx.close()
    for name, vp in (('phone', {'width': 390, 'height': 844}), ('tablet', {'width': 768, 'height': 1024}), ('desktop', {'width': 1280, 'height': 800})):
      ctx = b.new_context(viewport=vp, locale='en-GB', service_workers='block'); pg = ctx.new_page(); errs = []
      pg.on('pageerror', lambda e: errs.append(str(e)))
      pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
      for r in ROUTES:
        pg.goto(B + r); pg.wait_for_timeout(700)
        h1 = pg.evaluate("document.querySelectorAll('h1').length")
        ok(f'{name} {r or "#/"}: exactly one h1', h1 == 1, str(h1))
        w = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        ok(f'{name} {r or "#/"}: no horizontal overflow', w[0] <= w[1], str(w))
      if name == 'phone':
        pg.goto(B); pg.wait_for_selector('.today')
        n = pg.evaluate("""()=>{const e=document.querySelector('.nav'),r=e.getBoundingClientRect(),c=getComputedStyle(e);
          return {bottom:r.bottom,h:innerHeight,w:r.width,vw:innerWidth,blur:c.backdropFilter,shadow:c.boxShadow,radius:c.borderRadius,bg:c.backgroundColor}}""")
        ok('phone: bar docked to bottom edge', abs(n['bottom'] - n['h']) < 1, str(n))
        ok('phone: bar spans full width', abs(n['w'] - n['vw']) < 1)
        ok('phone: bar has no blur or shadow or radius', n['blur'] in ('none', '') and n['shadow'] == 'none' and n['radius'] in ('0px', ''), str(n))
        ok('phone: bar is opaque', n['bg'].startswith('rgb(') , n['bg'])
        t = pg.evaluate("[...document.querySelectorAll('.nav__item')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect().height)")
        ok('phone: bar items are 44 px or taller', all(x >= 44 for x in t), str(t))
        tb = pg.evaluate("getComputedStyle(document.querySelector('.topbar')).backdropFilter")
        ok('phone: top bar has no blur', tb in ('none', ''), tb)
      ok(f'{name}: no console or page errors', not errs, str(errs[:3]))
      ctx.close()
    b.close()
finally: srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED')
sys.exit(0 if all(res) else 1)
