"""Home first screen: no greeting or date, tools beside the headline, key sections above the fold.

Usage: python3 tests/e2e/phase15_one_screen.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8386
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
        # (label, w, h, section that must be fully above the bottom nav)
        for label, w, h, must in (('390x844', 390, 844, '.hx-gates'), ('375x667', 375, 667, '.dash-hero'), ('390x664', 390, 664, '.dash-hero'), ('320x640', 320, 640, '.hx-ctas')):
            ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, locale='en-GB', service_workers='block')
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(B + '#/read/webster/EXO/11'); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(400)
            pg.click('#brand-btn'); pg.wait_for_selector('.hx-gate'); pg.wait_for_timeout(900)
            t = f'[{label}]'
            ok(f'{t} no greeting and no date', pg.locator('.today__greeting').count() == 0 and pg.locator('.today__date').count() == 0 and 'Good ' not in pg.locator('.today').inner_text())
            ok(f'{t} the card is still named "Today" for screen readers', pg.get_attribute('#today-card', 'aria-labelledby') == 'today-greeting' and pg.inner_text('#today-greeting') == 'Today')
            g = pg.evaluate("""(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();const t=r('.hx-title'),s=r('.hx-stage'),tl=r('.today__tools'),vw=innerWidth;const bs=[...document.querySelectorAll('.today__tools button')].map(e=>e.getBoundingClientRect());return {titleMid:(t.left+t.right)/2-(s.left+s.right)/2,overlap:t.right>tl.left+1,toolsIn:tl.right<=vw&&tl.top>=s.top,btn:bs.map(x=>[Math.round(x.width),Math.round(x.height)]),stageH:Math.round(s.height),over:document.documentElement.scrollWidth>vw}})()""")
            ok(f'{t} headline centred and never touches the sun/moon and close buttons', abs(g['titleMid']) <= 1.5 and not g['overlap'] and g['toolsIn'], str(g))
            ok(f'{t} both tool buttons are at least 44 px', all(x[0] >= 43.5 and x[1] >= 43.5 for x in g['btn']) and len(g['btn']) == 2, str(g['btn']))
            ok(f'{t} no horizontal overflow', not g['over'])
            nav = pg.evaluate("document.querySelector('.nav').getBoundingClientRect().top")
            bot = pg.evaluate(f"document.querySelector('{must}').getBoundingClientRect().bottom")
            ok(f'{t} {must} is fully visible above the bottom bar', bot <= nav + 1, f'bottom {bot:.0f} vs nav {nav:.0f}')
            if label == '390x844':
                bg0 = pg.evaluate("getComputedStyle(document.body).backgroundColor")
                pg.click('.today__tools button >> nth=0'); pg.wait_for_timeout(400)
                ok(f'{t} the theme button still switches the theme', pg.evaluate("getComputedStyle(document.body).backgroundColor") != bg0)
                pg.click('.today__tools button >> nth=1'); pg.wait_for_timeout(500)
                ok(f'{t} the close button still folds the card away', pg.locator('.today-bar').count() == 1)
            ok(f'{t} no script errors', not errs, str(errs))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
