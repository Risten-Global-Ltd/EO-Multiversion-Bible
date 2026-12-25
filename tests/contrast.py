"""Token-level contrast audit for Day, Sepia and Night. Run from the repository root: python3 tests/contrast.py .
Reads the resolved CSS variables in the browser, so it follows css/tokens.css exactly."""
import sys, subprocess, time
from playwright.sync_api import sync_playwright
root = sys.argv[1] if len(sys.argv) > 1 else '.'
srv = subprocess.Popen(['python3', '-m', 'http.server', '8347', '--directory', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
def lum(c):
    r, g, b = [x / 255 for x in c]
    f = lambda v: v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4
    return .2126 * f(r) + .7152 * f(g) + .0722 * f(b)
def ratio(a, b):
    la, lb = lum(a), lum(b); hi, lo = max(la, lb), min(la, lb); return (hi + .05) / (lo + .05)
# (foreground, background, minimum ratio, what it is)
PAIRS = [
 ('--text', '--bg', 4.5, 'body text on page'), ('--text', '--surface', 4.5, 'text on cards'), ('--text', '--surface-2', 4.5, 'text on sunk surface'),
 ('--text-2', '--bg', 4.5, 'secondary text on page'), ('--text-2', '--surface', 4.5, 'secondary text on cards'), ('--text-2', '--surface-2', 4.5, 'secondary text on sunk surface'),
 ('--text-3', '--bg', 4.5, 'tertiary text on page'), ('--text-3', '--surface', 4.5, 'tertiary text on cards'), ('--text-3', '--surface-2', 4.5, 'tertiary text on sunk surface'),
 ('--accent', '--bg', 4.5, 'gold text (verse numbers, links) on page'), ('--accent', '--surface', 4.5, 'gold text on cards'), ('--accent', '--surface-2', 4.5, 'gold text on sunk surface'),
 ('--bg', '--brand', 4.5, 'primary button text'),
 ('--nav-fg', '--nav-bg', 4.5, 'bottom bar label'), ('--nav-fg-on', '--nav-bg', 4.5, 'bottom bar active label and header text'),
 ('--gold', '--nav-bg', 4.5, 'gold on navy (indicator, Amen, links)'),
 ('--midnight', '--gold', 4.5, 'navy text on gold button'),
 ('--rule', '--bg', 1.0, 'hairline (decorative, not required)'),
 ('--focus', '--bg', 3.0, 'focus ring on page'), ('--focus', '--surface', 3.0, 'focus ring on cards'),
 ('--text', '--hl-gold', 4.5, 'text on gold highlight'), ('--text', '--hl-terracotta', 4.5, 'text on terracotta highlight'),
 ('--text', '--hl-teal', 4.5, 'text on teal highlight'), ('--text', '--hl-sage', 4.5, 'text on sage highlight'), ('--text', '--hl-navy', 4.5, 'text on navy highlight and Night verse number on any highlight'),
 ('--accent', '--hl-gold', 4.5, 'verse number on gold highlight (Day, Sepia)'),
]
FIXED = [('#A9B4C6', '--nav-bg', 4.5, 'band eyebrow and subtitle on navy'), ('#A9B4C6', '#0B1529', 4.5, 'Today date on navy'),
         ('#5B6B88', '--nav-bg', 3.0, 'outline of header translation button on navy'), ('#536176', '#FFFFFF', 4.5, 'search placeholder on white')]
JS = """(names)=>{const cs=getComputedStyle(document.documentElement);const probe=document.createElement('i');document.body.append(probe);
 const out={};for(const n of names){probe.style.color=cs.getPropertyValue(n).trim()||n;const c=getComputedStyle(probe).color.match(/\\d+(\\.\\d+)?/g).map(Number);out[n]=c.slice(0,3)}probe.remove();return out}"""
bad = 0
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(); pg.goto(f'http://localhost:8347/index.html'); pg.wait_for_timeout(500)
        names = sorted({x for a, bb, *_ in PAIRS + FIXED for x in (a, bb)})
        for theme in ('day', 'sepia', 'night'):
            pg.evaluate(f"document.documentElement.dataset.theme='{theme}'")
            vals = pg.evaluate(JS, names)
            print(f'--- {theme}')
            for a, bb, mn, what in PAIRS + FIXED:
                if theme == 'night' and what.startswith('verse number on gold highlight'): continue
                r = ratio(vals[a], vals[bb]); ok = r >= mn
                if mn > 1 and not ok: bad += 1
                if mn > 1: print(('PASS' if ok else 'FAIL'), f'{r:5.2f}:1 (needs {mn})', what)
        b.close()
finally: srv.terminate()
print('ALL PASS' if not bad else f'{bad} FAILED'); sys.exit(1 if bad else 0)
