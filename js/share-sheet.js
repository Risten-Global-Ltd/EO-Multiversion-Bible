/* share-sheet.js — "Share" for a daily verse or affirmation: as a picture or as text.
 *
 *   openShare({ title, text, makeImage, fileName })
 *
 * The picture is drawn on this device as the sheet opens (nothing is uploaded) and shown
 * as a preview, so the tap on "Share as image" can go straight to the share sheet while the
 * browser still counts it as a tap. Where files cannot be shared the picture is saved.
 */
import { el, icon, toast, shareText } from './ui.js';
import { shareOrSave } from './affirmation-image.js';

let sheet = null;
let backdrop = null;
let lastFocus = null;
let previewUrl = null;
let keyBound = false;
let token = 0;

function ensure() {
  if (sheet) return;
  backdrop = el('div', { class: 'sheet-backdrop', onclick: close });
  sheet = el('div', { class: 'sheet sheet--share', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Share', tabindex: '-1' });
  document.body.append(backdrop, sheet);
  if (!keyBound) {
    keyBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sheet?.classList.contains('is-open')) close();
    });
  }
}

export function close() {
  token++;
  if (!sheet) return;
  sheet.classList.remove('is-open');
  backdrop.classList.remove('is-open');
  if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
  lastFocus?.focus?.();
}

export function openShare({ title, text, makeImage, fileName }) {
  ensure();
  lastFocus = document.activeElement;
  const mine = ++token;
  if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
  let blob = null;

  const closeBtn = el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: close, html: icon('close') });
  const preview = el('div', { class: 'share__preview', 'aria-live': 'polite' }, el('span', { class: 'share__making', text: 'Making your image\u2026' }));
  const imageBtn = el('button', { type: 'button', class: 'btn btn--primary share__btn', disabled: 'disabled' },
    el('span', { html: icon('image'), 'aria-hidden': 'true' }), el('span', { text: 'Share as image' }));
  const textBtn = el('button', { type: 'button', class: 'btn share__btn' },
    el('span', { html: icon('share'), 'aria-hidden': 'true' }), el('span', { text: 'Share as text' }));

  imageBtn.addEventListener('click', async () => {
    if (!blob) return;
    const r = await shareOrSave(blob, fileName, title);
    if (r === 'saved') toast('Image saved to your device');
    if (r !== 'cancelled') close();
  });
  textBtn.addEventListener('click', async () => {
    const r = await shareText(title, text);
    if (r === 'copied') toast('Copied');
    else if (r === 'failed') toast('Could not share');
    if (r !== 'cancelled') close();
  });

  sheet.replaceChildren(
    el('div', { class: 'sheet__grip', 'aria-hidden': 'true' }),
    el('div', { class: 'sheet__head' }, el('div', { class: 'sheet__ref', text: 'Share' }), closeBtn),
    preview,
    el('div', { class: 'share__actions' }, imageBtn, textBtn),
  );
  backdrop.classList.add('is-open');
  sheet.classList.add('is-open');
  setTimeout(() => closeBtn.focus({ preventScroll: true }), 0);

  Promise.resolve().then(makeImage).then((b) => {
    if (mine !== token) return;
    blob = b;
    previewUrl = URL.createObjectURL(b);
    preview.replaceChildren(el('img', { src: previewUrl, alt: `Picture to share: ${title}`, class: 'share__img' }));
    imageBtn.removeAttribute('disabled');
    imageBtn.focus({ preventScroll: true });
  }).catch(() => {
    if (mine !== token) return;
    preview.replaceChildren(el('span', { class: 'share__making', text: 'Could not make the image. You can still share the text.' }));
    textBtn.focus({ preventScroll: true });
  });
}
