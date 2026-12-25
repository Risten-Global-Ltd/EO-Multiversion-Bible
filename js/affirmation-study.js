/* affirmation-study.js — what a person keeps from the daily affirmations.
 *
 * Saved entries, private notes and highlights, all keyed to the entry number
 * (never to a date). Everything stays on this device; nothing is sent anywhere.
 * Highlights are stored as character ranges of the entry text, so they survive a
 * reload, and always stay inside the text.
 */
import * as store from './storage.js';

export const COLOURS = ['gold', 'terracotta', 'teal', 'sage', 'navy'];
export const NOTE_MAX = 2000;

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const save = (k, v) => { store.set(k, v); listeners.forEach((fn) => fn(k)); };
const load = (k, d) => { const v = store.get(k, d); return v && typeof v === 'object' ? v : d; };

/* ---- saved ---------------------------------------------------------------- */
export const savedMap = () => load('affSaved', {});
export const isSaved = (n) => Boolean(savedMap()[n]);
export function toggleSaved(n) {
  const all = savedMap();
  if (all[n]) delete all[n]; else all[n] = { at: Date.now() };
  save('affSaved', all);
  return Boolean(all[n]);
}

/* ---- notes ---------------------------------------------------------------- */
export const notesMap = () => load('affNotes', {});
export const noteOf = (n) => notesMap()[n]?.text ?? '';
export function setNote(n, text) {
  const all = notesMap();
  const clean = String(text || '').trim().slice(0, NOTE_MAX);
  if (!clean) delete all[n]; else all[n] = { text: clean, at: Date.now() };
  save('affNotes', all);
  return clean;
}

/* ---- highlights ----------------------------------------------------------- */
export const highlightsMap = () => load('affHighlights', {});

/** Clean ranges: whole numbers, inside the text, sorted, valid colour, no overlaps. */
export function normalise(ranges, length) {
  const out = [];
  for (const r of ranges || []) {
    const s = Math.max(0, Math.floor(+r.s)); const e = Math.min(length, Math.floor(+r.e));
    if (!(e > s) || !COLOURS.includes(r.colour)) continue;
    out.push({ s, e, colour: r.colour });
  }
  out.sort((a, b) => a.s - b.s);
  const merged = [];
  for (const r of out) {
    const last = merged[merged.length - 1];
    if (last && r.s < last.e) { // overlap: the earlier range keeps its part, the later one starts after it
      if (r.e > last.e) merged.push({ ...r, s: last.e });
    } else merged.push(r);
  }
  return merged;
}

export const highlightsOf = (n, length = Infinity) => normalise(highlightsMap()[n] || [], length);

/** Add (or recolour) a range. Anything it covers is replaced; the rest of older ranges stays. */
export function addHighlight(n, s, e, colour, length) {
  if (!(e > s) || !COLOURS.includes(colour)) return highlightsOf(n, length);
  const kept = [];
  for (const r of highlightsOf(n, length)) {
    if (r.e <= s || r.s >= e) { kept.push(r); continue; }
    if (r.s < s) kept.push({ ...r, e: s });
    if (r.e > e) kept.push({ ...r, s: e });
  }
  kept.push({ s, e, colour });
  const next = normalise(kept, length);
  const all = highlightsMap(); all[n] = next; save('affHighlights', all);
  return next;
}

export function removeHighlight(n, s, e, length) {
  const kept = [];
  for (const r of highlightsOf(n, length)) {
    if (r.e <= s || r.s >= e) { kept.push(r); continue; }
    if (r.s < s) kept.push({ ...r, e: s });
    if (r.e > e) kept.push({ ...r, s: e });
  }
  const all = highlightsMap();
  if (kept.length) all[n] = normalise(kept, length); else delete all[n];
  save('affHighlights', all);
  return kept;
}

/** Everything that has been kept, newest activity first: [{ n, saved, note, highlights, at }]. */
export function kept() {
  const s = savedMap(); const nt = notesMap(); const h = highlightsMap();
  const ids = new Set([...Object.keys(s), ...Object.keys(nt), ...Object.keys(h).filter((k) => (h[k] || []).length)]);
  return [...ids].map((k) => ({
    n: Number(k), saved: Boolean(s[k]), note: nt[k]?.text || '', highlights: (h[k] || []).length,
    at: Math.max(s[k]?.at || 0, nt[k]?.at || 0),
  })).filter((x) => Number.isFinite(x.n)).sort((a, b) => b.at - a.at || b.n - a.n);
}

export const count = () => kept().length;
export function removeAll(n) {
  const s = savedMap(); delete s[n]; save('affSaved', s);
  const nt = notesMap(); delete nt[n]; save('affNotes', nt);
  const h = highlightsMap(); delete h[n]; save('affHighlights', h);
}
