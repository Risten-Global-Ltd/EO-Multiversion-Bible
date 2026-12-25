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
  async function onCopy() { toast((await copyText(shareBody(e))) ? 'Copied' : 'Could not copy'); }
  async function onShare() {
    const r = await shareText(e.title, `${shareBody(e)}\n\nThe EO Multiversion Bible \u00b7 eobibles.com`);
    if (r === 'copied') toast('Copied'); else if (r === 'failed') toast('Could not share');
  }

  const act = (label, ic, fn) => el('button', { class: 'aff-act', onclick: fn },
    el('span', { class: 'aff-act__icon', html: icon(ic), 'aria-hidden': 'true' }), el('span', { text: label }));

  const actions = el('div', { class: 'aff-actions' });
  if (listenBtn) actions.append(listenBtn);
  actions.append(act('Copy', 'copy', onCopy), act('Share', 'share', onShare));

  const nav = el('nav', { class: 'aff-nav', 'aria-label': 'Affirmation navigation' });
  if (before) nav.append(el('button', { class: 'aff-nav__btn', onclick: () => navigate(`#/affirmation/${before.n}`) },
    el('span', { class: 'aff-nav__kicker', text: 'Previous affirmation' }), el('span', { text: before.title })));
  if (!isToday) nav.append(el('button', { class: 'aff-nav__btn aff-nav__btn--today', onclick: () => navigate('#/affirmation') },
    el('span', { class: 'aff-nav__kicker', text: 'Return to' }), el('span', { text: 'Today\u2019s affirmation' })));

  const archive = prior.length ? el('section', { class: 'aff-archive', 'aria-labelledby': 'aff-archive-h' },
    el('h2', { class: 'aff-h2', id: 'aff-archive-h', text: 'Earlier affirmations' }),
    el('ul', { class: 'aff-archive__list' },
      ...prior.map((p) => el('li', {}, el('button', { class: 'aff-archive__item', onclick: () => navigate(`#/affirmation/${p.n}`), text: p.title }))))) : null;

  outlet.append(el('article', { class: 'aff-page' },
    el('p', { class: 'aff-page__label', text: isToday ? 'Today\u2019s affirmation' : 'Earlier affirmation' }),
    el('p', { class: 'aff-page__eyebrow', 'aria-hidden': 'true', text: 'AFFIRMATION' }),
    el('h1', { class: 'aff-page__title', text: e.title }),
    el('p', { class: 'aff-page__text', id: 'aff-text', text: e.text }),
    el('div', { class: 'aff-page__rule', 'aria-hidden': 'true' }),
    el('section', { 'aria-labelledby': 'aff-refs-h' },
      el('h2', { class: 'aff-h2', id: 'aff-refs-h', text: 'Scripture' }),
      el('ul', { class: 'aff-refs' }, ...e.refs.map((r) => el('li', { text: r })))),
    actions, nav, archive));
  outlet.scrollTop = 0; window.scrollTo(0, 0);
}
