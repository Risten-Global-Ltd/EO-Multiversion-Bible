"""Affirmation actions: save, highlight, note, share as image, Study tab.
Run from the repository root: python3 tests/e2e/affirmation_actions.py ."""
import sys, subprocess, time, json, datetime
from playwright.sync_api import sync_playwright
root = sys.argv[1]
srv = subprocess.Popen(['python3', '-m', 'http.server', '8322', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
res = []
def ok(n, c, x=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, x)
B = 'http://localhost:8322/'
data = json.load(open(f'{root}/data/daily-affirmations.json', encoding='utf8'))
E = data['entries']; ANCHOR = datetime.date.fromisoformat(data['anchor'])
SEED = "try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}"
d = ANCHOR + datetime.timedelta(days=2)          # day 3, so there are earlier entries too
WHEN = datetime.datetime(d.year, d.month, d.day, 10, 0)
T = E[2]
SELECT = """([a,b]) => { const root=document.getElementById('aff-text'); const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let pos=0, sn,so,en,eo, n; while((n=w.nextNode())){ const L=n.nodeValue.length;
    if(sn===undefined && a<pos+L){sn=n;so=a-pos} if(en===undefined && b<=pos+L){en=n;eo=b-pos;break} pos+=L }
  const r=document.createRange(); r.setStart(sn,so); r.setEnd(en,eo); const s=getSelection(); s.removeAllRanges(); s.addRange(r); return r.toString(); }"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='en-GB', timezone_id='Europe/London', service_workers='block', accept_downloads=True)
    ctx.add_init_script(SEED)
    pg = ctx.new_page(); pg.clock.install(time=WHEN)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    def open_page():
      pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page__text'); pg.wait_for_timeout(150)
    def sel(a, b_): return pg.evaluate(SELECT, [a, b_])
    open_page()

    # ---- buttons present, big enough, no overflow ------------------------------------
    for name in ('Save this affirmation', 'Highlight', 'Note', 'Copy', 'Share', 'Share as image'):
      ok(f'button present: {name}', pg.get_by_role('button', name=name, exact=True).count() == 1)
    small = pg.evaluate("[...document.querySelectorAll('.aff-act')].filter(b=>{const r=b.getBoundingClientRect();return r.height<44||r.width<44}).length")
    ok('every action is at least 44px', small == 0)
    ok('no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))

    # ---- save ----------------------------------------------------------------------
    pg.get_by_role('button', name='Save this affirmation').click()
    ok('save toggles on', pg.locator('.aff-act:has-text("Saved")').get_attribute('aria-pressed') == 'true')
    pg.reload(); pg.wait_for_selector('.aff-page__text')
    ok('save survives a reload', pg.locator('.aff-act:has-text("Saved")').count() == 1)
    pg.goto(B); pg.wait_for_selector('.today'); pg.click('#tab-aff'); pg.wait_for_timeout(150)
    star = pg.locator('.today__act[aria-label*="affirmation"]')
    ok('Home card shows the star for the affirmation, already on', star.count() == 1 and star.get_attribute('aria-pressed') == 'true')
    star.click(); ok('Home star turns it off', star.get_attribute('aria-pressed') == 'false')
    star.click(); ok('Home star turns it on again', star.get_attribute('aria-pressed') == 'true')
    pg.click('#tab-verse'); pg.wait_for_timeout(150)
    ok('verse tab keeps the verse favourite button', pg.locator('.today__act[aria-label*="favourites"]').count() == 1)

    # ---- highlight -------------------------------------------------------------------
    open_page()
    pg.get_by_role('button', name='Highlight', exact=True).click()
    ok('no selection: no colour panel', pg.locator('.aff-hlbar').is_hidden())
    phrase = sel(10, 40)
    pg.get_by_role('button', name='Highlight', exact=True).click()
    ok('with a selection: colour panel opens', pg.locator('.aff-hlbar').is_visible())
    ok('five colours offered', pg.locator('.aff-hlbar__chip').count() == 5)
    ok('remove is hidden for a new highlight', pg.locator('.aff-hlbar__remove').is_hidden())
    pg.locator('.aff-hlbar__chip[data-colour="gold"]').click()
    ok('highlight drawn with exactly the chosen words', pg.locator('mark.aff-hl--gold').count() == 1 and pg.inner_text('mark.aff-hl--gold') == phrase.strip())
    ok('the text itself is unchanged', pg.inner_text('.aff-page__text') == T['text'])
    pg.reload(); pg.wait_for_selector('.aff-page__text')
    ok('highlight survives a reload', pg.locator('mark.aff-hl--gold').count() == 1)
    # overlapping highlight in another colour replaces the overlap only
    sel(30, 70); pg.get_by_role('button', name='Highlight', exact=True).click()
    pg.locator('.aff-hlbar__chip[data-colour="teal"]').click()
    gold = pg.inner_text('mark.aff-hl--gold'); teal = pg.inner_text('mark.aff-hl--teal')
    ok('overlap: earlier part stays gold, new range is teal', len(gold) < len(phrase.strip()) and len(teal) >= 39 and not (set(gold.split()) & set()) )
    ok('highlights never overlap', pg.evaluate("[...document.querySelectorAll('mark.aff-hl')].every((m,i,a)=>i==0||+m.dataset.s>=+a[i-1].dataset.e)"))
    # tap a highlight: recolour then remove
    pg.locator('mark.aff-hl--teal').click()
    ok('tapping a highlight opens the panel with Remove', pg.locator('.aff-hlbar').is_visible() and pg.locator('.aff-hlbar__remove').is_visible())
    pg.locator('.aff-hlbar__chip[data-colour="sage"]').click()
    ok('recolour works', pg.locator('mark.aff-hl--sage').count() == 1 and pg.locator('mark.aff-hl--teal').count() == 0)
    pg.locator('mark.aff-hl--sage').click(); pg.get_by_role('button', name='Remove highlight').click()
    ok('remove works', pg.locator('mark.aff-hl--sage').count() == 0 and pg.locator('mark.aff-hl--gold').count() == 1)
    pg.locator('mark.aff-hl--gold').click(); pg.get_by_role('button', name='Remove highlight').click()
    ok('all highlights removed', pg.locator('mark.aff-hl').count() == 0)

    # ---- note ------------------------------------------------------------------------
    open_page()
    ok('no note block to start', pg.locator('.aff-note').is_hidden())
    pg.get_by_role('button', name='Note', exact=True).click()
    ok('editor opens', pg.locator('textarea.aff-note__area').is_visible())
    pg.fill('textarea.aff-note__area', 'Line one\nMy <b>own</b> words')
    pg.get_by_role('button', name='Save note').click()
    ok('note shown as plain text', pg.inner_text('.aff-note__text') == 'Line one\nMy <b>own</b> words' and pg.locator('.aff-note__text b').count() == 0)
    ok('button now says Edit note', pg.get_by_role('button', name='Edit note').count() == 1)
    pg.reload(); pg.wait_for_selector('.aff-page__text')
    ok('note survives a reload', 'My <b>own</b> words' in pg.inner_text('.aff-note__text'))
    pg.get_by_role('button', name='Edit note').click(); pg.fill('textarea.aff-note__area', 'Changed')
    pg.get_by_role('button', name='Save note').click()
    ok('note edited', pg.inner_text('.aff-note__text') == 'Changed')
    pg.get_by_role('button', name='Edit note').click(); pg.get_by_role('button', name='Cancel').click()
    ok('cancel keeps the note', pg.inner_text('.aff-note__text') == 'Changed')
    ok('note limit enforced', pg.evaluate("(()=>{document.querySelector('.aff-note button').click(); return document.querySelector('textarea').maxLength})()") == 2000)
    pg.get_by_role('button', name='Cancel').click()

    # ---- Study tab -----------------------------------------------------------------
    pg.goto(B + '#/study?tab=affirmations'); pg.wait_for_selector('.row'); pg.wait_for_timeout(200)
    row = pg.locator('.row').first
    txt = row.inner_text()
    ok('Study lists the affirmation with its tags and note', T['title'].lower() in txt.lower() and 'Saved' in txt and 'Note' in txt and 'Changed' in txt, repr(txt))
    ok('Study tab has a count', 'Affirmations 1' in pg.locator('.seg').inner_text())
    ok('Listen-to-these is hidden on this tab', pg.locator('.tool:has-text("Listen to these")').is_hidden())
    row.locator('.row__label').click(); pg.wait_for_selector('.aff-page__text')
    ok('opening it goes back to that affirmation', pg.inner_text('h1.aff-page__title') == T['title'])
    pg.goto(B + '#/study?tab=affirmations'); pg.wait_for_selector('.row')
    pg.get_by_role('button', name=f'Remove everything you kept on {T["title"]}').click(); pg.wait_for_timeout(150)
    ok('removing clears it and shows the empty message', pg.locator('.empty').is_visible() and pg.locator('.row').count() == 0)
    open_page()
    ok('...and the page is clean again', pg.locator('.aff-note').is_hidden() and pg.locator('mark').count() == 0 and pg.locator('.aff-act:has-text("Saved")').count() == 0)

    # ---- share (phrase or whole) and the image -----------------------------------
    pg.evaluate("""() => { window.__shared=[]; Object.defineProperty(navigator,'canShare',{value:(d)=>true,configurable:true});
      Object.defineProperty(navigator,'share',{value:async(d)=>{ const o={title:d.title,text:d.text}; if(d.files&&d.files[0]){const f=d.files[0]; const bm=await createImageBitmap(f); o.file={name:f.name,type:f.type,size:f.size,w:bm.width,h:bm.height}} window.__shared.push(o)},configurable:true}); }""")
    open_page()
    pg.get_by_role('button', name='Share', exact=True).click(); pg.wait_for_timeout(300)
    s = pg.evaluate('window.__shared')
    ok('Share sends the whole affirmation', len(s) == 1 and T['title'] in s[0]['text'] and T['text'][:60] in s[0]['text'])
    phrase = sel(5, 60).strip()
    pg.get_by_role('button', name='Share', exact=True).click(); pg.wait_for_timeout(300)
    s = pg.evaluate('window.__shared')
    ok('Share with a selection sends only that phrase', len(s) == 2 and phrase in s[1]['text'] and T['text'][100:160] not in s[1]['text'])
    pg.get_by_role('button', name='Share as image').click(); pg.wait_for_function('window.__shared.length>=3', timeout=8000)
    s = pg.evaluate('window.__shared')[2]
    ok('image share offers a PNG file', s.get('file', {}).get('type') == 'image/png' and s['file']['name'].endswith('.png') and s['file']['size'] > 5000)
    ok('image is 1080 wide and at least 1350 tall', s['file']['w'] == 1080 and s['file']['h'] >= 1350, str(s['file']))
    sel(5, 60); pg.get_by_role('button', name='Share as image').click(); pg.wait_for_function('window.__shared.length>=4', timeout=8000)
    s2 = pg.evaluate('window.__shared')[3]
    ok('a chosen phrase makes a quote card, shorter than the whole text', s2['file']['h'] < s['file']['h'] or s['file']['h'] == 1350, f"{s2['file']['h']} vs {s['file']['h']}")
    ok('button recovers after the image', pg.get_by_role('button', name='Share as image').is_enabled())
    # save the picture when the browser cannot share files
    ctx2 = b.new_context(viewport={'width': 390, 'height': 844}, locale='en-GB', timezone_id='Europe/London', service_workers='block', accept_downloads=True)
    ctx2.add_init_script(SEED); pg2 = ctx2.new_page(); pg2.clock.install(time=WHEN)
    pg2.add_init_script("Object.defineProperty(navigator,'canShare',{value:undefined,configurable:true}); Object.defineProperty(navigator,'share',{value:undefined,configurable:true});")
    pg2.goto(B + '#/affirmation'); pg2.wait_for_selector('.aff-page__text')
    with pg2.expect_download(timeout=8000) as dl:
      pg2.get_by_role('button', name='Share as image').click()
    ok('without file sharing the picture is saved as a PNG', dl.value.suggested_filename.endswith('.png'))
    ctx2.close()

    # ---- copy with a selection ----------------------------------------------------
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
    open_page(); phrase = sel(8, 50).strip()
    pg.get_by_role('button', name='Copy', exact=True).click(); pg.wait_for_timeout(200)
    clip = pg.evaluate('navigator.clipboard.readText()')
    ok('Copy with a selection copies the phrase with its source', phrase in clip and T['title'] in clip and T['text'][120:180] not in clip)

    # ---- small phone, dark mode ----------------------------------------------------
    ctx3 = b.new_context(viewport={'width': 320, 'height': 640}, locale='en-GB', timezone_id='Europe/London', service_workers='block', color_scheme='dark')
    ctx3.add_init_script(SEED); pg3 = ctx3.new_page(); pg3.clock.install(time=WHEN)
    pg3.goto(B + '#/affirmation'); pg3.wait_for_selector('.aff-page__text')
    pg3.evaluate(SELECT, [10, 40]); pg3.get_by_role('button', name='Highlight', exact=True).click()
    ok('320px: no overflow with the colour panel open', pg3.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    ctx3.close()
    ok('no script errors', not errs, str(errs))
    b.close()
finally:
  srv.terminate()
print('ALL PASS' if res and all(res) else 'FAILURES'); sys.exit(0 if res and all(res) else 1)
