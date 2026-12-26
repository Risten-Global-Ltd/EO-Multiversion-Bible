/* listen-session.js — the one "now playing" session behind the Listen screen and the mini-player.
 *
 * It lives for the whole visit, so audio started on Listen keeps playing while the person moves about the app.
 * Playback itself is the device's own voice (audio.js). The session notices when something else takes over the
 * speech engine (the reader's Listen button, the Today card) and quietly lets go, so the mini-player never
 * claims audio that is no longer playing. */
import * as audio from './audio.js';
import * as settings from './settings.js';
import { toast } from './ui.js';

const subs = new Set();
let now = null;          // { title, subtitle, entries: [{ verse, text }], next?: () => Promise<item|null> }
let index = 0;
let state = 'idle';      // 'idle' | 'speaking' | 'paused'
let epoch = -1;
let watch = null;

export const get = () => ({ now, index, state });
const emit = () => { for (const f of [...subs]) f(get()); };

export function subscribe(fn) { subs.add(fn); fn(get()); return () => subs.delete(fn); }

/** True while this session's audio is the thing currently playing or paused. */
export const owns = () => !!now && state !== 'idle' && audio.takeoverCount() === epoch;

function guard() {
  clearInterval(watch);
  watch = setInterval(() => {
    if (state !== 'idle' && audio.takeoverCount() !== epoch) release();
    if (state === 'idle') { clearInterval(watch); watch = null; }
  }, 700);
}

/** Lets go without touching the audio: someone else is about to use the engine. */
export function release() {
  if (state === 'idle') return;
  state = 'idle'; emit();
}

export function begin(item) {
  now = item; index = 0; state = 'speaking';
  audio.speak(item.entries, {
    voiceURI: settings.get('readingVoice'), rate: settings.get('readingRate'),
    onVerseStart: (entry) => {
      if (now !== item) return;
      index = Math.max(0, item.entries.findIndex((e) => e.verse === entry.verse)); emit();
    },
    onProblem: (message) => { if (now !== item) return; state = 'idle'; emit(); toast(message); },
    onEnd: () => {
      if (now !== item) return;
      const nxt = item.next?.();
      state = 'idle'; index = Math.max(0, item.entries.length - 1); emit();
      if (nxt && settings.get('autoContinueListening')) nxt.then((it) => { if (it && now === item) begin(it); });
    },
  });
  epoch = audio.takeoverCount();
  guard(); emit();
}

export function toggle() {
  if (!now) return;
  if (state === 'speaking') { audio.pause(); state = 'paused'; }
  else if (state === 'paused') { audio.resume(); state = 'speaking'; }
  else begin(now);
  emit();
}

/** Jump to entry number `to` (0-based) and carry on from there. */
export function seek(to) {
  if (!now || state === 'idle') return;
  const entry = now.entries[Math.min(Math.max(to, 0), now.entries.length - 1)];
  if (audio.jumpToVerse(entry.verse)) { state = 'speaking'; index = now.entries.indexOf(entry); emit(); }
}
export const skip = (dir) => seek(index + dir);

export function stop() {
  if (state !== 'idle') audio.stop();
  state = 'idle'; index = 0; emit();
}
