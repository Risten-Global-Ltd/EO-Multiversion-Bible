/* audio-view.js — Listen (#/audio): choose something to hear, then a proper player with progress, skip and speed.
 * Playback uses the device's own voices (see audio.js); nothing is downloaded or streamed. */
import * as bible from './bible-engine.js';
import * as settings from './settings.js';
import * as study from './study.js';
import * as audio from './audio.js';
import * as session from './listen-session.js';
import * as daily from './affirmations.js';
import { todaysVerse, cleanVerse } from './daily-verse.js';
import { slotMedia } from './visual-slot.js';
import { speedControl } from './speed-control.js';
import { el, clear, icon, toast } from './ui.js';

/* A long passage is read in sentence-sized pieces so it can pause, skip and show progress. */
function chunks(text) {
  const out = []; let cur = '';
  for (const s of String(text).split(/(?<=[.!?])\s+/)) {
    cur = cur ? `${cur} ${s}` : s;
    if (cur.length >= 110) { out.push(cur); cur = ''; }
  }
  if (cur) out.push(cur);
  return out.map((t, i) => ({ verse: i + 1, text: t }));
}

export async function render(host, params, navigate) {
  host.className = 'view';
  clear(host);
  document.title = 'Listen · EO Multiversion Bible';
  const tr = settings.get('translation');
  const supported = audio.isSupported();

  host.append(el('header', { class: 'band' },
    el('p', { class: 'eyebrow', text: 'Audio' }),
    el('h1', { class: 'page-title', text: 'Listen' }),
    el('p', { class: 'page-sub', text: 'Scripture and affirmations read aloud in your device\u2019s own voice.' })));

  if (!supported) {
    host.append(el('div', { class: 'empty' }, 'This browser can\u2019t read aloud. Try Safari, Chrome or Edge.'));
    return;
  }

  /* ---- player (state lives in listen-session.js so it survives leaving this page) ---------------------- */
  const player = el('section', { class: 'player', 'aria-label': 'Player', hidden: true });
  slotMedia('audio-listen', { sizes: '(min-width: 62rem) 920px, 100vw', className: 'player__media' }).then((m) => player.prepend(m));
  const kicker = el('p', { class: 'player__kicker', text: 'Now playing' });
  const title = el('p', { class: 'player__title' });
  const sub = el('p', { class: 'player__sub' });
  const line = el('p', { class: 'player__line', 'aria-live': 'off' });
  const scrub = el('input', {
    type: 'range', class: 'player__scrub', min: '0', max: '0', step: '1', value: '0', 'aria-label': 'Position',
    oninput: (e) => { scrubbing = true; count.textContent = `${+e.target.value + 1} of ${total()}`; },
    onchange: (e) => { scrubbing = false; session.seek(+e.target.value); },
  });
  const count = el('p', { class: 'player__count', 'aria-live': 'off' });
  let scrubbing = false;
  const total = () => session.get().now?.entries.length || 0;
  const btn = (label, ico, onclick, cls = '') => el('button', { class: `player__btn ${cls}`.trim(), 'aria-label': label, onclick }, el('span', { html: icon(ico), 'aria-hidden': 'true' }));
  const playBtn = btn('Play', 'play', () => session.toggle(), 'player__btn--main');
  const controls = el('div', { class: 'player__controls' },
    btn('Previous', 'chevronLeft', () => session.skip(-1)), playBtn,
    btn('Next', 'chevronRight', () => session.skip(1)), btn('Stop', 'stop', () => session.stop()));
  player.append(el('div', { class: 'player__body' }, kicker, title, sub, line, scrub, count, controls,
    el('div', { class: 'player__speed' }, speedControl({ compact: true }))));
  host.append(player);

  const paint = ({ now, index, state }) => {
    player.hidden = !now;
    if (!now) return;
    title.textContent = now.title; sub.textContent = now.subtitle;
    const n = now.entries.length;
    line.textContent = now.entries[Math.min(index, n - 1)]?.text || '';
    scrub.max = String(Math.max(0, n - 1));
    if (!scrubbing) { scrub.value = String(Math.min(index, n - 1)); count.textContent = `${Math.min(index + 1, n)} of ${n}`; }
    scrub.style.setProperty('--p', `${n > 1 ? Math.round((Math.min(index, n - 1) / (n - 1)) * 100) : 100}%`);
    scrub.setAttribute('aria-valuetext', `${Math.min(index + 1, n)} of ${n}`);
    const playing = state === 'speaking';
    playBtn.firstChild.innerHTML = icon(playing ? 'pause' : 'play');
    playBtn.setAttribute('aria-label', playing ? 'Pause' : state === 'paused' ? 'Resume' : 'Play');
    kicker.textContent = state === 'idle' ? 'Ready' : playing ? 'Now playing' : 'Paused';
  };
  let off = () => {};
  off = session.subscribe((st) => { if (!host.isConnected) { off(); return; } paint(st); });
  const begin = (item) => session.begin(item);

  /* ---- what to hear ----------------------------------------------------- */
  async function chapterItem(translation, bookId, chapter) {
    const c = await bible.getChapter(translation, bookId, chapter);
    const entries = c.verses.map((t, i) => ({ verse: i + 1, text: cleanVerse(t) })).filter((e) => e.text);
    return {
      title: `${bible.bookName(bookId)} ${chapter}`, subtitle: bible.getTranslation(translation).name, entries,
      next: () => { const s = bible.step(bookId, chapter, 1); return s ? chapterItem(translation, s.bookId, s.chapter) : Promise.resolve(null); },
    };
  }
  const choices = [];
  choices.push({ label: 'Daily Word', note: 'Today\u2019s verse', ico: 'sunrise', make: async () => {
    const v = await todaysVerse(tr);
    return { title: v.ref, subtitle: `Daily Word \u00b7 ${bible.getTranslation(tr).abbr}`, entries: [{ verse: 1, text: v.text }].filter((e) => e.text) };
  } });
  let longAff = null;
  try { longAff = daily.entryFor(await daily.loadDaily()); } catch { /* offline */ }
  if (longAff) choices.push({ label: 'Today\u2019s affirmation', note: longAff.title, ico: 'star', make: async () => ({ title: longAff.title, subtitle: 'Affirmation', entries: chunks(longAff.text) }) });
  const pos = study.position();
  if (pos && bible.book(pos.bookId)) {
    choices.push({ label: 'Continue reading', note: `${bible.formatRef(pos.bookId, pos.chapter)} \u00b7 ${bible.getTranslation(pos.translation).abbr}`, ico: 'book', make: () => chapterItem(pos.translation, pos.bookId, pos.chapter) });
  }
  choices.push({ label: 'John 1', note: 'The Gospel of John, from the start', ico: 'book', make: () => chapterItem(tr, 'JHN', 1) });
  choices.push({ label: 'Psalm 23', note: 'A psalm to rest in', ico: 'book', make: () => chapterItem(tr, 'PSA', 23) });

  const list = el('ul', { class: 'listen-list' });
  for (const c of choices) {
    list.append(el('li', {}, el('button', { class: 'listen-item', onclick: async () => {
      try { const item = await c.make(); if (!item.entries.length) { toast('Nothing to read yet'); return; } begin(item); player.scrollIntoView({ block: 'nearest' }); }
      catch { toast('That is not available offline yet'); }
    } },
      el('span', { class: 'listen-item__icon', html: icon(c.ico), 'aria-hidden': 'true' }),
      el('span', { class: 'listen-item__text' }, el('span', { class: 'listen-item__label', text: c.label }), el('span', { class: 'listen-item__note', text: c.note })),
      el('span', { class: 'listen-item__go', html: icon('play'), 'aria-hidden': 'true' }))));
  }
  host.append(el('h2', { class: 'listen-h', text: 'Choose what to hear' }), list,
    el('p', { class: 'listen-more' }, el('button', { class: 'lib-link', onclick: () => navigate('#/library') }, 'Choose any chapter in the Bible'),
      el('span', { class: 'listen-more__hint', text: ' and press Listen.' })));
}
