"""Long-form daily affirmation: day selection, rollover, time zones, fallback, page, archive.
Run from the repository root: python3 tests/e2e/affirmation_daily.py ."""
import sys, subprocess, time, json, datetime
from playwright.sync_api import sync_playwright
root = sys.argv[1]
srv = subprocess.Popen(['python3', '-m', 'http.server', '8321', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
res = []
def ok(n, c, x=''): res.append(c); print('PASS' if c else 'FAIL', n, x)
B = 'http://localhost:8321/'
data = json.load(open(f'{root}/data/daily-affirmations.json', encoding='utf8'))
E = data['entries']; ANCHOR = datetime.date.fromisoformat(data['anchor']); N = len(E)
SEED = "try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}"
def day(i): return ANCHOR + datetime.timedelta(days=i)
def at(d, h=10, mi=0): return datetime.datetime(d.year, d.month, d.day, h, mi)
def tab_text(pg):
  pg.click('#tab-aff'); pg.wait_for_timeout(150)
  return pg.evaluate("document.querySelector('.today__panel').innerText")
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(when, tz='Europe/London', w=390, h=844):
      ctx = b.new_context(viewport={'width': w, 'height': h}, locale='en-GB', timezone_id=tz, service_workers='block')
      ctx.add_init_script(SEED)
      pg = ctx.new_page(); pg.clock.install(time=when); return ctx, pg

    # 1. every written day shows its own entry on the card, with title, excerpt and a link to the full page
    for i in range(min(N, 3)):
      ctx, pg = page(at(day(i)))
      pg.goto(B); pg.wait_for_selector('.today'); t = tab_text(pg)
      ok(f'day {i+1}: card shows its title', E[i]['title'] in t)
      ok(f'day {i+1}: card has "Read full affirmation"', 'Read full affirmation' in t)
      ok(f'day {i+1}: card shows an excerpt, not the whole text', 0 < len(t) < len(E[i]['text']) * 0.6)
      ctx.close()

    # 2. the full page: untruncated text, references, actions, no date anywhere
    ctx, pg = page(at(day(0))); pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page__text')
    shown = pg.inner_text('.aff-page__text')
    ok('page: full text, not truncated', shown.strip() == E[0]['text'].strip())
    ok('page: title is the h1', pg.inner_text('h1.aff-page__title') == E[0]['title'])
    ok('page: scripture references listed', pg.locator('.aff-refs li').count() == len(E[0]['refs']))
    ok('page: Copy and Share present', pg.get_by_role('button', name='Copy', exact=True).count() == 1 and pg.get_by_role('button', name='Share', exact=True).count() == 1)
    page_text = pg.inner_text('.aff-page')
    ok('page: no calendar date shown', not any(m in page_text for m in ('December', 'January', '2026', '2027')))
    ok('page: no previous entry on day 1', pg.locator('.aff-nav__btn').count() == 0 and pg.locator('.aff-archive').count() == 0)
    ok('page: text is at least 19px', float(pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.aff-page__text')).fontSize)")) >= 19)
    ok('page: no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    ctx.close()

    # 3. previous / return to today / archive / future is never exposed
    if N >= 3:
      ctx, pg = page(at(day(2))); pg.goto(B + '#/affirmation'); pg.wait_for_selector('.aff-page__text')
      ok('day 3 page shows entry 3', pg.inner_text('h1.aff-page__title') == E[2]['title'])
      pg.click('.aff-nav__btn:has-text("Previous affirmation")'); pg.wait_for_timeout(200)
      ok('Previous goes to entry 2', pg.inner_text('h1.aff-page__title') == E[1]['title'])
      ok('earlier entry is labelled as earlier', 'earlier affirmation' in pg.inner_text('.aff-page__label').lower())
      pg.click('.aff-nav__btn--today'); pg.wait_for_timeout(200)
      ok('Return to today works', pg.inner_text('h1.aff-page__title') == E[2]['title'])
      items = pg.locator('.aff-archive__item'); ok('archive lists earlier entries only', items.count() == 2 and items.nth(0).inner_text() == E[1]['title'])
      pg.goto(B + f'#/affirmation/{E[3]["n"] if N > 3 else 99}'); pg.wait_for_timeout(300)
      ok('a future entry redirects to today', pg.inner_text('h1.aff-page__title') == E[2]['title'])
      ctx.close()

    # 4. time zones: the same instant is a different local day
    inst = datetime.datetime(2026, 12, 25, 23, 30, tzinfo=datetime.timezone.utc)
    for tz, want in (('Pacific/Auckland', 1), ('America/Los_Angeles', 0), ('Europe/London', 0)):
      if N <= want: continue
      ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='en-GB', timezone_id=tz, service_workers='block'); ctx.add_init_script(SEED)
      pg = ctx.new_page(); pg.clock.install(time=inst); pg.goto(B); pg.wait_for_selector('.today')
      ok(f'time zone {tz}: entry {want+1}', E[want]['title'] in tab_text(pg)); ctx.close()

    # 5. midnight rollover while the app stays open
    if N >= 2:
      ctx, pg = page(at(day(0), 23, 59)); pg.goto(B); pg.wait_for_selector('.today')
      ok('before midnight: entry 1', E[0]['title'] in tab_text(pg))
      pg.clock.fast_forward(120000); pg.wait_for_timeout(500); pg.wait_for_selector('.today')
      ok('after midnight: card redraws to entry 2', E[1]['title'] in tab_text(pg))
      ctx.close()

    # 6. outside the written range: the short declaration, never a placeholder
    ctx, pg = page(at(day(-1))); pg.goto(B); pg.wait_for_selector('.today'); t = tab_text(pg)
    ok('before the programme: short declaration, no full-affirmation link', 'Read full affirmation' not in t and len(t) > 20)
    ctx.close()
    if N < data['required']:
      ctx, pg = page(at(day(N))); pg.goto(B); pg.wait_for_selector('.today'); t = tab_text(pg)
      ok('first day not yet written: short declaration, no link', 'Read full affirmation' not in t and len(t) > 20)
      pg.goto(B + '#/affirmation'); pg.wait_for_timeout(400)
      ok('first unwritten day: page says not available', 'not available yet' in pg.inner_text('#outlet, main, body'))
      ctx.close()
finally:
  srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED'); sys.exit(0 if all(res) else 1)
