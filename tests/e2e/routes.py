import sys, subprocess, time
from playwright.sync_api import sync_playwright
root=sys.argv[1]
srv=subprocess.Popen(['python3','-m','http.server','8302','--directory',root],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
res=[]
def ok(n,c,x=''): res.append(c); print('PASS' if c else 'FAIL',n,x)
B='http://localhost:8302/'
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); 
    for name,vp in (('phone',{'width':390,'height':844}),('desktop',{'width':1280,'height':800})):
      ctx=b.new_context(viewport=vp,locale='en-GB',service_workers='block'); pg=ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e:errs.append(str(e)))
      pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'favicon' not in m.text else None)
      pg.goto(B); pg.wait_for_selector('.today')
      t=pg.locator('.today__text').inner_text()
      ok(f'{name}: verse has no psalm heading', not t.lstrip('“"').startswith(('To the chief','A Psalm','A Song')), t[:50])
      for route,sel in (('#/library','.view'),('#/search','input[type=search], input'),('#/study','.view'),('#/plans','.view'),('#/settings','.view'),('#/read/webster/JHN/3','.verse, [data-verse], .reader, .view')):
        pg.goto(B+route); pg.wait_for_timeout(700)
        ok(f'{name}: {route} renders', pg.locator(sel).first.is_visible())
      pg.goto(B+'#/read/webster/JHN/3'); pg.wait_for_timeout(900)
      body=pg.locator('body').inner_text()
      ok(f'{name}: John 3:16 text present','For God so loved' in body)
      ok(f'{name}: Listen control present', pg.get_by_role('button',name='Listen').count()>0)
      ok(f'{name}: Compare control present', pg.get_by_role('button',name='Compare').count()>0)
      # last content not hidden behind floating nav (phone)
      if name=='phone':
        pg.evaluate("window.scrollTo(0,document.body.scrollHeight)"); pg.wait_for_timeout(300)
        r=pg.evaluate("""()=>{const n=document.querySelector('.nav').getBoundingClientRect();
          const els=[...document.querySelectorAll('.view *')].filter(e=>e.getBoundingClientRect().height>0);
          const last=Math.max(...els.map(e=>e.getBoundingClientRect().bottom));return [last,n.top]}""")
        ok('phone: end of reader clears floating nav', r[0] <= r[1]+1, str(r))
      ok(f'{name}: no console/page errors', not errs, str(errs[:3]))
      ctx.close()
    b.close()
finally: srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED')
