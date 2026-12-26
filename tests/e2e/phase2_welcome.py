"""Phase 2 landing-page checks. Run after `node scripts/build-pages.mjs`, from the repository root:
python3 tests/e2e/phase2_welcome.py ."""
import sys, re, json, html, subprocess, time, os
from playwright.sync_api import sync_playwright
root = sys.argv[1]
res = []
def ok(n, c, x=''): res.append(c); print('PASS' if c else 'FAIL', n, x)
def text_of(path):
    s = open(os.path.join(root, path), encoding='utf8').read()
    return s
def plain(s): return html.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('\u00a0', ' ')
def squash(s): return re.sub(r'\s+', ' ', s).strip()
w = text_of('welcome.html')

# 1. Scripture is read from the data, not retyped
def verse(tr, b, c, v): return json.load(open(f'{root}/data/translations/{tr}/{b}.json'))['c'][c - 1][v - 1]
ok('hero verse equals Webster John 1:1 in the data', squash(html.unescape(verse('webster', 'JHN', 1, 1))) in squash(plain(w)))
for tr in ('webster', 'asv', 'bsb', 'webbe', 'ylt'):
    ok(f'specimen John 3:16 present exactly in {tr}', squash(verse(tr, 'JHN', 3, 16)) in squash(plain(w)))

# 2. existing copy only: every paragraph on /welcome is found on about, how-to-use or translations
pool = squash(plain(text_of('about.html') + text_of('how-to-use.html') + text_of('translations.html')))
skip = ('w-spec', 'w-cite', 'w-spec-ref', 'w-actions')
paras = re.findall(r'<p(?: class="([^"]*)")?>(.*?)</p>', re.sub(r'<blockquote.*?</blockquote>', '', w, flags=re.S), flags=re.S)
checked = 0
for cls, body in paras:
    if cls in skip: continue
    t = squash(plain(body))
    if not t: continue
    checked += 1
    ok(f'existing copy: "{t[:48]}…"', t in pool or t in squash(plain(text_of('about.html'))))
ok('checked at least 12 paragraphs', checked >= 12, str(checked))
heads = re.findall(r'<h[123][^>]*>(.*?)</h[123]>', w, flags=re.S)
for h in heads:
    t = squash(plain(h)); ok(f'heading is existing copy: {t}', t in pool or t in ('The EO Multiversion Bible', 'Five translations. One Scripture library.', 'The Word. Alive in You.', 'Daily Word'))

# 3. structure and assets
ok('exactly one h1', len(re.findall(r'<h1[ >]', w)) == 1)
ok('canonical is /welcome', '<link rel="canonical" href="https://eobibles.com/welcome">' in w)
ok('listed in the sitemap', '<loc>https://eobibles.com/welcome</loc>' in text_of('sitemap.xml'))
for m in re.findall(r'<img [^>]*>', w):
    ok('image has alt, width, height', all(k in m for k in ('alt="', 'width="', 'height="')))
for src in re.findall(r'(?:src|srcset)="([^"]+)"', w):
    for u in re.findall(r'(/assets/[^\s,]+)', src): ok(f'asset exists {u}', os.path.exists(root + u))
for href in set(re.findall(r'href="(/[^"#]*)"', w)):
    if href.startswith(('/css/', '/assets/')): continue
    cand = [href.strip('/') + '.html', href.strip('/') + '/index.html', 'index.html' if href == '/' else '#']
    ok(f'link target exists {href}', any(os.path.exists(os.path.join(root, c)) for c in cand))

# 4. rendering
srv = subprocess.Popen(['python3', '-m', 'http.server', '8319', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp in (('phone', {'width': 390, 'height': 844}), ('tablet', {'width': 768, 'height': 1024}), ('desktop', {'width': 1280, 'height': 800})):
      ctx = b.new_context(viewport=vp, locale='en-GB'); pg = ctx.new_page(); errs = []
      pg.on('pageerror', lambda e: errs.append(str(e)))
      pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
      pg.goto('http://localhost:8319/welcome.html'); pg.wait_for_timeout(600)
      sw = pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
      ok(f'{name}: no horizontal overflow', sw[0] <= sw[1], str(sw))
      ok(f'{name}: no console errors', not errs, str(errs[:2]))
      small = pg.evaluate("[...document.querySelectorAll('.w-btn')].map(e=>e.getBoundingClientRect().height).filter(h=>h<44)")
      ok(f'{name}: action buttons are 44 px or taller', not small, str(small))
      ctx.close()
    b.close()
finally: srv.terminate()
print('ALL PASS' if all(res) else 'SOME FAILED')
sys.exit(0 if all(res) else 1)
