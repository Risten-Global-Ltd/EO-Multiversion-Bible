/* audio-view.js — Listen (#/audio): choose something to hear, then a proper player with progress, skip and speed.
 * Playback uses the device's own voices (see audio.js); nothing is downloaded or streamed. */
import * as bible from './bible-engine.js';
import * as settings from './settings.js';
import * as study from './study.js';
import * as audio from './audio.js';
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

  /* ---- player ---------------------------------------------------------- */
  let now = null;           // { title, subtitle, entries, next? }
  let index = 0; let state = 'idle';
  const player = el('section', { class: 'player', 'aria-label': 'Player', hidden: true });
  slotMedia('audio-listen', { sizes: '(min-width: 62rem) 920px, 100vw', className: 'player__media' }).then((m) => player.prepend(m));
  const kicker = el('p', { class: 'player__kicker', text: 'Now playing' });
  const title = el('p', { class: 'player__title' });
  const sub = el('p', { class: 'player__sub' });
  const fill = el('span', { class: 'player__fill' });
  const bar = el('div', { class: 'player__bar', role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': '0' }, fill);
  const count = el('p', { class: 'player__count', 'aria-live': 'off' });
  const btn = (label, ico, onclick, cls = '') => el('button', { class: `player__btn ${cls}`.trim(), 'aria-label': label, onclick }, el('span', { html: icon(ico), 'aria-hidden': 'true' }));
  const playBtn = btn('Play', 'play', () => toggle(), 'player__btn--main');
  const prevBtn = btn('Previous', 'chevronLeft', () => skip(-1));
  const nextBtn = btn('Next', 'chevronRight', () => skip(1));
  const stopBtn = btn('Stop', 'stop', () => stopAll());
  const controls = el('div', { class: 'player__controls' }, prevBtn, playBtn, nextBtn, stopBtn);
  player.append(el('div', { class: 'player__body' }, kicker, title, sub, bar, count, controls,
    el('div', { class: 'player__speed' }, speedControl({ compact: true }))));
  host.append(player);

  const paint = () => {
    player.hidden = !now;
    if (!now) return;
    title.textContent = now.title; sub.textContent = now.subtitle;
    const total = now.entries.length;
    bar.setAttribute('aria-valuemax', String(total)); bar.setAttribute('aria-valuenow', String(Math.min(index + 1, total)));
    fill.style.width = `${total ? Math.round(((index + (state === 'idle' ? 0 : 1)) / total) * 100) : 0}%`;
    count.textContent = `${Math.min(index + 1, total)} of ${total}`;
    const playing = state === 'speaking';
    playBtn.firstChild.innerHTML = icon(playing ? 'pause' : 'play');
    playBtn.setAttribute('aria-label', playing ? 'Pause' : state === 'paused' ? 'Resume' : 'Play');
    kicker.textContent = state === 'idle' ? 'Ready' : playing ? 'Now playing' : 'Paused';
  };

  function begin(item) {
    now = item; index = 0; state = 'speaking'; paint();
    audio.speak(item.entries, {
      voiceURI: settings.get('readingVoice'), rate: settings.get('readingRate'),
      onVerseStart: (entry) => { index = Math.max(0, item.entries.findIndex((e) => e.verse === entry.verse)); paint(); },
      onProblem: (m) => { state = 'idle'; paint(); toast(m); },
      onEnd: () => {
        if (now !== item) return;
        const nxt = item.next?.();
        state = 'idle'; index = item.entries.length - 1; paint();
        if (nxt && settings.get('autoContinueListening')) nxt.then((it) => it && begin(it));
      },
    });
  }
  function toggle() {
    if (!now) return;
    if (state === 'speaking') { audio.pause(); state = 'paused'; }
    else if (state === 'paused') { audio.resume(); state = 'speaking'; }
    else begin(now);
    paint();
  }
  function skip(dir) {
    if (!now || state === 'idle') return;
    const to = now.entries[Math.min(Math.max(index + dir, 0), now.entries.length - 1)];
    if (audio.jumpToVerse(to.verse)) { state = 'speaking'; index = now.entries.indexOf(to); paint(); }
  }
  function stopAll() { audio.stop(); state = 'idle'; index = 0; paint(); }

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
