/* settings.js — reading appearance and preferences, applied to the document root. */
import * as store from './storage.js';
import { isTranslation } from './bible-engine.js';

const DEFAULTS = {
  theme: 'auto',            // auto | day | sepia | night
  translation: 'webster',     // Webster's is the primary version
  textSize: 19,             // px, 15–30 (brief: Scripture 19–24)
  leading: 1.72,            // 1.4–2.2
  measure: 40,              // rem, 26–46 (about 65–70 characters a line)
  justify: false,
  verseLayout: 'separate',   // separate | flowing
  showHeadings: true,
  poetryLayout: 'lines',    // lines | prose
  greetingMode: 'auto',     // auto | morning | afternoon | evening
  readingVoice: null,       // a voiceURI, or null for the device default
  readingRate: 0.85,        // 0.1-2.0, how fast the Listen feature reads (any value the reader types)
  autoContinueListening: false,
  dailyReminder: { enabled: false, time: '05:00' },
};

let current = { ...DEFAULTS, ...store.get('settings', {}) };
if (!isTranslation(current.translation)) current.translation = DEFAULTS.translation;

/* Webster's is the primary version. A short-lived build moved readers to ASV
 * (it set the primaryAsvApplied flag); that is undone once here. Anyone who
 * chooses a version afterwards keeps their choice. */
if (!store.get('primaryWebsterRestored', false)) {
  if (store.get('primaryAsvApplied', false) && current.translation === 'asv') {
    current = { ...current, translation: 'webster' };
    store.set('settings', current);
  }
  store.set('primaryWebsterRestored', true);
}

const listeners = new Set();
const media = window.matchMedia('(prefers-color-scheme: dark)');

export const all = () => ({ ...current });
export const get = (k) => current[k];

export function set(key, value) {
  if (current[key] === value) return;
  current = { ...current, [key]: value };
  store.set('settings', current);
  apply();
  listeners.forEach((fn) => fn(key, value));
}

export function reset() {
  current = { ...DEFAULTS };
  store.set('settings', current);
  apply();
  listeners.forEach((fn) => fn('*', null));
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function resolvedTheme() {
  if (current.theme !== 'auto') return current.theme;
  return media.matches ? 'night' : 'day';
}

export function apply() {
  const root = document.documentElement;
  const theme = resolvedTheme();
  root.dataset.theme = theme;
  root.style.setProperty('--reading-size', `${current.textSize}px`);
  root.style.setProperty('--reading-leading', String(current.leading));
  root.style.setProperty('--reading-measure', `${current.measure}rem`);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'night' ? '#0B1529' : theme === 'sepia' ? '#F2EADC' : '#F8F6F0');
  }
}

media.addEventListener('change', () => {
  if (current.theme === 'auto') apply();
});

apply();
