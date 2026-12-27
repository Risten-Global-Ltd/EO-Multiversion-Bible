/* compare-view.js — the Compare workspace (#/compare/BOOK/CHAPTER?v=VERSE&t=id,id).
 * One chapter, several translations side by side: parallel columns on wide screens, each verse stacked with its
 * translation labels on phones. Choose which translations to show (at least two), step through chapters, and
 * copy a verse in every shown translation. Scripture is always inserted as text, never as markup. */
import { backButton } from './back-stack.js';
import * as bible from './bible-engine.js';
import * as settings from './settings.js';
import { el, clear, icon, toast, copyText } from './ui.js';

const KEY = 'eo.compare.translations';
const all = () => bible.TRANSLATIONS;
function chosen(fromUrl) {
  const ids = new Set(all().map((t) => t.id));
  let want = [];
  try { want = (fromUrl || localStorage.getItem(KEY) || '').split(',').filter((id) => ids.has(id)); } catch { /* storage may be unavailable */ }
  return want.length >= 2 ? want : all().map((t) => t.id);
}

export async function render(host, { bookId, chapter, verse, t }, navigate) {
  host.className = 'view cmpview';
  clear(host);
  const b = bible.book(bookId);
  const ref = `${b.name} ${chapter}`;
  document.title = `Compare ${ref} · EO Multiversion Bible`;
  let shown = chosen(t);
  const prev = bible.step(bookId, chapter, -1); const next = bible.step(bookId, chapter, 1);
  const go = (s) => navigate(`#/compare/${s.bookId}/${s.chapter}`);

  const backTop = backButton('backstrip__btn');
  if (backTop) host.append(el('div', { class: 'backstrip' }, backTop));
  host.append(el('header', { class: 'band cmpview__band' },
    el('p', { class: 'eyebrow', text: 'Compare translations' }),
    el('h1', { class: 'page-title', text: ref }),
    el('div', { class: 'cmpview__nav' },
      el('button', { class: 'btn btn--ghost', disabled: !prev, onclick: () => prev && go(prev), 'aria-label': 'Previous chapter' }, el('span', { html: icon('chevronLeft'), 'aria-hidden': 'true' }), el('span', { text: 'Previous' })),
      el('button', { class: 'btn btn--ghost', disabled: !next, onclick: () => next && go(next), 'aria-label': 'Next chapter' }, el('span', { text: 'Next' }), el('span', { html: icon('chevronRight'), 'aria-hidden': 'true' })),
      el('button', { class: 'btn btn--ghost', onclick: () => navigate(`#/read/${settings.get('translation')}/${bookId}/${chapter}`) }, el('span', { text: 'Read this chapter' })))));

  const pick = el('div', { class: 'cmpview__pick', role: 'group', 'aria-label': 'Translations to compare' });
  const grid = el('div', { class: 'cmp', role: 'table', 'aria-label': `${ref} in ${shown.length} translations` });
  host.append(pick, grid);

  let data = null;
  try {
    data = await Promise.all(all().map(async (tr) => {
      try { return [tr.id, (await bible.getChapter(tr.id, bookId, chapter)).verses]; } catch { return [tr.id, null]; }
    }));
  } catch { /* handled below */ }
  const byId = new Map(data || []);
  const count = Math.max(0, ...[...byId.values()].map((v) => (v ? v.length : 0)));
  if (!count) { grid.append(el('div', { class: 'empty' }, 'This chapter is not available offline yet.')); return; }

  const paint = () => {
    clear(pick); clear(grid);
    const trs = all().filter((x) => shown.includes(x.id));
    grid.style.setProperty('--n', String(trs.length));
    grid.setAttribute('aria-label', `${ref} in ${trs.length} translations`);
    for (const tr of all()) {
      const on = shown.includes(tr.id);
      pick.append(el('button', {
        type: 'button', class: 'speed-chip cmpview__chip', 'aria-pressed': String(on), text: tr.abbr,
        title: tr.name,
        onclick: () => {
          if (on && shown.length <= 2) { toast('Keep at least two translations'); return; }
          shown = on ? shown.filter((id) => id !== tr.id) : [...shown, tr.id];
          try { localStorage.setItem(KEY, shown.join(',')); } catch { /* optional */ }
          paint();
        },
      }));
    }
    grid.append(el('div', { class: 'cmp__head', role: 'row' }, el('span', { class: 'cmp__n', role: 'columnheader' }, el('span', { class: 'sr-only', text: 'Verse' })),
      ...trs.map((tr) => el('span', { class: 'cmp__th', role: 'columnheader' }, el('strong', { text: tr.abbr }), el('span', { text: tr.name })))));
    for (let i = 0; i < count; i += 1) {
      const n = i + 1;
      const row = el('div', { class: `cmp__row${verse === n ? ' is-focus' : ''}`, role: 'row', id: `cv${n}` },
        el('span', { class: 'cmp__n', role: 'rowheader', text: String(n) }),
        ...trs.map((tr) => {
          const text = byId.get(tr.id)?.[i];
          return el('p', { class: `cmp__cell${text ? '' : ' is-missing'}`, role: 'cell', dataset: { tr: tr.abbr }, text: text || (byId.get(tr.id) ? 'Not included in this translation.' : 'Not available offline yet.') });
        }),
        el('span', { class: 'cmp__act', role: 'cell' }, el('button', {
          type: 'button', class: 'cmp__copy', 'aria-label': `Copy verse ${n} in every shown translation`,
          onclick: async () => {
            const body = trs.map((tr) => `${tr.abbr}: ${byId.get(tr.id)?.[i] || '\u2014'}`).join('\n\n');
            toast(await copyText(`${ref}:${n}\n\n${body}`) ? 'Verse copied' : 'Could not copy');
          },
        }, el('span', { html: icon('copy'), 'aria-hidden': 'true' }))));
      grid.append(row);
    }
  };
  paint();
  if (verse) document.getElementById(`cv${verse}`)?.scrollIntoView({ block: 'center' });
}
