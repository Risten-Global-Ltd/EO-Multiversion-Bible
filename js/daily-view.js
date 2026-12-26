/* daily-view.js — the Daily Word screen (#/daily): today's verse, full height, over a replaceable image slot.
 * The verse is read from the chosen translation's own data; the image carries no text. */
import * as bible from './bible-engine.js';
import * as settings from './settings.js';
import * as store from './storage.js';
import * as audio from './audio.js';
import { todaysVerse } from './daily-verse.js';
import { slotMedia } from './visual-slot.js';
import { el, clear, icon, toast, shareText } from './ui.js';
import { openShare } from './share-sheet.js';
import * as card from './affirmation-image.js';

const key = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const longDate = (d = new Date()) => {
  const n = d.getDate();
  const suffix = (n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${d.toLocaleDateString('en-GB', { weekday: 'long' })} ${n}${suffix} ${d.toLocaleDateString('en-GB', { month: 'long' })}`;
};

export async function render(host, params, navigate) {
  host.className = 'view view--daily';
  clear(host);
  document.title = 'Daily Word · EO Multiversion Bible';
  const tr = settings.get('translation');
  const v = await todaysVerse(tr);
  const abbr = bible.getTranslation(tr).abbr;

  const page = el('section', { class: 'dword', 'aria-labelledby': 'daily-h' });
  page.append(el('div', { class: 'dword__shade', 'aria-hidden': 'true' }));
  slotMedia('daily-word-app', { sizes: '100vw', eager: true, className: 'dword__media' }).then((m) => page.prepend(m));

  let speaking = false;
  const listen = el('button', { class: 'dword__act', 'aria-pressed': 'false', 'aria-label': 'Listen' }, el('span', { html: icon('speaker'), 'aria-hidden': 'true' }), el('span', { text: 'Listen' }));
  const paint = () => {
    listen.setAttribute('aria-pressed', String(speaking));
    listen.firstChild.innerHTML = icon(speaking ? 'pause' : 'speaker');
    listen.lastChild.textContent = speaking ? 'Pause' : 'Listen';
  };
  listen.addEventListener('click', () => {
    if (!audio.isSupported()) { toast('This browser can\u2019t read aloud'); return; }
    if (speaking && audio.isSpeaking() && !audio.isPaused()) { audio.pause(); speaking = false; paint(); return; }
    if (audio.isPaused()) { audio.resume(); speaking = true; paint(); return; }
    speaking = true; paint();
    audio.speak([{ verse: v.verse, text: `${v.text} ${v.ref}.` }], { voiceURI: settings.get('readingVoice'), rate: settings.get('readingRate'), onEnd: () => { speaking = false; paint(); } });
  });

  const share = el('button', { class: 'dword__act', 'aria-label': 'Share', onclick: async () => {
    const text = `\u201c${v.text}\u201d\n\u2014 ${v.ref} (${abbr})\n\nThe EO Multiversion Bible \u00b7 eobibles.com`;
    try {
      openShare({ title: v.ref, text, fileName: card.fileName(v.ref), makeImage: () => card.renderVerseCard({ ref: v.ref, text: v.text, abbr }) });
    } catch {
      const r = await shareText(v.ref, text);
      if (r === 'copied') toast('Copied'); else if (r === 'failed') toast('Could not share');
    }
  } }, el('span', { html: icon('share'), 'aria-hidden': 'true' }), el('span', { text: 'Share' }));

  const done = () => store.get('dailyVerseSeen', null) === key();
  const amen = el('button', { class: 'dword__amen', 'aria-pressed': String(done()), onclick: () => {
    if (!done()) { store.set('dailyVerseSeen', key()); toast('Amen. Have a blessed day.'); }
    amen.setAttribute('aria-pressed', 'true');
  } }, 'Amen');

  page.append(el('div', { class: 'dword__body' },
    el('p', { class: 'dword__date', text: longDate() }),
    el('h1', { class: 'dword__title', id: 'daily-h', text: 'Daily Word' }),
    el('blockquote', { class: 'dword__verse' }, el('p', { text: v.text ? `\u201c${v.text}\u201d` : 'This verse is available once its book has been downloaded.' })),
    el('p', { class: 'dword__ref', text: `${v.ref} \u00b7 ${abbr}` }),
    el('div', { class: 'dword__actions' }, listen, share, amen)));
  host.append(page);

  host.append(el('div', { class: 'dword__more' },
    el('button', { class: 'dword__link', onclick: () => navigate(`#/read/${tr}/${v.bookId}/${v.chapter}?v=${v.verse}`) },
      el('span', { class: 'dword__link-label', text: 'Read in context' }), el('span', { class: 'dword__link-name', text: `${bible.bookName(v.bookId)} ${v.chapter}` }), el('span', { html: icon('chevronRight'), 'aria-hidden': 'true' })),
    el('button', { class: 'dword__link', onclick: () => navigate('#/affirmation') },
      el('span', { class: 'dword__link-label', text: 'Today' }), el('span', { class: 'dword__link-name', text: 'Today\u2019s affirmation' }), el('span', { html: icon('chevronRight'), 'aria-hidden': 'true' }))));
}
