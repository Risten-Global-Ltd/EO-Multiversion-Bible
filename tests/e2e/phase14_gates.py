"""Home: the Old/New Testament gateways are compact landscape cards and never clip their text.

Usage: python3 tests/e2e/phase14_gates.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8385
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob, maxh in (('phone 390', (390, 844), True, 140), ('phone 375', (375, 667), True, 140), ('small 320', (320, 640), True, 150), ('tablet 800', (800, 900), False, 230), ('desktop 1440', (1440, 900), False, 230)):
            for zoom in ((1, 2) if label == 'phone 390' else (1,)):
                t = f'[{label}{" large text" if zoom == 2 else ""}]'
                ctx = b.new_context(viewport={'width': vp[0], 'height': vp[1]}, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
                pg = ctx.new_page(); pg.goto(f'http://localhost:{PORT}/'); pg.wait_for_selector('.hx-gate'); pg.wait_for_timeout(700)
                if zoom == 2:
                    pg.add_style_tag(content='html{font-size:200%!important}'); pg.wait_for_timeout(300)
                g = pg.evaluate("""[...document.querySelectorAll('.hx-gate')].map(e=>{const r=e.getBoundingClientRect();const n=e.querySelector('.testament__name'),c=e.querySelector('.hx-gate__count');const nr=n.getBoundingClientRect(),cr=c.getBoundingClientRect();return {w:r.width,h:r.height,nameIn:nr.left>=r.left-1&&nr.right<=r.right+1&&nr.top>=r.top-1,countIn:cr.bottom<=r.bottom+1&&cr.right<=r.right+1,nameOverCount:nr.bottom<=cr.top+2,ls:n.scrollWidth<=n.clientWidth+1}})""")
                if zoom == 1:
                    ok(f'{t} cards are landscape and compact (height <= {maxh}px)', len(g) == 2 and all(x['h'] <= maxh and x['w'] > x['h'] for x in g), str([(round(x['w']), round(x['h'])) for x in g]))
                ok(f'{t} testament name and count stay inside the card, name above count', all(x['nameIn'] and x['countIn'] and x['nameOverCount'] for x in g), str(g)[:200])
                ok(f'{t} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
                pg.locator('.hx-gate').nth(1).click(); pg.wait_for_timeout(300)
                ok(f'{t} New Testament card still opens the Library', pg.evaluate('location.hash').startswith('#/library'), pg.evaluate('location.hash'))
                ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
