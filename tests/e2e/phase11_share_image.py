"""Daily verse and affirmation can be shared as a picture (or as text).

Usage: python3 tests/e2e/phase11_share_image.py <repo-root>
"""
import sys, subprocess, time, pathlib, base64
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8382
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
navigator.share = async (d) => {
  const f = d.files && d.files[0];
  let head = null;
  if (f) { const b = new Uint8Array(await f.slice(0, 8).arrayBuffer()); head = Array.from(b); }
  window.__shared.push({title: d.title || null, text: d.text || null, name: f ? f.name : null, type: f ? f.type : null, size: f ? f.size : 0, head});
};
"""
PNG = [137, 80, 78, 71, 13, 10, 26, 10]
def sheet_ready(pg):
    pg.wait_for_selector('.sheet--share.is-open'); pg.wait_for_selector('.share__img', timeout=8000)
    pg.wait_for_function("document.querySelector('.share__img').complete && document.querySelector('.share__img').naturalWidth>0")
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob in (('phone', {'width': 390, 'height': 844}, True), ('small', {'width': 320, 'height': 640}, True), ('desktop', {'width': 1440, 'height': 900}, False)):
            t = f'[{label}]'
            for theme in (('day', 'night') if label == 'phone' else ('day',)):
                ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
                ctx.add_init_script("try{localStorage.setItem('eo.bible.v1.settings',JSON.stringify({theme:'%s'}))}catch(e){}" % theme)
                ctx.add_init_script(STUB)
                pg = ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                pg.goto(B); pg.wait_for_selector('.today'); pg.wait_for_timeout(700)
                tt = f'{t}[{theme}]'
                # 1. Home, Scripture tab -> sheet with preview
                pg.click('.today__actions .today__act[aria-label=Share]'); sheet_ready(pg)
                ok(f'{tt} Home Scripture: Share opens a sheet with a picture preview', pg.locator('.sheet--share .share__img').count() == 1)
                dims = pg.evaluate("(()=>{const i=document.querySelector('.share__img');return [i.naturalWidth,i.naturalHeight]})()")
                ok(f'{tt} picture is 1080 px wide and at least 1350 tall', dims[0] == 1080 and dims[1] >= 1350, str(dims))
                px = pg.evaluate("""(()=>{const i=document.querySelector('.share__img');const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(40,300,1,1).data;return [d[0],d[1],d[2]]})()""")
                ok(f'{tt} card is always Midnight Navy (does not follow the app theme)', px == [11, 21, 41], str(px))
                ok(f'{tt} sheet is labelled and the picture has alt text', pg.get_attribute('.sheet--share', 'role') == 'dialog' and 'Picture to share' in (pg.get_attribute('.share__img', 'alt') or ''))
                bx = [pg.locator(s).bounding_box() for s in ('.share__btn >> nth=0', '.share__btn >> nth=1')]
                ok(f'{tt} both buttons are at least 44 px and inside the screen', all(x['height'] >= 43.5 and x['x'] >= 0 and x['x'] + x['width'] <= vp['width'] for x in bx), str(bx))
                ok(f'{tt} sheet fits the screen, no overflow', pg.evaluate("(()=>{const r=document.querySelector('.sheet--share').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth+1})()"))
                ok(f'{tt} the image button is first and has focus', pg.evaluate("document.activeElement.textContent.trim()") == 'Share as image')
                pg.click('.share__btn >> nth=0'); pg.wait_for_timeout(500)
                sh = pg.evaluate('window.__shared')
                ok(f'{tt} Share as image hands a PNG file to the share sheet', len(sh) == 1 and sh[0]['type'] == 'image/png' and sh[0]['head'] == PNG and sh[0]['size'] > 20000 and sh[0]['name'].endswith('.png'), str(sh)[:200])
                ok(f'{tt} sheet closes after sharing', pg.locator('.sheet--share.is-open').count() == 0)
                if theme == 'day':
                    # 2. text route
                    pg.click('.today__actions .today__act[aria-label=Share]'); sheet_ready(pg)
                    pg.click('.share__btn >> nth=1'); pg.wait_for_timeout(300)
                    sh = pg.evaluate('window.__shared')
                    ok(f'{tt} Share as text sends the verse text with the site line', len(sh) == 2 and sh[1]['name'] is None and 'eobibles.com' in (sh[1]['text'] or '') and '\u2014' in (sh[1]['text'] or ''), str(sh[-1])[:160])
                    # 3. Escape closes and returns focus
                    pg.click('.today__actions .today__act[aria-label=Share]'); sheet_ready(pg)
                    pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
                    ok(f'{tt} Escape closes the sheet and focus returns to Share', pg.locator('.sheet--share.is-open').count() == 0 and pg.evaluate("document.activeElement.getAttribute('aria-label')") == 'Share')
                    # 4. Affirmation tab: a picture of the affirmation
                    pg.click('#tab-aff'); pg.wait_for_timeout(300)
                    pg.click('.today__actions .today__act[aria-label=Share]'); sheet_ready(pg)
                    d2 = pg.evaluate("(()=>{const i=document.querySelector('.share__img');return [i.naturalWidth,i.naturalHeight]})()")
                    ok(f'{tt} Home Affirmation: picture made, taller than a verse card (full text)', d2[0] == 1080 and d2[1] > dims[1], f'{d2} vs verse {dims}')
                    pg.click('.share__btn >> nth=0'); pg.wait_for_timeout(500)
                    sh = pg.evaluate('window.__shared')
                    ok(f'{tt} affirmation picture is shared as PNG', sh[-1]['type'] == 'image/png' and sh[-1]['head'] == PNG and sh[-1]['size'] > 20000, str(sh[-1])[:160])
                    # 5. Daily Word page
                    pg.goto(B + '#/daily'); pg.wait_for_selector('.dword__act[aria-label=Share]'); pg.wait_for_timeout(500)
                    pg.click('.dword__act[aria-label=Share]'); sheet_ready(pg)
                    d3 = pg.evaluate("(()=>{const i=document.querySelector('.share__img');return [i.naturalWidth,i.naturalHeight]})()")
                    ok(f'{tt} Daily Word: Share opens the same sheet with a picture', d3[0] == 1080 and d3[1] >= 1350, str(d3))
                    pg.click('.share__btn >> nth=0'); pg.wait_for_timeout(500)
                    sh = pg.evaluate('window.__shared')
                    ok(f'{tt} Daily Word picture is shared as PNG', sh[-1]['type'] == 'image/png' and sh[-1]['head'] == PNG, str(sh[-1])[:120])
                ok(f'{tt} no script errors', not errs, str(errs))
                ctx.close()
        # 6. browser that cannot share files: the picture is saved
        ctx = b.new_context(viewport={'width': 1440, 'height': 900}, locale='en-GB', service_workers='block', accept_downloads=True)
        ctx.add_init_script("try{delete navigator.share;Object.defineProperty(navigator,'canShare',{value:undefined})}catch(e){}")
        pg = ctx.new_page(); pg.goto(B + '#/daily'); pg.wait_for_selector('.dword__act[aria-label=Share]'); pg.wait_for_timeout(500)
        pg.click('.dword__act[aria-label=Share]'); sheet_ready(pg)
        with pg.expect_download() as dl:
            pg.click('.share__btn >> nth=0')
        ok('[desktop] without file sharing the picture downloads as a .png', dl.value.suggested_filename.endswith('.png'), dl.value.suggested_filename)
        ctx.close()
        # 7. very long verse and long affirmation render in full (height grows, still 1080 wide)
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='en-GB', service_workers='block')
        pg = ctx.new_page(); pg.goto(B); pg.wait_for_selector('.today')
        out = pg.evaluate("""async()=>{const m=await import('/js/affirmation-image.js');const long=('In the beginning was the Word, and the Word was with God, and the Word was God. ').repeat(5).trim();
          const r=async(b)=>{const bm=await createImageBitmap(b);return [bm.width,bm.height]};
          return {short:await r(await m.renderVerseCard({ref:'John 11:35',text:'Jesus wept.',abbr:'Webster'})),long:await r(await m.renderVerseCard({ref:'Esther 8:9',text:long,abbr:'Webster'}))}}""")
        ok('short verse card is 1080x1350', out['short'] == [1080, 1350], str(out))
        ok('very long verse card grows taller and keeps its width', out['long'][0] == 1080 and out['long'][1] > 1350, str(out))
        ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
