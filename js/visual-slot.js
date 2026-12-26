/* Replaceable visual slots.
 * Every photograph in the app is a named slot described in data/visual-assets.json. A slot whose status is
 * 'supplied' renders its responsive image; any other slot renders the original navy and gold artwork, so an
 * approved photograph can be dropped in later with no component change. Text is never part of the image:
 * overlays are drawn by the interface so Scripture always comes from the Bible data. */
let manifest = null;
export const loadSlots = () => (manifest ||= fetch('data/visual-assets.json')
  .then((r) => (r.ok ? r.json() : { slots: {} })).catch(() => ({ slots: {} })));

/** The slot description, or null when unknown. */
export async function slotInfo(id) { return (await loadSlots()).slots?.[id] || null; }

/** Returns an element: <picture>-style <img> when supplied, otherwise the brand artwork block. */
export async function slotMedia(id, { sizes = '100vw', eager = false, className = '' } = {}) {
  const s = await slotInfo(id);
  const wrap = document.createElement('div');
  wrap.className = `slot ${className}`.trim();
  wrap.dataset.slot = id;
  if (s && s.status === 'supplied') {
    const img = document.createElement('img');
    const ws = s.widths;
    img.src = `${s.file}-${ws[Math.min(1, ws.length - 1)]}.${s.ext}`;
    img.srcset = ws.map((w) => `${s.file}-${w}.${s.ext} ${w}w`).join(', ');
    img.sizes = sizes; img.width = s.w; img.height = s.h; img.alt = s.alt || '';
    img.decoding = 'async'; img.loading = eager ? 'eager' : 'lazy';
    if (eager) img.setAttribute('fetchpriority', 'high');
    img.style.objectPosition = s.focal || '50% 50%';
    wrap.append(img);
    wrap.dataset.kind = 'photo';
  } else {
    wrap.classList.add('slot--art');
    wrap.dataset.kind = 'art';
    wrap.setAttribute('aria-hidden', 'true');
  }
  return wrap;
}
