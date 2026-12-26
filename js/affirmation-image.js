/* affirmation-image.js — draws an affirmation as a shareable picture.
 *
 * A fixed, brand-coloured card (midnight, ivory and gold) that does not follow the
 * reader's theme, so it looks the same wherever it is sent. Drawn on a canvas on
 * this device; nothing is uploaded.
 */
const W = 1080;
const MARGIN = 96;
const MIDNIGHT = '#0B1529';
const IVORY = '#F6F1E5';
const GOLD = '#C9A95A';
const SLATE = '#A9B2C4';
const SERIF = "'Source Serif 4', 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif";
const DISPLAY = "'Playfair Display', 'Source Serif 4', Georgia, serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function wrapPara(ctx, text, maxWidth) {
  const lines = []; let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/* Paragraph breaks in the manuscript (a blank line) become a blank line on the card. */
function wrap(ctx, text, maxWidth) {
  const out = [];
  for (const para of String(text).split(/\n\s*\n/)) {
    const lines = wrapPara(ctx, para, maxWidth);
    if (!lines.length) continue;
    if (out.length) out.push('');
    out.push(...lines);
  }
  return out;
}

/** Lay the card out for a given size, returning the height and a function that draws it. */
function layout(ctx, { title, text, refs, quote, eyebrow = 'AFFIRMATION', balance = false }) {
  const inner = W - MARGIN * 2;
  const bodyPx = quote ? (balance && text.length < 70 ? 84 : text.length < 160 ? (balance ? 66 : 58) : text.length < 420 ? 48 : 40) : 34;
  const lh = Math.round(bodyPx * 1.6);
  ctx.font = `${bodyPx}px ${SERIF}`;
  const body = wrap(ctx, quote ? `\u201c${text}\u201d` : text, inner);

  ctx.font = `700 60px ${DISPLAY}`;
  const head = quote ? [] : wrap(ctx, title, inner);
  ctx.font = `600 36px ${SERIF}`;
  const attribution = quote ? wrap(ctx, `\u2014 ${title}`, inner) : [];
  ctx.font = `600 30px ${SERIF}`;
  /* references are kept whole: a line breaks between them, never inside one */
  const refLines = [];
  let refLine = '';
  for (const r of refs || []) {
    const next = refLine ? `${refLine}   \u00b7   ${r}` : r;
    if (refLine && ctx.measureText(next).width > inner) { refLines.push(refLine); refLine = r; } else refLine = next;
  }
  if (refLine) refLines.push(refLine);

  let y = 150; // eyebrow baseline
  const eyebrowY = y; y += 70;
  const headY = y; y += head.length * 74 + (head.length ? 24 : 0);
  const ruleY = y; y += 60;
  const bodyY = y; y += body.length * lh + 20;
  const attrY = y; y += attribution.length * 48 + (attribution.length ? 20 : 0);
  const refY = y + 20; y = refY + refLines.length * 44 + 70;
  const footY = y + 40;
  const height = Math.max(1350, footY + 80);
  /* a short verse sits in the middle of the card rather than at the top */
  const shift = balance ? Math.max(0, Math.floor((height - (footY + 80)) / 2)) : 0;

  const draw = () => {
    ctx.fillStyle = MIDNIGHT; ctx.fillRect(0, 0, W, height);
    ctx.fillStyle = GOLD; ctx.fillRect(0, 0, W, 14);
    ctx.save(); ctx.translate(0, shift);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = balance ? 'center' : 'left';
    const X = balance ? W / 2 : MARGIN;
    ctx.fillStyle = GOLD; ctx.font = `600 26px ${SANS}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '10px';
    ctx.fillText(eyebrow, balance ? X + 5 : X, eyebrowY);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = IVORY; ctx.font = `700 60px ${DISPLAY}`;
    head.forEach((l, i) => ctx.fillText(l, X, headY + 50 + i * 74));
    ctx.fillStyle = GOLD; ctx.fillRect(balance ? X - 48 : MARGIN, ruleY, 96, 4);
    ctx.fillStyle = IVORY; ctx.font = `${bodyPx}px ${SERIF}`;
    body.forEach((l, i) => ctx.fillText(l, X, bodyY + bodyPx + i * lh));
    ctx.fillStyle = GOLD; ctx.font = `600 36px ${SERIF}`;
    attribution.forEach((l, i) => ctx.fillText(l, X, attrY + 36 + i * 48));
    ctx.fillStyle = GOLD; ctx.font = `600 30px ${SERIF}`;
    refLines.forEach((l, i) => ctx.fillText(l, X, refY + 30 + i * 44));
    ctx.restore();
    ctx.textAlign = balance ? 'center' : 'left';
    ctx.fillStyle = SLATE; ctx.font = `500 26px ${SANS}`;
    ctx.fillText('The EO Multiversion Bible  \u00b7  eobibles.com', X, balance ? height - 80 : footY);
  };
  return { height, draw };
}

/** A PNG of the affirmation. With `quote: true` the text is a chosen phrase, shown larger. */
export async function renderCard({ title, text, refs = [], quote = false, eyebrow, balance = false }) {
  try {
    await Promise.all(['34px', '600 30px'].map((f) => document.fonts.load(`${f} 'Source Serif 4'`)));
    await document.fonts.load("700 60px 'Playfair Display'");
    await document.fonts.ready;
  } catch { /* fall back to system fonts */ }
  const probe = document.createElement('canvas').getContext('2d');
  const { height, draw } = layout(probe, { title, text, refs, quote, eyebrow, balance });
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const sized = layout(ctx, { title, text, refs, quote, eyebrow, balance });
  sized.draw();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));
}

export const fileName = (title) =>
  `${String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'affirmation'}.png`;

/** Offer the picture to the share sheet, or save it where sharing files is not supported. */
export async function shareOrSave(blob, name, title) {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    try { await navigator.share({ files: [file], title }); return 'shared'; }
    catch (err) { if (err && err.name === 'AbortError') return 'cancelled'; /* otherwise fall through to saving */ }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}

/** A Bible verse as a card: the verse large, then "\u2014 Reference \u00b7 Translation". */
export const renderVerseCard = ({ ref, text, abbr }) =>
  renderCard({ title: abbr ? `${ref} \u00b7 ${abbr}` : ref, text, quote: true, eyebrow: 'SCRIPTURE', balance: true });
