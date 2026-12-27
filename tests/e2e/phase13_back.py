"""Back returns from the Reader (and Compare) to the screen you came from.

Usage: python3 tests/e2e/phase13_back.py <repo-root>
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8384
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)
B = f'http://localhost:{PORT}/'
def strip(pg): return pg.locator('.backstrip__btn')
def txt(pg): return (strip(pg).inner_text().strip() if strip(pg).count() else '')
def title(pg): return pg.evaluate("document.getElementById('view-title').textContent")
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp, mob in (('phone', {'width': 390, 'height': 844}, True), ('small', {'width': 320, 'height': 640}, True), ('desktop', {'width': 1440, 'height': 900}, False)):
            t = f'[{label}]'
            ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale='en-GB', service_workers='block')
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            # 1. opened cold (deep link): nothing to go back to
            pg.goto(B + '#/read/webster/JHN/2'); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(500)
            ok(f'{t} deep link: no Back strip and no Back button at the end', strip(pg).count() == 0 and pg.locator('.backend__btn').count() == 0)
            # 2. Daily Word -> Read in context
            pg.goto(B + '#/daily'); pg.wait_for_selector('.dword__link'); pg.wait_for_timeout(500)
            pg.evaluate('window.scrollTo(0, 120)'); y0 = pg.evaluate('window.scrollY')
            pg.locator('.dword__link', has_text='Read in context').click(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(500)
            ok(f'{t} Daily Word -> Reader: strip says "Back to Daily Word"', txt(pg) == 'Back to Daily Word', txt(pg))
            bx = strip(pg).bounding_box()
            ok(f'{t} strip is at least 44 px tall and inside the screen', bx['height'] >= 43.5 and bx['x'] >= 0 and bx['x'] + bx['width'] <= vp['width'], str(bx))
            ok(f'{t} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
            # 3. chapter browsing does not add steps
            t0 = title(pg)
            for _ in range(3):
                pg.locator('.chapter-nav .btn').last.click(); pg.wait_for_timeout(450)
            ok(f'{t} three chapters on, the label is still "Back to Daily Word"', txt(pg) == 'Back to Daily Word' and title(pg) != t0, txt(pg) + ' / ' + t0 + ' -> ' + title(pg))
            # 4. a reload keeps it
            pg.reload(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(600)
            ok(f'{t} after a reload the strip is still there', txt(pg) == 'Back to Daily Word', txt(pg))
            # 5. the button at the end of the chapter
            end = pg.locator('.backend__btn')
            ok(f'{t} a Back button after the last verse, same label', end.count() == 1 and end.inner_text().strip() == 'Back to Daily Word')
            end.scroll_into_view_if_needed()
            eb = end.bounding_box()
            ok(f'{t} end button is at least 44 px and on screen', eb['height'] >= 43.5 and eb['x'] >= 0 and eb['x'] + eb['width'] <= vp['width'])
            end.click(); pg.wait_for_selector('.dword__link'); pg.wait_for_timeout(500)
            ok(f'{t} one tap returns to Daily Word (not Home)', title(pg) == 'Daily Word' or pg.evaluate("document.documentElement.dataset.view") == 'daily')
            ok(f'{t} Daily Word is back where it was scrolled', abs(pg.evaluate('window.scrollY') - y0) <= 6, f'{y0} -> {pg.evaluate("window.scrollY")}')
            ok(f'{t} nothing more to go back to afterwards', pg.evaluate("sessionStorage.getItem('eo.back.v1')") in ('[]', None))
            if label == 'phone':
                # 6. Search -> passage
                pg.click('#search-btn'); pg.wait_for_selector('#outlet input'); pg.fill('#outlet input', 'John 3:16'); pg.wait_for_timeout(500)
                pg.locator('.result').first.click(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(400)
                ok(f'{t} Search -> Reader: "Back to Search"', txt(pg) == 'Back to Search', txt(pg))
                strip(pg).click(); pg.wait_for_selector('#outlet input'); pg.wait_for_timeout(300)
                ok(f'{t} Back lands on Search again', pg.evaluate("document.documentElement.dataset.view") == 'search')
                # 7. Library -> book -> chapter
                pg.click('.nav__item[data-route="/library"]'); pg.wait_for_timeout(500)
                pg.locator('#outlet button, #outlet a').filter(has_text='Genesis').first.click(); pg.wait_for_timeout(500)
                pg.locator('#outlet button, #outlet a').filter(has_text='1').first.click(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(400)
                ok(f'{t} Library -> Reader: "Back to Library"', txt(pg).startswith('Back to ') and 'Library' in txt(pg) or txt(pg).startswith('Back to Genesis') or txt(pg).startswith('Back to Library'), txt(pg))
                # 8. a tab tap starts afresh
                pg.goto(B + '#/daily'); pg.wait_for_selector('.dword__link'); pg.wait_for_timeout(300)
                pg.locator('.dword__link', has_text='Read in context').click(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(300)
                pg.click('.nav__item[data-route="/library"]'); pg.wait_for_timeout(400)
                ok(f'{t} tapping a bottom tab starts afresh (stack cleared)', pg.evaluate("sessionStorage.getItem('eo.back.v1')") in ('[]', None))
                # 9. Reader -> Compare -> Back
                pg.goto(B + '#/daily'); pg.wait_for_selector('.dword__link'); pg.wait_for_timeout(300)
                pg.locator('.dword__link', has_text='Read in context').click(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(300)
                pg.evaluate("location.hash"); 
                v = pg.locator('.v[data-verse="16"]'); v.focus(); pg.keyboard.press('Enter'); pg.wait_for_selector('.sheet.is-open .extra')
                pg.locator('.sheet.is-open .extra', has_text='Compare').click(); pg.get_by_role('button', name='Open workspace').click(); pg.wait_for_selector('.cmpview .cmp'); pg.wait_for_timeout(500)
                ok(f'{t} Compare shows a Back strip naming the chapter', txt(pg).startswith('Back to ') and any(c.isdigit() for c in txt(pg)), txt(pg))
                strip(pg).click(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(400)
                ok(f'{t} Back from Compare returns to the Reader, still "Back to Daily Word"', pg.evaluate("document.documentElement.dataset.view") == 'read' and txt(pg) == 'Back to Daily Word', txt(pg))
                # keyboard
                strip(pg).focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
                ok(f'{t} the strip works from the keyboard', pg.evaluate("document.documentElement.dataset.view") == 'daily')
            ok(f'{t} no script errors', not errs, str(errs))
            ctx.close()
        # Home: continue reading, then Back returns to Home scrolled
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='en-GB', service_workers='block')
        pg = ctx.new_page()
        pg.goto(B + '#/read/webster/JHN/2'); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(500)
        pg.click('#brand-btn'); pg.wait_for_selector('.today, .today-bar'); pg.wait_for_timeout(600)
        pg.evaluate('window.scrollTo(0, 260)'); y0 = pg.evaluate('window.scrollY')
        pg.locator('#dashboard button, #dashboard a').filter(has_text='Continue reading').first.click(); pg.wait_for_selector('.reader__inner .v'); pg.wait_for_timeout(400)
        ok('[phone] Home -> Continue reading: "Back to Home"', txt(pg) == 'Back to Home', txt(pg))
        strip(pg).click(); pg.wait_for_selector('.today, .today-bar'); pg.wait_for_timeout(600)
        ok('[phone] Back returns to Home at the same scroll position', abs(pg.evaluate('window.scrollY') - y0) <= 8, f'{y0} -> {pg.evaluate("window.scrollY")}')
        ctx.close()
        b.close()
finally:
    srv.terminate()
print(f'{sum(res)}/{len(res)} passed')
sys.exit(0 if all(res) else 1)
