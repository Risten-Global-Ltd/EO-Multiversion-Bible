"""A verse in the Reader can be shared as a picture (or as text) from the verse sheet.

Usage: python3 tests/e2e/phase12_reader_share_image.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8383
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)
B = f'http://localhost:{PORT}/'
STUB = """
window.__shared = [];
navigator.canShare = (d) => !!(d && d.files && d.files.length);
navigator.share = async (d) => { const f = d.files && d.files[0]; let head = null;
  if (f) { head = Array.from(new Uint8Array(await f.slice(0, 8).arrayBuffer())); }
  window.__shared.push({text: d.text || null, name: f ? f.name : null, type: f ? f.type : null, size: f ? f.size : 0, head}); };
"""
PNG = [137, 80, 78, 71, 13, 10, 26, 10]
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob in (('phone', {'width': 390, 'height': 844}, True), ('small', {'width': 320, 'height': 640}, True), ('desktop', {'width': 1440, 'height': 900}, False)):
            t = f'[{label}]'
            ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
            ctx.add_init_script(STUB)
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(B + '#/read/webster/JHN/3'); pg.wait_for_selector('.v[data-verse="16"]'); pg.wait_for_timeout(600)
            v16 = pg.locator('.v[data-verse="16"]'); v16.focus(); pg.keyboard.press('Enter')
            pg.wait_for_selector('.sheet.is-open .extra'); 
            pg.locator('.sheet.is-open .extra', has_text='Share').click()
            pg.wait_for_selector('.sheet--share.is-open'); pg.wait_for_selector('.share__img', timeout=8000)
            pg.wait_for_function("document.querySelector('.share__img').complete && document.querySelector('.share__img').naturalWidth>0")
            ok(f'{t} verse sheet closes and the share sheet opens with a picture', pg.locator('.sheet.is-open').count() == 1 and pg.locator('.sheet--share.is-open .share__img').count() == 1)
            dims = pg.evaluate("(()=>{const i=document.querySelector('.share__img');return [i.naturalWidth,i.naturalHeight]})()")
            ok(f'{t} picture is 1080 wide and at least 1350 tall', dims[0] == 1080 and dims[1] >= 1350, str(dims))
            ok(f'{t} picture alt names the verse', 'John 3:16' in (pg.get_attribute('.share__img', 'alt') or ''))
            ok(f'{t} no horizontal overflow, buttons 44px', pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1") and all(pg.locator(f'.share__btn >> nth={i}').bounding_box()['height'] >= 43.5 for i in (0, 1)))
            pg.click('.share__btn >> nth=0'); pg.wait_for_timeout(500)
            sh = pg.evaluate('window.__shared')
            ok(f'{t} Share as image hands a PNG to the share sheet', len(sh) == 1 and sh[0]['head'] == PNG and sh[0]['size'] > 20000 and sh[0]['name'].endswith('.png'), str(sh)[:160])
            if label == 'phone':
                v16.focus(); pg.keyboard.press('Enter'); pg.wait_for_selector('.sheet.is-open .extra')
                pg.locator('.sheet.is-open .extra', has_text='Share').click(); pg.wait_for_selector('.share__img', timeout=8000)
                pg.click('.share__btn >> nth=1'); pg.wait_for_timeout(400)
                sh = pg.evaluate('window.__shared')
                ok(f'{t} Share as text sends the verse, reference and site line', len(sh) == 2 and sh[1]['name'] is None and 'For God so loved' in sh[1]['text'] and 'John 3:16' in sh[1]['text'] and 'eobibles.com' in sh[1]['text'], str(sh[-1])[:200])
                # other verse actions still there
                v16.focus(); pg.keyboard.press('Enter'); pg.wait_for_selector('.sheet.is-open .extra')
                labels = pg.locator('.sheet.is-open .extra').all_inner_texts()
                ok(f'{t} Compare, Cross refs, Copy and Share are still in the verse sheet', all(x in ' '.join(labels) for x in ('Compare', 'Cross refs', 'Copy', 'Share')), str(labels))
            ok(f'{t} no script errors', not errs, str(errs))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
