"""Captures the real app for the /welcome showcase. Nothing is mocked: every picture is a screenshot of the running app.
Run from the repository root: python3 tests/tools/capture-showcase.py .
Outputs WebP files into assets/showcase/. Add a screen to SHOTS and run it again after any visual change."""
import sys, subprocess, time, datetime, os
from playwright.sync_api import sync_playwright
from PIL import Image
root = os.path.abspath(sys.argv[1]); out = os.path.join(root, 'assets', 'showcase')
os.makedirs(out, exist_ok=True)
NOW = datetime.datetime(2026, 12, 27, 10, 0)   # a fixed day, so the captured verse and affirmation are the same each run
SEED = "try{localStorage.setItem('eo.bible.v1.gate','x');localStorage.setItem('eo.bible.v1.settings',JSON.stringify({theme:'day'}))}catch(e){}"
# name, route, width, height, scale, wait selector, widths to write
SHOTS = [
  ('reader-desktop', '#/read/webster/JHN/1',  1120, 700, 1, '.scripture .v', (1120, 800)),
  ('reader-mobile',  '#/read/webster/JHN/1',  390, 844, 2, '.scripture .v', (780, 390)),
  ('affirmation-mobile', '#/affirmation',     390, 844, 2, '.aff-page__text', (780, 390)),
  ('home-mobile',    '#/',                    390, 844, 2, '.today', (780, 390)),
]
extra = os.environ.get('EO_SHOTS')   # optional: more screens appended by later steps
srv = subprocess.Popen(['python3', '-m', 'http.server', '8330', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    for name, route, w, h, scale, wait, widths in SHOTS:
      ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=scale, locale='en-GB', timezone_id='Europe/London', service_workers='block', color_scheme='light')
      ctx.add_init_script(SEED); pg = ctx.new_page(); pg.clock.install(time=NOW)
      pg.goto('http://localhost:8330/' + route); pg.wait_for_selector(wait); pg.wait_for_timeout(900)
      png = os.path.join(out, name + '.png'); pg.screenshot(path=png); ctx.close()
      im = Image.open(png).convert('RGB')
      for tw in widths:
        th = round(im.height * tw / im.width)
        im.resize((tw, th), Image.LANCZOS).save(os.path.join(out, f'{name}-{tw}.webp'), 'WEBP', quality=82, method=6)
      os.remove(png); print('captured', name, im.size)
    b.close()
finally: srv.terminate()
