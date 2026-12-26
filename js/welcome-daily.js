/* /welcome: replaces the static Daily Word verse with today's verse, read from the Bible data (never from the image). */
import { todaysVerse } from './daily-verse.js';
import * as bible from './bible-engine.js';
import * as settings from './settings.js';

(async () => {
  const text = document.getElementById('w-daily-text'); const ref = document.getElementById('w-daily-ref');
  if (!text || !ref) return;
  try {
    const tr = settings.get('translation') || 'webster';
    const v = await todaysVerse(tr);
    if (!v.text) return;
    text.textContent = v.text;
    ref.textContent = `${v.ref} · ${bible.getTranslation(tr).abbr}`;
    text.closest('.w-daily')?.setAttribute('data-live', 'true');
  } catch { /* keep the static verse */ }
})();
