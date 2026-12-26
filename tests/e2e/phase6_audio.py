"""Phase 6 audio: the Listen player keeps playing between pages, with a mini-player.

Usage: python3 tests/e2e/phase6_audio.py <repo-root>
Speech is replaced by a small fake so timing is deterministic. Checks: progress scrubber and line being read,
mini-player appears on other pages, play/pause/skip/stop from it, it never covers the bottom navigation or
the page content, it hides on Listen, and another speaker (the reader) takes over cleanly.
"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(sys.argv[1]).resolve()
PORT = 8376
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', str(root)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print('PASS' if cond else 'FAIL', name, extra)

FAKE = """(() => {
  const q = []; let paused = false, cur = null, timer = null;
  class U { constructor(t) { this.text = t; this.rate = 1; this.volume = 1; } }
  window.SpeechSynthesisUtterance = U;
  const pump = () => {
    if (cur || paused || !q.length) return;
    cur = q.shift(); const u = cur;
    setTimeout(() => u.onstart && u.onstart({}), 5);
    const fin = () => { if (paused) { timer = setTimeout(fin, 40); return; } cur = null; u.onend && u.onend({}); pump(); };
    timer = setTimeout(fin, 3000);
  };
  const ss = {
    get speaking() { return !!cur; }, get pending() { return q.length > 0; }, get paused() { return paused; },
    getVoices() { return []; }, addEventListener() {}, removeEventListener() {}, onvoiceschanged: null,
    speak(u) { q.push(u); pump(); },
    cancel() { q.length = 0; if (cur) { const c = cur; cur = null; clearTimeout(timer); c.onerror && c.onerror({ error: 'canceled' }); } },
    pause() { paused = true; }, resume() { paused = false; pump(); },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
})();"""

URL = f'http://localhost:{PORT}/'
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, vp in (('phone', {'width': 390, 'height': 844}), ('desktop', {'width': 1280, 'height': 800})):
            ctx = b.new_context(viewport=vp, is_mobile=(label == 'phone'), has_touch=(label == 'phone'), locale='en-GB')
            ctx.add_init_script("try{localStorage.setItem('eo.bible.v1.gate','x')}catch(e){}")
            ctx.add_init_script(FAKE)
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
            def go(h):
                pg.evaluate(f"location.hash = '{h}'"); pg.wait_for_timeout(500)
            pg.goto(URL + '#/audio'); pg.wait_for_selector('.listen-item', timeout=8000)
            ok(f'[{label}] mini-player is hidden when nothing plays', pg.locator('.mini').is_hidden())
            pg.locator('.listen-item', has_text='Psalm 23').click()
            pg.wait_for_selector('.player:not([hidden])', timeout=8000)
            pg.wait_for_timeout(300)
            ok(f'[{label}] player shows the line being read', len(pg.locator('.player__line').inner_text()) > 10)
            ok(f'[{label}] scrubber spans the passage', int(pg.locator('.player__scrub').get_attribute('max')) >= 5)
            ok(f'[{label}] mini-player stays hidden on Listen', pg.locator('.mini').is_hidden())
            pg.locator('.player button[aria-label="Next"]').click(); pg.wait_for_timeout(400)
            idx = int(pg.locator('.player__scrub').input_value())
            ok(f'[{label}] progress advances while playing', idx >= 1, f'(entry {idx})')

            go('#/library')
            pg.wait_for_selector('.mini:not([hidden])', timeout=4000)
            ok(f'[{label}] audio keeps playing after leaving Listen', pg.evaluate('speechSynthesis.speaking'))
            ok(f'[{label}] mini-player names what is playing', '23' in pg.locator('.mini__title').inner_text())
            mb = pg.locator('.mini').bounding_box(); nb = pg.locator('.nav').bounding_box()
            if label == 'phone':
                ok(f'[{label}] mini-player sits above the bottom navigation, not over it', mb['y'] + mb['height'] <= nb['y'] + 1, f"({mb['y']+mb['height']:.0f} <= {nb['y']:.0f})")
            else:
                ok(f'[{label}] mini-player clears the side rail', mb['x'] >= nb['x'] + nb['width'] - 1, f"({mb['x']:.0f} >= {nb['x']+nb['width']:.0f})")
            pad = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.view')).paddingBottom)")
            ok(f'[{label}] page leaves room so content is not hidden behind it', pad >= mb['height'], f'(padding {pad:.0f}px, bar {mb["height"]:.0f}px)')
            small = [x for x in pg.locator('.mini button').evaluate_all('els => els.map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; })') if x[0] < 43.5 or x[1] < 43.5]
            ok(f'[{label}] every mini-player control is at least 44px', not small, str(small))

            pg.locator('.mini__btn--main').click(); pg.wait_for_timeout(200)
            ok(f'[{label}] pause from the mini-player', pg.locator('.mini__btn--main').get_attribute('aria-label') == 'Resume' and pg.evaluate('speechSynthesis.paused'))
            pg.locator('.mini__btn--main').click(); pg.wait_for_timeout(200)
            ok(f'[{label}] resume from the mini-player', pg.locator('.mini__btn--main').get_attribute('aria-label') == 'Pause')
            before = pg.locator('.mini__fill').evaluate('e => e.style.width')
            pg.locator('.mini button[aria-label="Next"]').click(); pg.wait_for_timeout(300)
            after = pg.locator('.mini__fill').evaluate('e => e.style.width')
            ok(f'[{label}] next from the mini-player moves progress on', before != after, f'({before} -> {after})')

            pg.locator('.mini__open').click(); pg.wait_for_selector('.player:not([hidden])', timeout=4000)
            ok(f'[{label}] tapping the mini-player opens Listen, still playing', '/audio' in pg.url and pg.locator('.player__kicker').inner_text() == 'Now playing')
            ok(f'[{label}] mini-player steps aside on Listen', pg.locator('.mini').is_hidden())

            go('#/library'); pg.wait_for_selector('.mini:not([hidden])', timeout=4000)
            pg.locator('.mini button[aria-label="Stop and close"]').click(); pg.wait_for_timeout(300)
            ok(f'[{label}] stop closes the mini-player and silences audio', pg.locator('.mini').is_hidden() and not pg.evaluate('speechSynthesis.speaking'))
            ok(f'[{label}] page padding returns to normal', 'has-mini' not in (pg.evaluate('document.body.className') or ''))

            # another speaker takes over: the reader's own Listen button
            go('#/audio'); pg.wait_for_selector('.listen-item'); pg.locator('.listen-item', has_text='Psalm 23').click()
            pg.wait_for_selector('.player:not([hidden])'); go('#/read/WBS/JHN/1'); pg.wait_for_selector('.v', timeout=8000)
            pg.wait_for_selector('.mini:not([hidden])', timeout=4000)
            pg.locator('button.tool', has_text='Listen').first.click(); pg.wait_for_timeout(1200)
            ok(f'[{label}] reader Listen takes over and the mini-player lets go', pg.locator('.mini').is_hidden())
            go('#/library'); pg.wait_for_timeout(300)
            ok(f'[{label}] reader audio still stops when leaving the reader', not pg.evaluate('speechSynthesis.speaking'))
            ok(f'[{label}] no script errors', not errs, str(errs[:3]))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print(f"{sum(res)}/{len(res)} passed")
sys.exit(0 if all(res) else 1)
