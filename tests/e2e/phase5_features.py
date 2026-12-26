"""Phase 5 functional regression suite: every existing capability still works.

Usage: python3 tests/e2e/phase5_features.py <repo-root>
Drives the real app in Chromium (phone viewport) against a local static server.
Exercises: search (word + reference), reading, translation switch, bookmark /
highlight / note / favourite via the verse sheet and their Study lists, Compare
(5 translations), reading plans, settings persistence, keyboard operation and
visible focus, accessible names that contain their visible text, and a guard
that every module in app.js's static import graph has a modulepreload link.
"""
import re, sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8372
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)

URL = f'http://localhost:{PORT}/'
try:
    # ---- static guard: modulepreload covers the static import graph -------------
    seen, stack = set(), ['js/app.js']
    while stack:
        f = stack.pop()
        if f in seen: continue
        seen.add(f)
        src = (root / f).read_text()
        for m in re.finditer(r"""(?:import|export)[^'"`;]*?from\s*['"](\./[^'"]+)['"]|import\s*['"](\./[^'"]+)['"]""", src):
            stack.append('js/' + (m.group(1) or m.group(2))[2:])
    html = (root / 'index.html').read_text()
    pre = set(re.findall(r'rel="modulepreload"\s+href="([^"]+)"', html))
    missing = sorted(seen - pre)
    ok('every module in the static import graph has a modulepreload link', not missing,
       f'({len(seen)} modules) missing={missing}')
    dyn = [f for f in seen if re.search(r'\bimport\(', (root / f).read_text())]
    ok('no dynamic import() the preload list would need to cover', not dyn, str(dyn))

    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='en-GB')
        ctx.add_init_script("try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}")
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
        go = lambda h: (pg.goto(URL + h), pg.wait_for_timeout(500))

        # ---- search ----------------------------------------------------------------
        go('#/search'); pg.wait_for_selector('input[type=search]')
        pg.fill('input[type=search]', 'love'); pg.keyboard.press('Enter'); pg.wait_for_selector('.result', timeout=8000)
        n = pg.locator('.result').count()
        ok('search "love" returns results', n >= 5, f'({n})')
        ok('search result shows a reference and text', re.match(r'.+ \d+:\d+', pg.locator('.result__ref').first.inner_text()) is not None)
        pg.fill('input[type=search]', 'John 3:16'); pg.keyboard.press('Enter'); pg.wait_for_selector('.result', timeout=8000)
        ok('reference lookup offers "Go to passage"', 'john 3:16' in pg.locator('.result__ref').first.inner_text().lower())
        pg.locator('.result').first.click(); pg.wait_for_selector('.v', timeout=8000)
        ok('reference result opens John 3', '#/read/' in pg.url and '/JHN/3' in pg.url, pg.url.split('#')[1])

        # ---- reader: verses, names, keyboard ---------------------------------------
        go('#/read/webster/JHN/3'); pg.wait_for_selector('.v')
        ok('John 3 has 36 verses', pg.locator('.v').count() == 36, str(pg.locator('.v').count()))
        ok('verse 16 text intact', 'For God so loved the world' in pg.locator('.v[data-verse="16"]').inner_text())
        ok('verses are named by their visible text (number first)', re.match(r'^1\s', pg.locator('.v').first.inner_text()) is not None)
        ok('verse hint is attached as a description',
           pg.locator('.v').first.get_attribute('aria-describedby') == 'verse-actions-hint'
           and pg.locator('#verse-actions-hint').inner_text() == 'Opens verse actions.')
        ok('no verse keeps an aria-label that hides its text', pg.locator('.v[aria-label]').count() == 0)

        # keyboard opens the sheet; focus is visible; Escape closes
        v16 = pg.locator('.v[data-verse="16"]'); v16.focus(); pg.keyboard.press('Enter')
        pg.wait_for_selector('.sheet.is-open', timeout=4000)
        ok('Enter on a verse opens the verse sheet', pg.locator('.sheet__ref').inner_text().lower().startswith('john 3:16'))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        ok('Escape closes the verse sheet', pg.locator('.sheet.is-open').count() == 0)

        # ---- bookmark, highlight, note, favourite -----------------------------------
        def open_sheet(v):
            # The app's gesture is press-and-hold (a tap only teaches it); hold with the mouse.
            loc = pg.locator(f'.v[data-verse="{v}"]'); loc.scroll_into_view_if_needed()
            bx = loc.bounding_box(); pg.mouse.move(bx['x'] + 40, bx['y'] + bx['height'] / 2)
            pg.mouse.down(); pg.wait_for_timeout(900); pg.mouse.up()
            pg.wait_for_selector('.sheet.is-open', timeout=4000)
        open_sheet(16); pg.locator('.act', has_text='Bookmark').click(); pg.wait_for_timeout(200)
        ok('bookmark sets aria-pressed and marks the verse', pg.locator('.act', has_text='Bookmark').get_attribute('aria-pressed') == 'true'
           and pg.locator('.v[data-verse="16"]').get_attribute('data-bm') == '1')
        pg.locator('.act', has_text='Highlight').click(); pg.wait_for_timeout(100)
        pg.locator('.swatch').first.click(); pg.wait_for_timeout(200)
        ok('highlight colour applies to the verse', bool(pg.locator('.v[data-verse="16"]').get_attribute('data-hl')))
        pg.locator('.act', has_text='Favourite').click(); pg.wait_for_timeout(200)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        open_sheet(17); pg.locator('.act', has_text='Note').click(); pg.wait_for_selector('.note-input')
        pg.fill('.note-input', 'Phase 5 regression note'); pg.get_by_role('button', name='Save note').click(); pg.wait_for_timeout(300)
        ok('note marks the verse', pg.locator('.v[data-verse="17"]').get_attribute('data-note') == '1')

        for tab, needle in [('bookmarks', 'John 3:16'), ('highlights', 'John 3:16'), ('notes', 'Phase 5 regression note'), ('favourites', 'John 3:16')]:
            go(f'#/study?tab={tab}'); pg.wait_for_timeout(400)
            ok(f'Study → {tab} lists the saved item', needle.lower() in pg.locator('.view').inner_text().lower(), needle)
        go('#/study'); pg.wait_for_selector('.goto-trigger')
        ok('Study go-to trigger is named by its visible text',
           'Go to book' in pg.locator('.goto-trigger').inner_text() and pg.locator('.goto-trigger').get_attribute('aria-label') is None)

        # ---- compare: five translations ---------------------------------------------
        go('#/read/webster/JHN/3'); pg.wait_for_selector('.v'); open_sheet(16)
        pg.locator('.extra, .sheet__extras button', has_text='Compare').first.click()
        pg.wait_for_selector('.compare-item', timeout=8000)
        ok('Compare shows 5 translations', pg.locator('.compare-item').count() == 5, str(pg.locator('.compare-item').count()))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

        # ---- translation switch keeps place ------------------------------------------
        go('#/read/asv/JHN/3'); pg.wait_for_selector('.v')
        ok('ASV renders John 3 with 36 verses', pg.locator('.v').count() == 36)
        ok('translation button has a descriptive name', 'Change translation' in (pg.locator('.topbar button[aria-label*="Change translation"]').first.get_attribute('aria-label') or ''))

        # ---- library names contain their visible text --------------------------------
        go('#/library'); pg.wait_for_selector('.lib-test')
        bad = pg.evaluate("""() => [...document.querySelectorAll('button,a,[role=button]')].filter(e => {
            const l = (e.getAttribute('aria-label')||'').trim().toLowerCase(); if (!l) return false;
            const t = (e.innerText||'').trim().toLowerCase().replace(/\\s+/g,' ');
            return t && !l.replace(/\\s+/g,' ').includes(t);
        }).map(e => e.getAttribute('aria-label'))""")
        ok('library: no label that omits visible text', not bad, str(bad[:3]))
        go('#/library/OT'); pg.wait_for_selector('.book-row')
        ok('book rows read "Genesis GEN 50 chapters"', pg.locator('.book-row').first.inner_text().split() in (['Genesis', 'GEN', '50', 'chapters'], ['Genesis', '50', 'chapters']) or
           re.sub(r'\s+', ' ', pg.locator('.book-row').first.evaluate("e=>e.textContent")).strip() .startswith('Genesis GEN 50'))
        pg.locator('.book-row').first.click(); pg.wait_for_selector('.book-link')
        ok('book link reads its own visible text', pg.locator('.book-link').get_attribute('aria-label') is None)

        # ---- reading plan -------------------------------------------------------------
        go('#/plans'); pg.wait_for_selector('.btn', timeout=5000)
        pg.get_by_role('button', name='Start').first.click(); pg.wait_for_timeout(400)
        ok('starting a plan shows Day 1', re.search(r'Day 1 of \d+', pg.locator('.view').inner_text()) is not None)
        pg.get_by_role('button', name=re.compile('Mark today')).click(); pg.wait_for_timeout(300)
        stored = pg.evaluate("Object.entries(localStorage).filter(([k])=>k.toLowerCase().includes('readingplan')).map(([k,v])=>v).join('|')")
        ok('marking today done is recorded and the plan advances to Day 2',
           re.search(r'completedDays"?\s*:\s*\[\s*0', stored) is not None and re.search(r'Day 2 of \d+', pg.locator('.view').inner_text()) is not None, stored[:80])

        # ---- settings persist across a reload -----------------------------------------
        go('#/settings'); pg.wait_for_selector('select[aria-label="Theme"]')
        pg.select_option('select[aria-label="Theme"]', 'night')
        pg.locator('input[aria-label="Text size"]').evaluate("e=>{e.value=24;e.dispatchEvent(new Event('input',{bubbles:true}))}")
        pg.wait_for_timeout(300)
        pg.reload(); pg.wait_for_timeout(700)
        ok('theme persists', pg.evaluate("document.documentElement.dataset.theme") == 'night')
        stored = pg.evaluate("localStorage.getItem('eo.bible.v1.settings')") or ''
        ok('text size persists in storage', '"textSize":24' in stored.replace(' ', ''), stored[:80])
        go('#/read/webster/JHN/3'); pg.wait_for_selector('.v')
        ok('reader applies the saved text size', pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.scripture')).fontSize)") >= 23)

        # ---- keyboard: every control reachable and focus visible ------------------------
        go('#/'); pg.wait_for_selector('.today')
        seen_focus = 0; invisible = []
        for _ in range(14):
            pg.keyboard.press('Tab')
            r = pg.evaluate("""() => { const e = document.activeElement; if (!e || e === document.body) return null;
                const s = getComputedStyle(e); const w = parseFloat(s.outlineWidth)||0;
                return {tag: e.tagName, ol: s.outlineStyle !== 'none' && w >= 2, sh: s.boxShadow !== 'none', name: (e.getAttribute('aria-label')||e.innerText||'').slice(0,30)} }""")
            if r:
                seen_focus += 1
                if not (r['ol'] or r['sh']): invisible.append(r['name'])
        ok('keyboard Tab reaches controls on Home', seen_focus >= 8, str(seen_focus))
        ok('every focused control shows a visible focus indicator', not invisible, str(invisible))

        # ---- target size (WCAG 2.5.8 / 44 px design rule) ---------------------------------
        for route in ['#/', '#/library', '#/read/webster/JHN/3', '#/study', '#/settings']:
            go(route); pg.wait_for_timeout(300)
            small = pg.evaluate("""() => [...document.querySelectorAll('button,a[href],[role=button],input,select')].filter(e => {
                const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false;
                if (e.closest('.sr-only') || getComputedStyle(e).visibility === 'hidden') return false;
                if (e.matches('.v') || e.closest('.scripture')) return false;      // in-text verse targets
                return r.width < 24 || r.height < 24 }).map(e => (e.getAttribute('aria-label')||e.innerText||e.className).slice(0,30))""")
            ok(f'{route}: no target under 24x24 px (WCAG 2.5.8)', not small, str(small[:4]))

        # ---- greeting at 200% text on the smallest phone, whatever the time of day ------------
        small = b.new_context(viewport={'width': 320, 'height': 800}, service_workers='block', locale='en-GB')
        small.add_init_script("try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}")
        sp = small.new_page(); sp.goto(URL + 'index.html'); sp.wait_for_selector('.today__greeting')
        sp.evaluate("document.documentElement.style.fontSize='200%'")
        sp.evaluate("document.querySelector('.today__greeting').textContent='Good afternoon.'")   # the longest greeting
        sp.wait_for_timeout(300)
        g = sp.evaluate("(()=>{const g=document.querySelector('.today__greeting').getBoundingClientRect(),c=document.querySelector('.today').getBoundingClientRect();return [g.right,c.right,document.documentElement.scrollWidth,innerWidth]})()")
        ok('longest greeting stays inside the Today card at 200% text, 320 px', g[0] <= g[1] + 0.5 and g[2] <= g[3], str(g))
        small.close()

        # ---- desktop: the side rail is a vertical, labelled list that starts under the top bar ----
        dk = b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block')
        dk.add_init_script("try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}")
        dp = dk.new_page(); dp.goto(URL + '#/library'); dp.wait_for_selector('.nav__item'); dp.wait_for_timeout(500)
        rail = dp.evaluate("""()=>{const n=document.querySelector('.nav'),t=document.querySelector('.topbar').getBoundingClientRect();
            const it=[...document.querySelectorAll('.nav__item')].map(e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,txt:e.innerText.trim(),clip:e.scrollWidth>e.clientWidth+1}});
            return {cols:getComputedStyle(n).gridTemplateColumns.split(' ').length, gap:Math.abs(n.getBoundingClientRect().top-t.bottom), it}}""")
        ok('desktop rail is one column of full-width items', rail['cols'] == 1 and len({round(i['l']) for i in rail['it']}) == 1 and all(i['w'] > 150 for i in rail['it']), str(rail['cols']))
        ok('desktop rail items are stacked and show their labels', all(b2['t'] > a['t'] for a, b2 in zip(rail['it'], rail['it'][1:])) and all(i['txt'] and not i['clip'] for i in rail['it']))
        ok('desktop rail starts exactly under the top bar', rail['gap'] <= 1, str(rail['gap']))
        dp.goto(URL + '#/read/webster/JHN/3'); dp.wait_for_selector('.v')
        ok('Scripture container holds only verse text (no screen-reader hint inside it)',
           'Opens verse actions' not in dp.evaluate("document.querySelector('.scripture').textContent")
           and dp.locator('#verse-actions-hint').count() == 1)
        dk.close()

        ok('no console or page errors in the whole run', not errs, str(errs[:3]))
        b.close()
finally:
    srv.kill()
print('ALL PASS' if all(res) else f'FAILED {res.count(False)} of {len(res)}')
sys.exit(0 if all(res) else 1)
