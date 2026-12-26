"""Home flagship composition: header, photographic hero, calls to action, gateways, compact study row.

Usage: python3 tests/e2e/phase8_home.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8379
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
        for label, vp, mob in (('phone', {'width': 390, 'height': 844}, True), ('small', {'width': 320, 'height': 640}, True), ('desktop', {'width': 1440, 'height': 900}, False)):
            for theme in ('day', 'night'):
                ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
                ctx.add_init_script("localStorage.setItem('eo.bible.v1.settings', JSON.stringify({theme:'%s'}))" % theme)
                pg = ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                pg.goto(B); pg.wait_for_selector('.today'); pg.wait_for_timeout(900)
                t = f'[{label}/{theme}]'
                ok(f'{t} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
                ok(f'{t} header reads EO Bibles', 'EO Bibles' in pg.inner_text('#view-title').replace('\n', ' '))
                tr = pg.locator('#translation-btn').bounding_box()
                ok(f'{t} translation selector is compact', tr['height'] <= 40 and tr['width'] <= 130, str(tr))
                ok(f'{t} hero photograph is loaded', pg.evaluate("(()=>{const i=document.querySelector('.today__media img');return !!i&&i.complete&&i.naturalWidth>0})()"))
                ok(f'{t} approved headline present', pg.inner_text('.hx-title').replace('\n', ' ').startswith('The Word.') and 'Alive in You.' in pg.inner_text('.hx-title'))
                ok(f'{t} verse text comes from the Bible data, not the image', len(pg.inner_text('.today__text')) > 20 and '[' not in pg.inner_text('.today__text'))
                labels = pg.eval_on_selector_all('.hx-cta', 'els=>els.map(e=>e.innerText.replace(/\\s+/g," ").trim())')
                ok(f'{t} the three approved buttons', labels == ['Start Reading', 'Today\u2019s Affirmation', 'Listen to Scripture'], str(labels))
                hs = pg.eval_on_selector_all('.hx-cta', 'els=>els.map(e=>e.getBoundingClientRect().height)')
                ok(f'{t} buttons are at least 44px high', all(h >= 43.5 for h in hs), str(hs))
                g = pg.eval_on_selector_all('.hx-gate', 'els=>els.map(e=>[e.innerText.replace(/\\s+/g," ").trim(), getComputedStyle(e.querySelector(".slot")).backgroundImage.includes("gate-")])')
                ok(f'{t} two testament gateways with counts and artwork', len(g) == 2 and g[0][0].startswith('Old Testament 39 Books') and g[1][0].startswith('New Testament 27 Books') and all(x[1] for x in g), str(g))
                ok(f'{t} study shortcuts are one compact row', pg.evaluate("document.querySelector('.hx-study__row').getBoundingClientRect().height") < 90 and pg.locator('.hx-study .stat-tile').count() == 4)
                ok(f'{t} content kept: Search, Reading plans, Study, Settings', pg.eval_on_selector_all('.more-link', 'els=>els.map(e=>e.innerText.trim())') == ['Search', 'Reading plans', 'Study', 'Settings'])
                ok(f'{t} no script errors', not errs, str(errs))
                if theme == 'day':
                    pg.click('.hx-cta >> nth=0'); pg.wait_for_timeout(250); ok(f'{t} Start Reading opens the Bible', pg.evaluate('location.hash') == '#/library')
                    pg.goto(B); pg.wait_for_selector('.today'); pg.click('.hx-cta >> nth=1'); pg.wait_for_timeout(250); ok(f'{t} Today\u2019s Affirmation opens the affirmation', pg.evaluate('location.hash') == '#/affirmation')
                    pg.goto(B); pg.wait_for_selector('.today'); pg.click('.hx-cta >> nth=2'); pg.wait_for_timeout(250); ok(f'{t} Listen to Scripture opens Audio', pg.evaluate('location.hash') == '#/audio')
                    pg.goto(B); pg.wait_for_selector('.today'); pg.wait_for_timeout(300)
                    pg.click('.hx-gate >> nth=1'); pg.wait_for_timeout(250); ok(f'{t} New Testament gateway opens its library', pg.evaluate('location.hash') == '#/library/NT')
                    # reading progress is kept and shown
                    pg.goto(B + '#/read/webster/JHN/2'); pg.wait_for_selector('.verse, [data-verse]', timeout=8000); pg.wait_for_timeout(600)
                    pg.goto(B + '#/'); pg.wait_for_selector('.dash-hero'); pg.wait_for_timeout(400)
                    ok(f'{t} Continue reading shows the chapter just read', 'John 2' in pg.inner_text('.dash-hero__ref'), pg.inner_text('.dash-hero'))
                    ok(f'{t} Continue reading is one compact line', pg.evaluate("document.querySelector('.dash-hero').getBoundingClientRect().height") < 90)
                ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
