/* mini-player.js — the persistent "now playing" bar.
 * Shown above the bottom navigation (beside the rail on large screens) while Listen audio is playing or paused,
 * on every screen except Listen itself, where the full player already is. It never covers the navigation, and
 * pages gain bottom padding while it is shown so Scripture and audio controls are never hidden behind it. */
import * as session from './listen-session.js';
import { el, icon } from './ui.js';

let bar; let titleEl; let subEl; let fill; let playBtn; let view = '';
let visible = false;

const iconBtn = (label, ico, onclick, cls = '') => el('button', {
  type: 'button', class: `mini__btn ${cls}`.trim(), 'aria-label': label, onclick,
}, el('span', { html: icon(ico), 'aria-hidden': 'true' }));

function paint({ now, index, state }) {
  const show = !!now && state !== 'idle' && view !== 'audio';
  if (show !== visible) {
    visible = show;
    bar.hidden = !show;
    document.body.classList.toggle('has-mini', show);
  }
  if (!now) return;
  titleEl.textContent = now.title;
  subEl.textContent = state === 'paused' ? `Paused \u00b7 ${now.subtitle}` : now.subtitle;
  const total = now.entries.length;
  fill.style.width = `${total ? Math.round(((index + 1) / total) * 100) : 0}%`;
  const playing = state === 'speaking';
  playBtn.firstChild.innerHTML = icon(playing ? 'pause' : 'play');
  playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Resume');
}

export function init(navigate) {
  if (bar) return;
  titleEl = el('span', { class: 'mini__title' });
  subEl = el('span', { class: 'mini__sub' });
  fill = el('span', { class: 'mini__fill' });
  playBtn = iconBtn('Pause', 'pause', () => session.toggle(), 'mini__btn--main');
  bar = el('section', { class: 'mini', 'aria-label': 'Now playing', hidden: true },
    el('div', { class: 'mini__progress', 'aria-hidden': 'true' }, fill),
    el('button', { type: 'button', class: 'mini__open', 'aria-label': 'Open the player', onclick: () => navigate('#/audio') },
      el('span', { class: 'mini__icon', html: icon('headphones'), 'aria-hidden': 'true' }),
      el('span', { class: 'mini__text' }, titleEl, subEl)),
    iconBtn('Previous', 'chevronLeft', () => session.skip(-1)),
    playBtn,
    iconBtn('Next', 'chevronRight', () => session.skip(1)),
    iconBtn('Stop and close', 'close', () => session.stop()));
  document.body.append(bar);
  session.subscribe(paint);
}

/** Called on every route so the bar steps aside on the Listen screen. */
export function setView(v) { view = v; paint(session.get()); }
