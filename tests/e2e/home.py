import sys, subprocess, time, re
from playwright.sync_api import sync_playwright
root=sys.argv[1]; out=sys.argv[2]
srv=subprocess.Popen(['python3','-m','http.server','8301','--directory',root],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
res=[]
def ok(n,c,x=''): res.append(c); print('PASS' if c else 'FAIL',n,x)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,locale='en-GB')
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'favicon' not in m.text else None)
    pg.goto('http://localhost:8301/'); pg.wait_for_selector('.today',timeout=8000); pg.wait_for_timeout(600)
    ok('no blocking gate in DOM', pg.locator('.gate').count()==0)
    ok('app is not inert', pg.evaluate("!document.querySelector('.app').inert"))
    ok('body scroll not locked', pg.evaluate("document.body.style.overflow!=='hidden'"))
    ok('greeting present', re.match(r'Good (morning|afternoon|evening)\.',pg.locator('.today__greeting').inner_text()) is not None, pg.locator('.today__greeting').inner_text())
    ok('date has ordinal', re.search(r'\d(st|nd|rd|th) ',pg.locator('.today__date').inner_text()) is not None, pg.locator('.today__date').inner_text())
    ok('verse shown without [brackets]', '[' not in pg.locator('.today__text').inner_text() and len(pg.locator('.today__text').inner_text())>20)
    pg.screenshot(path=f'{out}/home-day-verse.png')
    pg.click('#tab-aff'); pg.wait_for_timeout(200)
    ok('affirmation tab shows text', len(pg.locator('.today__text--aff').inner_text())>150)
    ok('Save hidden on affirmation tab', pg.locator('.today__act[aria-label*="favourites"]').is_hidden())
    pg.screenshot(path=f'{out}/home-day-aff.png')
    pg.click('#tab-verse'); pg.wait_for_timeout(100)
    pg.click('#amen-btn'); pg.wait_for_timeout(200)
    ok('Amen records done', pg.get_attribute('#amen-btn','aria-pressed')=='true')
    ok('Amen persisted', pg.evaluate("localStorage.length>0 && Object.keys(localStorage).some(k=>/dailyVerseSeen/.test(k)||/dailyVerseSeen/.test(localStorage.getItem(k)))"))
    # nav
    items=pg.locator('.nav__item:visible'); ok('5 visible nav items', items.count()==5, str(items.count()))
    ok('Today highlighted', pg.locator('.nav__item[aria-current=page]').inner_text().strip()=='Home')
    ok('gear visible in topbar', pg.locator('#settings-btn').is_visible())
    pg.click('.nav__item[data-route="/daily"]'); pg.wait_for_timeout(600)
    ok('Daily Word tab highlighted', pg.locator('.nav__item[aria-current=page]').inner_text().strip()=='Daily Word')
    pg.click('.nav__item[data-route="/audio"]'); pg.wait_for_timeout(600)
    ok('Audio tab highlighted', pg.locator('.nav__item[aria-current=page]').inner_text().strip()=='Audio')
    pg.click('.nav__item[data-route="/"]'); pg.wait_for_timeout(600)
    pg.get_by_role('button', name='Reading plans').click(); pg.wait_for_timeout(600)
    ok('plans reachable from Home on a phone', 'plans' in pg.url)
    pg.screenshot(path=f'{out}/plans.png')
    pg.click('#settings-btn'); pg.wait_for_timeout(600)
    ok('gear opens settings', 'settings' in pg.url)
    pg.click('.nav__item[data-route="/library"]'); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{out}/library.png')
    pg.goto('http://localhost:8301/#/read/webster/PSA/23'); pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{out}/reader.png')
    pg.goto('http://localhost:8301/#/'); pg.wait_for_timeout(800)
    # scroll to bottom: last content not hidden by nav
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{out}/home-bottom.png')
    # night
    pg.evaluate("document.documentElement.dataset.theme='night'"); pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{out}/home-night.png')
    ok('no js errors', not errs, str(errs[:3]))
    # desktop
    ctx2=b.new_context(viewport={'width':1280,'height':800},device_scale_factor=1,locale='en-GB'); d=ctx2.new_page()
    d.goto('http://localhost:8301/'); d.wait_for_selector('.today',timeout=8000); d.wait_for_timeout(600)
    ok('desktop: 9 rail items incl Search, Plans, Study, Settings', d.locator('.nav__item:visible').count()==9, str(d.locator('.nav__item:visible').count()))
    ok('desktop: topbar gear hidden', d.locator('#settings-btn').is_hidden())
    d.screenshot(path=f'{out}/desktop.png')
    b.close()
finally:
  srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED')
