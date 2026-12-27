/* back-stack.js — remembers the screens you came through, so "Back" returns to the one before.
 *
 * The app keeps its route in memory (see app.js), so the browser has no history to step through.
 * This is a short list kept for the session (survives a reload, gone when the app is closed).
 * Moving between chapters does not add to it: one tap on Back leaves the Reader.
 */
import * as bible from './bible-engine.js';
import { el, icon } from './ui.js';

const KEY = 'eo.back.v1';
const MAX = 30;
let go = null;

function load() {
  try {
    const a = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a.filter((e) => e && typeof e.route === 'string').slice(-MAX) : [];
  } catch { return []; }
}
let stack = load();
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(stack)); } catch { /* private mode */ } };

export const peek = () => stack[stack.length - 1] || null;
export const push = (route, y = 0) => { stack.push({ route, y: Math.max(0, Math.round(y)) }); stack = stack.slice(-MAX); save(); };
export const pop = () => { const e = stack.pop(); save(); return e || null; };
export const reset = () => { stack = []; save(); };
export const register = (fn) => { go = fn; };

const NAMES = {
  '': 'Home', library: 'Library', search: 'Search', study: 'Study', plans: 'Plans', daily: 'Daily Word',
  affirmation: 'Affirmation', audio: 'Listen', settings: 'Settings',
};

export function labelFor(route) {
  const [path] = String(route).replace(/^#?\/?/, '').split('?');
  const seg = path.split('/').filter(Boolean);
  if (seg[0] === 'read' && bible.book(seg[2])) return `${bible.book(seg[2]).name} ${parseInt(seg[3], 10) || 1}`;
  if (seg[0] === 'compare' && bible.book(seg[1])) return `Compare ${bible.book(seg[1]).name} ${parseInt(seg[2], 10) || 1}`;
  return NAMES[seg[0] || ''] || 'the previous page';
}

/** A "Back to ..." button naming where it will go, or null when there is nowhere to go back to. */
export function backButton(className) {
  const e = peek();
  if (!e) return null;
  const label = `Back to ${labelFor(e.route)}`;
  return el('button', { type: 'button', class: className, 'data-back': '', onclick: () => go && go() },
    el('span', { html: icon('chevronLeft'), 'aria-hidden': 'true', style: 'display:contents' }),
    el('span', { text: label }));
}
