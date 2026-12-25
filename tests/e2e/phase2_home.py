"""Phase 2 Home checks. Run from the repository root: python3 tests/e2e/phase2_home.py ."""
import sys, subprocess, time
from playwright.sync_api import sync_playwright
root = sys.argv[1]
srv = subprocess.Popen(['python3', '-m', 'http.server', '8316', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
res = []
def ok(n, c, x=''): res.append(c); print('PASS' if c else 'FAIL', n, x)
B = 'http://localhost:8316/'
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('day', 'sepia', 'night'):
      ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='en-GB', service_workers='block'); pg = ctx.new_page()
      pg.add_init_script("localStorage.setItem('eo.bible.v1.settings', JSON.stringify({theme:'%s'}))" % theme)
      pg.goto(B); pg.wait_for_selector('.today'); pg.wait_for_timeout(500)
      t = pg.evaluate("""()=>{const c=getComputedStyle(document.querySelector('.today'));
        return {img:c.backgroundImage,shadow:c.boxShadow,radius:c.borderRadius,border:c.borderTopColor}}""")
      ok(f'{theme}: Today card is flat (no gradient, no shadow)', t['img'] == 'none' and t['shadow'] == 'none', str(t))
      ok(f'{theme}: Today card radius is 12 px', t['radius'] == '12px', t['radius'])
      ok(f'{theme}: Today card has a gold hairline', t['border'] == 'rgb(179, 147, 73)', t['border'])
      navtop = pg.evaluate("document.querySelector('.nav').getBoundingClientRect().top")
      hero = pg.evaluate("document.querySelector('.dash-hero').getBoundingClientRect().bottom")
      ok(f'{theme}: Continue/Start reading is on the first screen', hero <= navtop, f'{hero} <= {navtop}')
      tst = pg.evaluate("document.querySelector('.testament').getBoundingClientRect().top")
      ok(f'{theme}: first testament entry starts on the first screen', tst < navtop - 40, f'{tst} < {navtop}')
      # copy unchanged: greeting, tabs, actions
      txt = pg.evaluate("document.querySelector('.today').innerText")
      for w in ('Good', 'Verse', 'Affirmation', 'Amen'):
        ok(f'{theme}: Today card still shows "{w}"', w in txt)
      before_tab = txt
      pg.click('.today__tab[aria-selected="false"]'); pg.wait_for_timeout(200)
      after_tab = pg.evaluate("document.querySelector('.today').innerText")
      # data-independent: the panel text changes and still offers a "Read <ref>" link
      ok(f'{theme}: Affirmation tab still switches', after_tab != before_tab and 'Read' in after_tab)
      ctx.close()
    b.close()
finally: srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED')
sys.exit(0 if all(res) else 1)
