/* library.js — choosing what to read.
 *
 *   The Bible  ->  Old Testament | New Testament  ->  Book  ->  Chapter
 *
 * Every level carries the version with it, so whichever translation you pick is
 * the one you land in. A filter box on both the top level and the testament
 * level lets a person jump straight to a book by typing a few letters, rather
 * than scrolling a 39- or 27-book list to find it.
 */
import * as bible from './bible-engine.js';
import * as settings from './settings.js';
import * as study from './study.js';
import { slotMedia } from './visual-slot.js';
import { el, clear, icon, toast } from './ui.js';

export const TESTAMENTS = {
  OT: {
    id: 'OT',
    name: 'Old Testament',
    blurb: 'Law, history, poetry and the prophets.',
    span: 'Genesis to Malachi',
  },
  NT: {
    id: 'NT',
    name: 'New Testament',
    blurb: 'Gospels, Acts, the letters and Revelation.',
    span: 'Matthew to Revelation',
  },
};

/* The books in reading order, grouped the way people look for them. Names only; the text is never touched. */
export const GROUPS = {
  OT: [
    { label: 'The Law', ids: ['GEN', 'EXO', 'LEV', 'NUM', 'DEU'] },
    { label: 'History', ids: ['JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST'] },
    { label: 'Poetry and wisdom', ids: ['JOB', 'PSA', 'PRO', 'ECC', 'SNG'] },
    { label: 'The major prophets', ids: ['ISA', 'JER', 'LAM', 'EZK', 'DAN'] },
    { label: 'The minor prophets', ids: ['HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'] },
  ],
  NT: [
    { label: 'The Gospels and Acts', ids: ['MAT', 'MRK', 'LUK', 'JHN', 'ACT'] },
    { label: 'Letters of Paul', ids: ['ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM'] },
    { label: 'General letters', ids: ['HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD'] },
    { label: 'Revelation', ids: ['REV'] },
  ],
};

const ago = (ts) => {
  if (!ts) return '';
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
};

/** One testament as an editorial section: a slim image band, then the books in their groups. */
function testamentSection(t, navigate, { link = true } = {}) {
  const all = bible.booksIn(t.id);
  const chapters = all.reduce((a, b) => a + b.chapters.length, 0);
  const head = el('header', { class: `lib-head lib-head--${t.id.toLowerCase()}` });
  slotMedia(t.id === 'OT' ? 'library-old-testament' : 'library-new-testament', { sizes: '(min-width: 62rem) 900px, 100vw', className: 'lib-head__media' })
    .then((m) => head.prepend(m));
  head.append(el('div', { class: 'lib-head__text' },
    el('h2', { class: 'lib-head__name', id: `lib-${t.id}`, text: t.name }),
    el('p', { class: 'lib-head__meta', text: `${all.length} books \u00b7 ${chapters} chapters \u00b7 ${t.span}` })));
  const sec = el('section', { class: 'lib-test', 'aria-labelledby': `lib-${t.id}`, id: `testament-${t.id}` }, head);
  const groups = el('div', { class: 'lib-groups' });
  for (const g of GROUPS[t.id]) {
    const books = g.ids.map((id) => bible.book(id)).filter(Boolean);
    if (!books.length) continue;
    groups.append(el('div', { class: 'lib-group' },
      el('h3', { class: 'lib-group__name', text: g.label }),
      el('div', { class: 'lib-group__books' }, ...books.map((b) => bookRow(b, navigate, false)))));
  }
  sec.append(groups);
  if (link) sec.append(el('p', { class: 'lib-test__more' }, el('button', { class: 'lib-link', onclick: () => navigate(`#/library/${t.id}`) }, `Open the ${t.name} on its own page`)));
  return sec;
}

export function render(host, params, navigate) {
  host.className = 'view';
  clear(host);
  const level = params.level;
  if (level === 'book') renderChapters(host, params.bookId, navigate);
  else if (level === 'OT' || level === 'NT') renderBooks(host, level, navigate);
  else renderHome(host, navigate);
}

/* ---- version picker, shared by every level -------------------------------- */
function versionPicker(onChange) {
  const wrap = el('div', { class: 'versions versions--six', role: 'group', 'aria-label': 'Bible version' });
  const paint = () => {
    for (const b of wrap.querySelectorAll('.version')) {
      b.setAttribute('aria-pressed', String(b.dataset.tr === settings.get('translation')));
    }
  };
  const groups = [
    { label: 'Classic', ids: ['asv', 'webster', 'ylt'] },
    { label: 'Modern', ids: ['bsb', 'webbe'] },
  ];
  for (const g of groups) {
    const set = bible.TRANSLATIONS.filter((t) => g.ids.includes(t.id));
    if (!set.length) continue;
    const soon = g.label === 'Classic' && bible.SHOW_UPCOMING ? bible.UPCOMING : [];
    wrap.append(el('span', { class: 'version-group', style: 'grid-column:1/-1', text: g.label }));
    for (const t of set) {
      wrap.append(el('button', {
        class: 'version', dataset: { tr: t.id },
        onclick: () => {
          settings.set('translation', t.id);
          paint();
          toast(`${t.abbr} — ${t.name}`);
          if (onChange) onChange();
        },
      },
        el('span', { class: 'version__abbr', text: t.abbr }),
        el('span', { class: 'version__name', text: t.name })
      ));
    }
    for (const t of soon) {
      wrap.append(el('div', { class: 'version version--soon', 'aria-disabled': 'true' },
        el('span', { class: 'version__abbr', text: t.abbr }),
        el('span', { class: 'version__name', text: 'Coming soon' })));
    }
  }
  paint();
  return wrap;
}

/* ---- book filter, shared by the top level and each testament -------------
 * Matches on book name, its 3–4 letter canon id, and common typed shorthand
 * (spaces and punctuation stripped), so "1cor", "1 cor" and "corinthians"
 * all find 1 Corinthians. Filtering is instant client-side work over at most
 * 39 items, so it runs on every keystroke with no debounce needed.
 */
function normalise(s) {
  return s.toLowerCase().replace(/[.\s]/g, '');
}

function matches(book, query) {
  if (!query) return true;
  const q = normalise(query);
  return normalise(book.name).includes(q) || normalise(book.id).includes(q);
}

/**
 * onFilter(query) re-renders whatever the query should affect. onEnter()
 * fires when the person presses Enter, so a single confident match can be
 * opened straight from the keyboard.
 */
function filterBox(placeholder, onFilter, onEnter) {
  const wrap = el('div', { class: 'book-filter' });
  const input = el('input', {
    type: 'search', placeholder, 'aria-label': placeholder,
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go',
  });
  const clearBtn = el('button', {
    class: 'book-filter__clear', html: icon('close'), 'aria-label': 'Clear',
    hidden: true, onclick: () => { input.value = ''; clearBtn.hidden = true; onFilter(''); input.focus(); },
  });
  input.addEventListener('input', () => {
    clearBtn.hidden = !input.value;
    onFilter(input.value);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') onEnter?.(input.value); });
  wrap.append(
    el('span', { class: 'book-filter__icon', html: icon('search'), 'aria-hidden': 'true' }),
    input, clearBtn
  );
  return wrap;
}

function bookRow(b, navigate, showTestamentTag) {
  return el('button', {
    class: 'book-row',
    onclick: () => navigate(`#/library/book/${b.id}`),
  },
    el('span', { class: 'book-row__name', text: b.name }),
    el('span', { class: 'book-row__id', text: b.id, 'aria-hidden': 'true' }),
    showTestamentTag && el('span', { class: 'book-row__tag', text: b.testament }),
    el('span', { class: 'book-row__ch', text: String(b.chapters.length) }),
    el('span', { class: 'sr-only', text: ' chapters' })
  );
}

const noMatches = (query) => el('div', { class: 'empty', style: 'margin-top:1rem' },
  `No book matches “${query}”.`);

/* ---- level 1: the whole Bible, both testaments on one page ----------------- */
function renderHome(host, navigate) {
  document.title = 'Bible · EO Multiversion Bible';

  host.append(el('header', { class: 'band' },
    el('p', { class: 'eyebrow', text: 'The Bible' }),
    el('h1', { class: 'page-title', text: 'Sixty-six books' })));

  /* Continue reading: only a real saved position, never an invented one. */
  const pos = study.position();
  if (pos && bible.book(pos.bookId)) {
    const t = bible.getTranslation(pos.translation);
    host.append(el('button', { class: 'lib-continue', onclick: () => navigate(`#/read/${pos.translation}/${pos.bookId}/${pos.chapter}`) },
      el('span', { class: 'lib-continue__text' },
        el('span', { class: 'lib-continue__label', text: 'Continue reading' }),
        el('span', { class: 'lib-continue__ref', text: bible.formatRef(pos.bookId, pos.chapter) }),
        el('span', { class: 'lib-continue__meta', text: `${t.abbr} \u00b7 ${ago(pos.at)}` })),
      el('span', { class: 'lib-continue__go', html: icon('chevronRight') })));
  }

  const sections = el('div', { class: 'lib-sections' });
  sections.append(testamentSection(TESTAMENTS.OT, navigate), testamentSection(TESTAMENTS.NT, navigate));

  const results = el('div', { class: 'books', style: 'margin-top:1rem' });
  const allBooks = bible.books();

  const jump = el('div', { class: 'lib-jump', role: 'group', 'aria-label': 'Jump to a testament' },
    ...['OT', 'NT'].map((id) => el('button', {
      class: 'lib-jump__btn', text: TESTAMENTS[id].name,
      onclick: () => document.getElementById(`testament-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
    })));

  function paint(query) {
    const on = !query.trim();
    sections.hidden = !on; jump.hidden = !on; results.hidden = on;
    if (on) return;
    clear(results);
    const found = allBooks.filter((b) => matches(b, query));
    if (!found.length) { results.append(noMatches(query)); return; }
    for (const b of found) results.append(bookRow(b, navigate, true));
  }

  function openBest(query) {
    const found = allBooks.filter((b) => matches(b, query));
    if (found.length === 1) navigate(`#/library/book/${found[0].id}`);
  }

  host.append(el('p', { class: 'eyebrow', style: 'margin:1.25rem 0 .5rem', text: 'Find a book' }));
  host.append(filterBox('Find a book \u2014 try \u201cgenesis\u201d or \u201crom\u201d', paint, openBest));
  host.append(jump, sections, results);
  results.hidden = true;

  host.append(el('p', { class: 'eyebrow', style: 'margin:2rem 0 .5rem', text: 'Version' }));
  host.append(versionPicker());

  host.append(el('div', { class: 'ad-slot', 'data-slot': 'library', 'aria-hidden': 'true', hidden: true },
    el('span', { class: 'ad-footnote__label', text: 'Advertisement' }),
    el('div', { class: 'ad-slot__body' })));
}

/* ---- level 2: books within a testament ------------------------------------ */
function renderBooks(host, testament, navigate) {
  const t = TESTAMENTS[testament];
  document.title = `${t.name} · EO Multiversion Bible`;

  host.append(el('header', { class: 'band' },
    backButton('The Bible', () => navigate('#/library')),
    el('p', { class: 'eyebrow', text: 'Testament' }),
    el('h1', { class: 'page-title', text: t.name }),
    el('p', { class: 'page-sub', text: t.blurb })));

  const books = bible.booksIn(testament);
  const list = el('div', { class: 'books' });
  const empty = el('div', {});
  const grouped = testamentSection(t, navigate, { link: false });
  grouped.querySelector('.lib-head')?.remove();

  function paint(query) {
    const on = !query.trim();
    grouped.hidden = !on; list.hidden = on;
    clear(list); clear(empty);
    if (on) return;
    const found = books.filter((b) => matches(b, query));
    if (!found.length) { empty.append(noMatches(query)); return; }
    for (const b of found) list.append(bookRow(b, navigate, false));
  }

  function openBest(query) {
    const found = books.filter((b) => matches(b, query));
    if (found.length === 1) navigate(`#/library/book/${found[0].id}`);
  }

  host.append(el('p', { class: 'eyebrow', style: 'margin:1.25rem 0 .5rem', text: 'Find a book' }));
  host.append(filterBox(`Find a book in the ${t.name}`, paint, openBest));
  host.append(grouped, list, empty);
  paint('');

  host.append(el('p', { class: 'eyebrow', style: 'margin:2rem 0 .5rem', text: 'Version' }));
  host.append(versionPicker());
}

/* ---- level 3: chapters within a book --------------------------------------- */
function renderChapters(host, bookId, navigate) {
  const b = bible.book(bookId);
  if (!b) { navigate('#/library'); return; }
  document.title = `${b.name} · EO Multiversion Bible`;

  const t = TESTAMENTS[b.testament];
  host.append(el('header', { class: 'band' },
    backButton(t.name, () => navigate(`#/library/${b.testament}`)),
    el('p', { class: 'eyebrow', text: t.name }),
    el('h1', { class: 'page-title', text: b.name }),
    el('p', {
      class: 'page-sub',
      text: `${b.chapters.length} ${b.chapters.length === 1 ? 'chapter' : 'chapters'} · `
          + `${b.chapters.reduce((a, c) => a + c, 0)} verses`,
    })));

  host.append(el('button', {
    class: 'book-link',
    onclick: () => navigate(`#/read/${settings.get('translation')}/${b.id}/1`),
  },
    el('span', { text: `Read ${b.name} from the start` }),
    el('span', { html: icon('chevronRight'), style: 'display:contents' })));

  host.append(el('p', { class: 'eyebrow', style: 'margin:1.5rem 0 .5rem', text: 'Version' }));
  host.append(versionPicker(() => render(host, { level: 'book', bookId }, navigate)));

  host.append(el('p', { class: 'eyebrow', style: 'margin:1.5rem 0 .5rem', text: 'Chapter' }));
  const grid = el('div', { class: 'chapters', role: 'group', 'aria-label': `Chapters of ${b.name}` });
  for (let c = 1; c <= b.chapters.length; c++) {
    grid.append(el('button', {
      class: 'chip', text: String(c),
      'aria-label': `${b.name} chapter ${c}`,
      onclick: () => navigate(`#/read/${settings.get('translation')}/${b.id}/${c}`),
    }));
  }
  host.append(grid);
}

const backButton = (label, onclick) => el('button', {
  class: 'btn btn--ghost back', onclick, 'aria-label': `Back to ${label}`,
},
  el('span', { html: icon('chevronLeft'), style: 'display:contents' }),
  el('span', { text: label })
);
