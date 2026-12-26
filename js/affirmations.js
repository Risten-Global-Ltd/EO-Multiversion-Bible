/* affirmations.js — the long-form daily affirmation.
 *
 * data/daily-affirmations.json holds an ordered programme, one entry per day,
 * counted from an anchor date. The device's own local calendar day decides which
 * entry is shown, so it changes at local midnight wherever the person is. No
 * date is shown with an entry. An entry that has not been written yet is never
 * shown as a placeholder: callers get null and fall back to the short declaration.
 */
import { el, clear, icon, toast, shareText, copyText } from './ui.js';
import * as audio from './audio.js';
import * as settings from './settings.js';
import * as keep from './affirmation-study.js';
import * as card from './affirmation-image.js';

let dataPromise = null;
export const loadDaily = () => (dataPromise ||= fetch('data/daily-affirmations.json')
  .then((r) => (r.ok ? r.json() : null))
  .catch(() => null));

/* Whole local calendar days. Built from the local year, month and day, never from
   a UTC timestamp, so a time zone or daylight-saving change cannot shift it. */
export const localDayNumber = (d = new Date()) =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
const anchorNumber = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };

/** The entry for a day, or null (before the programme, or not written yet). */
export function entryFor(data, d = new Date()) {
  const list = data?.entries;
  if (!list?.length) return null;
  const k = localDayNumber(d) - anchorNumber(data.anchor);
  if (k < 0) return null;
  if (k < list.length) return list[k];
  /* Past the last written entry: only a finished programme repeats; one still being
     written falls back rather than show something that does not exist yet. */
  return list.length >= (data.required || Infinity) ? list[k % list.length] : null;
}

/** Entries already shown, newest first. Never includes today's or any later one. */
export function earlier(data, today) {
  const list = data?.entries || [];
  const idx = list.findIndex((e) => e.n === today.n);
  return idx < 0 ? [] : list.slice(0, idx).reverse();
}

/** The opening of an entry for a card: whole sentences, about forty words. */
export function excerpt(text, target = 40) {
  const sentences = String(text).split(/(?<=[.!?])\s+/);
  let out = ''; let words = 0;
  for (const s of sentences) {
    out += (out ? ' ' : '') + s; words += s.split(/\s+/).length;
    if (words >= target) break;
  }
  return out;
}

export const shareBody = (e) => `${e.title}\n\n${e.text}\n\n${e.refs.join(' \u00b7 ')}`;

/* ---- the full-page reading experience ---------------------------------- */
export async function render(outlet, params, navigate, which) {
  outlet.className = 'view view--aff';
  const data = await loadDaily();
  const today = entryFor(data);
  if (!today) {
    outlet.append(el('div', { class: 'empty' },
      el('p', { text: 'Today\u2019s affirmation is not available yet.' }),
      el('p', { style: 'margin-top:.75rem' }, el('button', { class: 'btn', text: 'Back to Home', onclick: () => navigate('#/') }))));
    return;
  }
  const prior = earlier(data, today);
  /* A requested earlier entry must really be earlier. Anything else, including a
     future entry, goes back to today. */
  const wanted = which ? prior.find((e) => String(e.n) === String(which)) : null;
  if (which && !wanted) { navigate('#/affirmation'); return; }
  const e = wanted || today;
  const isToday = e === today;
  const idx = prior.findIndex((p) => p.n === e.n);
  const before = isToday ? prior[0] : prior[idx + 1]; // the entry before this one

  let poll = null;
  const listenLabel = el('span', { text: 'Listen' });
  const listenBtn = audio.isSupported() ? el('button', {
    class: 'aff-act', 'aria-pressed': 'false', 'aria-label': 'Listen to this affirmation', onclick: onListen,
  }, el('span', { class: 'aff-act__icon', html: icon('speaker'), 'aria-hidden': 'true' }), listenLabel) : null;
  function resetListen() {
    clearInterval(poll); poll = null;
    if (!listenBtn) return;
    listenLabel.textContent = 'Listen';
    listenBtn.setAttribute('aria-pressed', 'false');
    listenBtn.setAttribute('aria-label', 'Listen to this affirmation');
  }
  function onListen() {
    if (audio.isSpeaking()) { audio.stop(); resetListen(); return; }
    audio.speakSample(settings.get('readingVoice'), settings.get('readingRate'), `${e.title}. ${e.text}`);
    listenLabel.textContent = 'Stop';
    listenBtn.setAttribute('aria-pressed', 'true');
    listenBtn.setAttribute('aria-label', 'Stop listening');
    clearInterval(poll);
    poll = setInterval(() => { if (!outlet.isConnected || !audio.isSpeaking()) resetListen(); }, 600);
  }

  /* ---- the text, with the person's own highlights ---------------------- */
  const textEl = el('p', { class: 'aff-page__text', id: 'aff-text' });
  const paintText = () => {
    clear(textEl);
    let at = 0;
    for (const r of keep.highlightsOf(e.n, e.text.length)) {
      if (r.s > at) textEl.append(document.createTextNode(e.text.slice(at, r.s)));
      textEl.append(el('mark', {
        class: `aff-hl aff-hl--${r.colour}`, tabindex: '0', title: 'Change or remove this highlight',
        dataset: { s: String(r.s), e: String(r.e) },
        onclick: () => { if (!String(window.getSelection?.() || '')) openPanel({ s: r.s, e: r.e }, true); },
        onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openPanel({ s: r.s, e: r.e }, true); } },
      }, e.text.slice(r.s, r.e)));
      at = r.e;
    }
    if (at < e.text.length) textEl.append(document.createTextNode(e.text.slice(at)));
  };

  /* ---- what is selected -------------------------------------------------
     A tap on a button can clear the selection before its handler runs (iOS does),
     so the selection is remembered while it exists and read back at the press. */
  let lastSel = null; let armed = null; let pressAt = 0;
  const readSelection = () => {
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!textEl.contains(range.startContainer) || !textEl.contains(range.endContainer)) return null;
    const pre = document.createRange();
    pre.selectNodeContents(textEl); pre.setEnd(range.startContainer, range.startOffset);
    let s = pre.toString().length; let en = s + range.toString().length;
    const raw = e.text.slice(s, en);
    s += raw.length - raw.trimStart().length; en -= raw.length - raw.trimEnd().length;
    return en - s >= 3 ? { s, e: en, phrase: e.text.slice(s, en).replace(/\s+/g, ' ') } : null;
  };
  const onSelectionChange = () => {
    const now = readSelection();
    if (now) lastSel = now; else if (Date.now() - pressAt > 700) lastSel = null;
  };
  document.addEventListener('selectionchange', onSelectionChange);
  const stopWatching = () => document.removeEventListener('selectionchange', onSelectionChange);
  const currentSel = () => (Date.now() - pressAt < 2500 ? armed : lastSel) || readSelection();
  const clearSel = () => { lastSel = null; armed = null; try { window.getSelection()?.removeAllRanges(); } catch { /* ignore */ } };
  textEl.addEventListener('pointerdown', () => { lastSel = null; armed = null; });

  /* ---- highlight colours --------------------------------------------------- */
  const COLOUR_NAMES = { gold: 'Gold', terracotta: 'Terracotta', teal: 'Teal', sage: 'Sage', navy: 'Navy' };
  let target = null;
  const panel = el('div', { class: 'aff-hlbar', role: 'group', 'aria-label': 'Highlight colour', hidden: true });
  const removeBtn = el('button', { class: 'aff-hlbar__remove', text: 'Remove highlight', onclick: () => {
    if (!target) return;
    keep.removeHighlight(e.n, target.s, target.e, e.text.length);
    paintText(); closePanel(); toast('Highlight removed');
  } });
  for (const c of keep.COLOURS) {
    panel.append(el('button', {
      class: `aff-hlbar__chip aff-hl--${c}`, 'aria-label': `${COLOUR_NAMES[c]} highlight`, dataset: { colour: c },
      onclick: () => {
        if (!target) return;
        keep.addHighlight(e.n, target.s, target.e, c, e.text.length);
        paintText(); closePanel(); clearSel(); toast('Highlighted');
      },
    }));
  }
  panel.append(removeBtn, el('button', { class: 'aff-hlbar__close', text: 'Cancel', onclick: () => closePanel() }));
  function openPanel(range, existing) {
    target = { s: range.s, e: range.e };
    removeBtn.hidden = !existing;
    panel.hidden = false;
    hlBtn.setAttribute('aria-expanded', 'true');
    panel.querySelector('.aff-hlbar__chip')?.focus({ preventScroll: true });
  }
  function closePanel() {
    target = null; panel.hidden = true; hlBtn.setAttribute('aria-expanded', 'false');
  }
  function onHighlight() {
    const sel = currentSel();
    if (!sel) { toast('Select some words first, then tap Highlight'); return; }
    openPanel(sel, false);
  }

  /* ---- save ------------------------------------------------------------- */
  const saveLabel = el('span', { text: 'Save' });
  const saveBtn = el('button', { class: 'aff-act', onclick: onSave },
    el('span', { class: 'aff-act__icon', html: icon('star'), 'aria-hidden': 'true' }), saveLabel);
  function paintSave() {
    const on = keep.isSaved(e.n);
    saveBtn.setAttribute('aria-pressed', String(on));
    saveBtn.setAttribute('aria-label', on ? 'Saved. Remove this affirmation from your saved list' : 'Save this affirmation');
    saveLabel.textContent = on ? 'Saved' : 'Save';
  }
  function onSave() { toast(keep.toggleSaved(e.n) ? 'Saved to your affirmations' : 'Removed from saved'); paintSave(); }

  /* ---- note ------------------------------------------------------------- */
  const noteHost = el('section', { class: 'aff-note', 'aria-labelledby': 'aff-note-h', hidden: true });
  const noteLabel = el('span', { text: 'Note' });
  const noteBtn = el('button', { class: 'aff-act', 'aria-expanded': 'false', onclick: () => openNote() },
    el('span', { class: 'aff-act__icon', html: icon('note'), 'aria-hidden': 'true' }), noteLabel);
  function paintNote(editing = false) {
    clear(noteHost);
    const text = keep.noteOf(e.n);
    noteLabel.textContent = text ? 'Edit note' : 'Note';
    noteBtn.setAttribute('aria-expanded', String(editing));
    if (!editing && !text) { noteHost.hidden = true; return; }
    noteHost.hidden = false;
    noteHost.append(el('h2', { class: 'aff-h2', id: 'aff-note-h', text: 'Your note' }));
    if (!editing) {
      noteHost.append(el('p', { class: 'aff-note__text', text }),
        el('button', { class: 'aff-note__edit', text: 'Edit', onclick: () => openNote() }));
      return;
    }
    const area = el('textarea', {
      class: 'aff-note__area', rows: '5', maxlength: String(keep.NOTE_MAX), 'aria-labelledby': 'aff-note-h',
      placeholder: 'What is God saying to you through this? Only you can see this note.',
    });
    area.value = text;
    noteHost.append(area, el('div', { class: 'aff-note__btns' },
      el('button', { class: 'aff-act aff-act--primary', text: 'Save note', onclick: () => {
        const kept = keep.setNote(e.n, area.value);
        toast(kept ? 'Note saved' : 'Note removed'); paintNote(false);
      } }),
      el('button', { class: 'aff-act', text: 'Cancel', onclick: () => paintNote(false) }),
      text ? el('button', { class: 'aff-act', text: 'Delete note', onclick: () => {
        keep.setNote(e.n, ''); toast('Note removed'); paintNote(false);
      } }) : null));
    setTimeout(() => area.focus({ preventScroll: false }), 0);
  }
  function openNote() { paintNote(true); }

  /* ---- copy and share (a chosen phrase, or the whole affirmation) ---------- */
  const phraseBody = (phrase) => `\u201c${phrase}\u201d\n\n\u2014 ${e.title} \u00b7 ${e.refs.join(' \u00b7 ')}`;
  async function onCopy() {
    const sel = currentSel();
    toast((await copyText(sel ? phraseBody(sel.phrase) : shareBody(e))) ? 'Copied' : 'Could not copy');
    if (sel) clearSel();
  }
  async function onShare() {
    const sel = currentSel();
    const body = sel ? phraseBody(sel.phrase) : shareBody(e);
    const r = await shareText(e.title, `${body}\n\nThe EO Multiversion Bible \u00b7 eobibles.com`);
    if (r === 'copied') toast('Copied'); else if (r === 'failed') toast('Could not share');
    if (sel) clearSel();
  }
  let making = false;
  async function onShareImage() {
    if (making) return;
    const sel = currentSel();
    making = true; imageBtn.setAttribute('aria-busy', 'true'); imageLabel.textContent = 'Making image\u2026';
    try {
      const blob = await card.renderCard({ title: e.title, text: sel ? sel.phrase : e.text, refs: e.refs, quote: Boolean(sel) });
      const r = await card.shareOrSave(blob, card.fileName(e.title), e.title);
      if (r === 'saved') toast('Image saved to your device');
    } catch { toast('Could not make the image'); }
    making = false; imageBtn.removeAttribute('aria-busy'); imageLabel.textContent = 'Share as image';
    if (sel) clearSel();
  }

  const act = (label, ic, fn) => el('button', { class: 'aff-act', onclick: fn },
    el('span', { class: 'aff-act__icon', html: icon(ic), 'aria-hidden': 'true' }), el('span', { text: label }));
  const hlBtn = act('Highlight', 'highlighter', onHighlight);
  hlBtn.setAttribute('aria-expanded', 'false');
  const imageLabel = el('span', { text: 'Share as image' });
  const imageBtn = el('button', { class: 'aff-act', onclick: onShareImage },
    el('span', { class: 'aff-act__icon', html: icon('image'), 'aria-hidden': 'true' }), imageLabel);

  const keepRow = el('div', { class: 'aff-actions', role: 'group', 'aria-label': 'Keep this affirmation' }, saveBtn, hlBtn, noteBtn);
  const shareRow = el('div', { class: 'aff-actions aff-actions--share', role: 'group', 'aria-label': 'Listen and share' });
  if (listenBtn) shareRow.append(listenBtn);
  shareRow.append(act('Copy', 'copy', onCopy), act('Share', 'share', onShare), imageBtn);
  /* the press is noted before the browser can clear the selection */
  for (const row of [keepRow, shareRow]) row.addEventListener('pointerdown', () => { pressAt = Date.now(); armed = lastSel || readSelection(); }, true);

  const nav = el('nav', { class: 'aff-nav', 'aria-label': 'Affirmation navigation' });
  if (before) nav.append(el('button', { class: 'aff-nav__btn', onclick: () => navigate(`#/affirmation/${before.n}`) },
    el('span', { class: 'aff-nav__kicker', text: 'Previous affirmation' }), el('span', { text: before.title })));
  if (!isToday) nav.append(el('button', { class: 'aff-nav__btn aff-nav__btn--today', onclick: () => navigate('#/affirmation') },
    el('span', { class: 'aff-nav__kicker', text: 'Return to' }), el('span', { text: 'Today\u2019s affirmation' })));

  const archive = prior.length ? el('section', { class: 'aff-archive', 'aria-labelledby': 'aff-archive-h' },
    el('h2', { class: 'aff-h2', id: 'aff-archive-h', text: 'Earlier affirmations' }),
    el('ul', { class: 'aff-archive__list' },
      ...prior.map((p) => el('li', {}, el('button', { class: 'aff-archive__item', onclick: () => navigate(`#/affirmation/${p.n}`), text: p.title }))))) : null;

  paintText(); paintSave(); paintNote(false);
  /* the close button always returns to Home, whichever way the page was reached */
  const closePage = () => { audio.stop(); resetListen(); navigate('#/'); };
  const closeBtn = el('button', {
    type: 'button', class: 'aff-page__close', 'aria-label': 'Close affirmation', onclick: closePage, html: icon('close'),
  });
  const onEscape = (ev) => {
    if (ev.key !== 'Escape' || ev.defaultPrevented) return;
    const t = ev.target;
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return; // never lose a note being typed
    if (!panel.hidden) return; // Escape belongs to the open highlight panel first
    closePage();
  };
  document.addEventListener('keydown', onEscape);
  outlet.append(el('article', { class: 'aff-page' },
    el('div', { class: 'aff-page__head' },
      el('p', { class: 'aff-page__label', text: isToday ? 'Today\u2019s affirmation' : 'Earlier affirmation' }),
      closeBtn),
    el('h1', { class: 'aff-page__title', text: e.title }),
    textEl,
    panel,
    el('div', { class: 'aff-page__rule', 'aria-hidden': 'true' }),
    el('section', { 'aria-labelledby': 'aff-refs-h' },
      el('h2', { class: 'aff-h2', id: 'aff-refs-h', text: 'Scripture' }),
      el('ul', { class: 'aff-refs' }, ...e.refs.map((r) => el('li', { text: r })))),
    keepRow, noteHost, shareRow, nav, archive));
  /* leave the selection listener behind when the page is replaced */
  const watch = setInterval(() => { if (!outlet.isConnected || !textEl.isConnected) { stopWatching(); clearInterval(watch); document.removeEventListener('keydown', onEscape); } }, 1000);
  outlet.scrollTop = 0; window.scrollTo(0, 0);
}
