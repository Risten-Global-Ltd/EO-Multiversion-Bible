/* home.js — the calm entry point.
 *
 * Home opens straight onto a "Today" card: the verse of the day and a short
 * affirmation, side by side as tabs. Nothing blocks the page. "Amen" simply
 * records that today's reading is done, keyed to the device's own calendar
 * date, so the card shows it as done for the rest of the day.
 */
import * as bible from './bible-engine.js';
import * as settings from './settings.js';
import * as study from './study.js';
import * as library from './library.js';
import * as store from './storage.js';
import * as audio from './audio.js';
import * as keep from './affirmation-study.js';
import * as daily from './affirmations.js';
import { DAILY, dayOfYear, dayIndex, cleanVerse, stripPsalmTitle } from './daily-verse.js';
import { el, clear, icon, toast, shareText } from './ui.js';
import { openShare } from './share-sheet.js';
import * as picture from './affirmation-image.js';
import { slotMedia } from './visual-slot.js';

/** "Thursday 24th December" */
function longDate(d = new Date()) {
  const n = d.getDate();
  const suffix = (n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
  const month = d.toLocaleDateString('en-GB', { month: 'long' });
  return `${weekday} ${n}${suffix} ${month}`;
}

/* The affirmations are original text, one is shown per day. */
let affirmationsPromise = null;
const loadAffirmations = () => (affirmationsPromise ||= fetch('data/affirmations.json')
  .then((r) => (r.ok ? r.json() : []))
  .catch(() => []));

/* ---- Today ----------------------------------------------------------------
 * Keyed to the device's local calendar date, not a session. The storage key
 * keeps its original name so a day already acknowledged stays acknowledged. */
const localDateKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const amenDone = () => store.get('dailyVerseSeen', null) === localDateKey();
const markAmen = () => store.set('dailyVerseSeen', localDateKey());
/* The card can be folded away for the rest of the day (device calendar), and returns tomorrow. */
const todayClosed = () => store.get('todayClosed', null) === localDateKey();
const setTodayClosed = (on) => store.set('todayClosed', on ? localDateKey() : null);

function greeting() {
  const mode = settings.get('greetingMode');
  if (mode === 'morning') return 'Good morning';
  if (mode === 'afternoon') return 'Good afternoon';
  if (mode === 'evening') return 'Good evening';
  const h = new Date().getHours();
  if (h < 5) return 'Good evening';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export async function render(host, params, navigate) {
  host.className = 'view';
  clear(host);
  document.title = 'The EO Multiversion Bible';
  host.append(
    el('h1', { class: 'sr-only', text: 'EO Multiversion Bible' }),
    await buildDashboard(settings.get('translation'), navigate),
  );
}

async function todayCard(tr, navigate) {
  const [bookId, chapter, verse] = DAILY[dayIndex()];
  /* the hero photograph is the largest element on the screen: start it before any data is awaited */
  const heroMedia = slotMedia('daily-word-sunrise', { sizes: '(min-width: 62rem) 920px, 100vw', eager: true, className: 'today__media' });
  const affirmationsReady = loadAffirmations(); // fetched alongside the verse, not after it
  const dailyReady = daily.loadDaily();
  let verseText = '';
  try { verseText = await bible.getVerse(tr, bookId, chapter, verse); } catch { verseText = ''; }
  if (!verseText) {
    try { verseText = await bible.getVerse('webster', bookId, chapter, verse); } catch { /* offline */ }
  }
  verseText = stripPsalmTitle(cleanVerse(verseText), bookId, verse);

  const list = await affirmationsReady;
  /* The long-form entry for today, when one has been written; otherwise the short
     declaration below, exactly as before. */
  const longAff = daily.entryFor(await dailyReady);
  const aff = list.length ? list[(dayOfYear() + 7) % list.length] : null;
  const hasAff = !!(longAff || aff);

  const abbr = bible.getTranslation(tr).abbr;
  const verseRef = bible.formatRef(bookId, chapter, verse);
  const affRef = aff ? bible.formatRef(aff.ref[0], aff.ref[1], aff.ref[2]) : '';

  let current = 'verse';

  /* actions */
  const actLabel = (text) => el('span', { class: 'today__act-label', text });

  const listenLabel = actLabel('Listen');
  const listenBtn = audio.isSupported() ? el('button', {
    class: 'today__act', 'aria-label': 'Listen', 'aria-pressed': 'false', onclick: onListen,
  }, el('span', { class: 'today__act-icon', html: icon('speaker') }), listenLabel) : null;

  const saveBtn = el('button', { class: 'today__act', onclick: onSave },
    el('span', { class: 'today__act-icon', html: icon('star') }), actLabel('Save'));

  const shareBtn = el('button', { class: 'today__act', 'aria-label': 'Share', onclick: onShare },
    el('span', { class: 'today__act-icon', html: icon('share') }), actLabel('Share'));

  const amenBtn = el('button', { class: 'today__amen', id: 'amen-btn', onclick: onAmen },
    el('span', { class: 'today__amen-check', html: icon('check'), 'aria-hidden': 'true' }),
    el('span', { text: 'Amen' }));

  const savingAff = () => current === 'aff' && Boolean(longAff);
  function paintSave() {
    const on = savingAff() ? keep.isSaved(longAff.n) : study.isFavourite(bookId, chapter, verse);
    saveBtn.setAttribute('aria-pressed', String(on));
    saveBtn.setAttribute('aria-label', savingAff()
      ? (on ? 'Remove this affirmation from your saved list' : 'Save this affirmation')
      : (on ? `Remove ${verseRef} from favourites` : `Save ${verseRef} to favourites`));
  }
  function paintAmen() {
    amenBtn.setAttribute('aria-pressed', String(amenDone()));
    amenBtn.setAttribute('aria-label', amenDone() ? 'Amen. Done for today.' : 'Amen');
  }

  const currentText = () => {
    if (current === 'aff' && longAff) return `${longAff.title}. ${longAff.text}`;
    return current === 'aff' && aff ? aff.text : `${verseText} ${verseRef}.`;
  };

  let poll = null;
  function resetListen() {
    clearInterval(poll); poll = null;
    if (!listenBtn) return;
    listenLabel.textContent = 'Listen';
    listenBtn.setAttribute('aria-pressed', 'false');
    listenBtn.setAttribute('aria-label', 'Listen');
  }
  function onListen() {
    if (audio.isSpeaking()) { audio.stop(); resetListen(); return; }
    audio.speakSample(settings.get('readingVoice'), settings.get('readingRate'), currentText());
    listenLabel.textContent = 'Stop';
    listenBtn.setAttribute('aria-pressed', 'true');
    listenBtn.setAttribute('aria-label', 'Stop listening');
    clearInterval(poll);
    poll = setInterval(() => {
      if (!card.isConnected || !audio.isSpeaking()) resetListen();
    }, 600);
  }
  function onSave() {
    if (savingAff()) {
      const saved = keep.toggleSaved(longAff.n);
      paintSave();
      toast(saved ? 'Saved to your affirmations' : 'Removed from saved');
      return;
    }
    const on = study.toggleFavourite(bookId, chapter, verse, tr);
    paintSave();
    toast(on ? 'Saved to favourites' : 'Removed from favourites');
  }
  async function onShare() {
    const isAff = current === 'aff' && hasAff;
    const title = isAff ? 'Daily affirmation' : verseRef;
    const body = isAff
      ? (longAff ? daily.shareBody(longAff) : `${aff.text}\n\u2014 ${affRef}`)
      : `\u201c${verseText}\u201d\n\u2014 ${verseRef} (${abbr})`;
    const text = `${body}\n\nThe EO Multiversion Bible \u00b7 eobibles.com`;
    try {
      openShare({
        title, text,
        fileName: picture.fileName(isAff ? (longAff?.title || 'daily-affirmation') : verseRef),
        makeImage: () => (isAff
          ? picture.renderCard({ title: longAff?.title || 'Daily affirmation', text: longAff?.text || aff.text, refs: longAff?.refs || [affRef] })
          : picture.renderVerseCard({ ref: verseRef, text: verseText, abbr })),
      });
    } catch {
      const result = await shareText(title, text);
      if (result === 'copied') toast('Copied');
      else if (result === 'failed') toast('Could not share');
    }
  }
  function onAmen() {
    if (!amenDone()) { markAmen(); toast('Amen. Have a blessed day.'); }
    paintAmen();
    setOpen(false, true);
  }

  /* fold away / bring back; the slim bar is always the way back */
  function setOpen(open, focus = false) {
    if (!open) { audio.stop(); resetListen(); }
    setTodayClosed(!open);
    card.hidden = !open;
    bar.hidden = open;
    if (!focus) return;
    (open ? tabVerse : barBtn).focus({ preventScroll: true });
  }

  /* panel and tabs */
  const panel = el('div', { class: 'today__panel', id: 'today-panel', role: 'tabpanel' });
  const tabVerse = el('button', {
    class: 'today__tab', role: 'tab', id: 'tab-verse', 'aria-controls': 'today-panel',
    onclick: () => show('verse'),
  }, 'Today\u2019s Scripture');
  const tabAff = hasAff ? el('button', {
    class: 'today__tab', role: 'tab', id: 'tab-aff', 'aria-controls': 'today-panel',
    onclick: () => show('aff'),
  }, 'Affirmation') : null;

  function show(which) {
    if (which !== current) { audio.stop(); resetListen(); }
    current = which;
    card.classList.toggle('today--photo', which === 'verse'); // the affirmation is never set over an image
    tabVerse.setAttribute('aria-selected', String(which === 'verse'));
    tabAff?.setAttribute('aria-selected', String(which === 'aff'));
    panel.setAttribute('aria-labelledby', which === 'verse' ? 'tab-verse' : 'tab-aff');
    clear(panel);
    if (which === 'verse') {
      panel.append(
        el('p', { class: 'today__text', text: verseText ? `\u201c${verseText}\u201d` : 'This verse is available once its book has been downloaded.' }),
        el('p', { class: 'today__ref', text: `${verseRef} \u00b7 ${abbr}` }));
      saveBtn.hidden = false;
      paintSave();
    } else {
      if (longAff) {
        panel.append(
          el('p', { class: 'today__aff-title', text: longAff.title }),
          el('p', { class: 'today__text today__text--aff', text: daily.excerpt(longAff.text) }),
          el('button', { class: 'today__source', onclick: () => navigate('#/affirmation') }, 'Read full affirmation'));
      } else {
        panel.append(
          el('p', { class: 'today__text today__text--aff', text: aff.text }),
          el('button', {
            class: 'today__source',
            onclick: () => navigate(`#/read/${tr}/${aff.ref[0]}/${aff.ref[1]}`),
          }, `Read ${affRef}`));
      }
      saveBtn.hidden = !longAff; // the short declarations cannot be saved; a long-form entry can
      paintSave();
    }
  }

  const tabs = el('div', { class: 'today__tabs', role: 'tablist', 'aria-label': 'Today\u2019s reading' }, tabVerse);
  if (tabAff) tabs.append(tabAff);

  const actions = el('div', { class: 'today__actions' });
  if (listenBtn) actions.append(listenBtn);
  actions.append(saveBtn, shareBtn, amenBtn);

  /* Signature Daily Scripture hero: the photograph runs under the header, the headline sits in the sky,
     and today's verse rests on a glass panel lifted over the foot of the picture. */
  const stage = el('div', { class: 'hx-stage' },
    el('div', { class: 'hx-shade', 'aria-hidden': 'true' }),
    el('div', { class: 'hx-top' },
      el('div', { class: 'hx-hello' },
        el('h2', { class: 'today__greeting', id: 'today-greeting', text: `${greeting()}.` }),
        el('p', { class: 'today__date', text: longDate() })),
      el('div', { class: 'today__tools' },
        themeToggle(),
        el('button', {
          type: 'button', class: 'today__close', 'aria-label': 'Close today\u2019s reading', 'aria-controls': 'today-card',
          onclick: () => setOpen(false, true), html: icon('close'),
        }))),
    el('p', { class: 'hx-title' }, 'The Word.', el('span', { class: 'hx-title__alive', text: 'Alive in You.' })));

  const card = el('section', { class: 'today', id: 'today-card', 'aria-labelledby': 'today-greeting' },
    stage, el('div', { class: 'hx-panel' }, tabs, panel), actions);

  /* Daily Word backdrop: a replaceable slot (the supplied sunrise photograph; brand artwork if it is ever missing). */
  heroMedia.then((m) => stage.prepend(m));

  paintSave();
  paintAmen();
  show('verse');

  const barBtn = el('button', {
    type: 'button', class: 'today-bar__btn', 'aria-expanded': 'false', 'aria-controls': 'today-card',
    onclick: () => setOpen(true, true),
  },
  el('span', { class: 'today-bar__text' },
    el('span', { class: 'today-bar__title', text: 'Today\u2019s reading' }),
    el('span', { class: 'today-bar__sub', text: `${verseRef}${hasAff ? ' \u00b7 Affirmation' : ''}` })),
  el('span', { class: 'today-bar__icon', html: icon('chevronDown'), 'aria-hidden': 'true' }));
  const bar = el('div', { class: 'today-bar' }, barBtn);
  const wrap = el('div', { class: 'today-wrap' }, card, bar);
  card.hidden = todayClosed();
  bar.hidden = !card.hidden;
  return wrap;
}

/* ---- the dashboard: a premium overview, revealed once the gate closes ----- */
async function buildDashboard(tr, navigate) {
  const dashboard = el('div', { id: 'dashboard' });
  dashboard.append(await todayCard(tr, navigate));
  dashboard.append(ctaRow(navigate));
  dashboard.append(heroCard(tr, navigate));
  dashboard.append(testamentCards(navigate));
  dashboard.append(statGrid(navigate));
  dashboard.append(moreLinks(navigate));
  dashboard.append(recentSection(navigate));
  dashboard.append(el('div', { class: 'ad-slot', 'data-slot': 'home', 'aria-hidden': 'true', hidden: true },
    el('span', { class: 'ad-footnote__label', text: 'Advertisement' }),
    el('div', { class: 'ad-slot__body' })));
  return dashboard;
}

/** A one-tap day/night switch for the home screen, so changing the look
 * doesn't require a trip into Settings. Always toggles between the two
 * explicit states -- tapping from Auto or Sepia takes over with a direct
 * choice rather than staying tied to the system or a third mode. */
function themeToggle() {
  const btn = el('button', { class: 'theme-toggle' });
  const paint = () => {
    const isNight = settings.resolvedTheme() === 'night';
    btn.innerHTML = icon(isNight ? 'moon' : 'sun');
    btn.setAttribute('aria-label', isNight ? 'Switch to day mode' : 'Switch to night mode');
  };
  btn.addEventListener('click', () => {
    settings.set('theme', settings.resolvedTheme() === 'night' ? 'day' : 'night');
    paint();
  });
  paint();
  return btn;
}

/* The three approved calls to action. */
function ctaRow(navigate) {
  const mk = (cls, ico, label, route) => el('button', { type: 'button', class: `hx-cta ${cls}`.trim(), onclick: () => navigate(route) },
    el('span', { class: 'hx-cta__icon', html: icon(ico), 'aria-hidden': 'true' }), el('span', { text: label }));
  return el('div', { class: 'hx-ctas' },
    mk('hx-cta--primary', 'book', 'Start Reading', '#/library'),
    mk('', 'star', 'Today\u2019s Affirmation', '#/affirmation'),
    mk('', 'headphones', 'Listen to Scripture', '#/audio'));
}

function heroCard(tr, navigate) {
  const pos = study.position();
  const target = pos || { translation: tr, bookId: 'JHN', chapter: 1 };
  const t = bible.getTranslation(target.translation);

  return el('button', {
    class: 'dash-hero',
    onclick: () => navigate(`#/read/${target.translation}/${target.bookId}/${target.chapter}`),
  },
    el('span', { class: 'dash-hero__mark', html: icon('bookmark'), 'aria-hidden': 'true' }),
    el('span', { class: 'dash-hero__text' },
      el('span', { class: 'dash-hero__eyebrow', text: pos ? 'Continue reading' : 'Start reading' }),
      el('span', { class: 'dash-hero__ref', text: bible.formatRef(target.bookId, target.chapter) }),
      el('span', { class: 'dash-hero__meta', text: pos ? `${t.abbr} \u00b7 ${relative(pos.at)}` : `${t.abbr} \u00b7 The Gospel of John` })),
    el('span', { class: 'dash-hero__go', html: icon('chevronRight'), 'aria-hidden': 'true' })
  );
}

/* Search, plans and study are not in the phone's five-tab bar, so Home keeps them one tap away. */
function moreLinks(navigate) {
  const row = el('div', { class: 'more-links' });
  for (const [label, ico, route] of [['Search', 'search', '#/search'], ['Reading plans', 'calendar', '#/plans'], ['Study', 'bookmark', '#/study'], ['Settings', 'settings', '#/settings']]) {
    row.append(el('button', { class: 'more-link', onclick: () => navigate(route) }, el('span', { html: icon(ico), 'aria-hidden': 'true' }), el('span', { text: label })));
  }
  return el('section', { class: 'more', 'aria-label': 'More' }, row);
}

const STAT_META = {
  bookmarks: { label: 'Bookmarks', icon: 'bookmark', hl: 'gold' },
  highlights: { label: 'Highlights', icon: 'highlighter', hl: 'terracotta' },
  notes: { label: 'Notes', icon: 'note', hl: 'teal' },
  favourites: { label: 'Favourites', icon: 'star', hl: 'sage' },
};

function statGrid(navigate) {
  const c = study.counts();
  return el('section', { class: 'section hx-study', 'aria-labelledby': 'hx-study-h' },
    el('h2', { class: 'eyebrow', id: 'hx-study-h', text: 'Your study' }),
    el('div', { class: 'hx-study__row' },
      ...Object.entries(STAT_META).map(([key, meta]) =>
        el('button', {
          type: 'button', class: 'stat-tile', dataset: { hl: meta.hl },
          onclick: () => navigate(`#/study?tab=${key}`),
        },
          el('span', { class: 'stat-tile__icon', html: icon(meta.icon), 'aria-hidden': 'true' }),
          el('span', { class: 'stat-tile__n', text: String(c[key]) }),
          el('span', { class: 'stat-tile__l', text: meta.label })
        ))));
}

const GATE_SLOT = { OT: 'home-gate-old-testament', NT: 'home-gate-new-testament' };
function testamentCards(navigate) {
  const row = el('div', { class: 'hx-gates' });
  for (const t of [library.TESTAMENTS.OT, library.TESTAMENTS.NT]) {
    const books = bible.booksIn(t.id);
    const gate = el('button', {
      type: 'button', class: `testament hx-gate hx-gate--${t.id.toLowerCase()}`,
      'aria-describedby': `gate-${t.id}`, onclick: () => navigate(`#/library/${t.id}`),
    },
      el('span', { class: 'hx-gate__shade', 'aria-hidden': 'true' }),
      el('span', { class: 'hx-gate__body' },
        el('span', { class: 'testament__name', text: t.name }),
        el('span', { class: 'hx-gate__count', text: `${books.length} Books` })),
      el('span', { class: 'sr-only', id: `gate-${t.id}`, text: t.blurb }),
      el('span', { class: 'testament__go', html: icon('chevronRight'), 'aria-hidden': 'true' }));
    slotMedia(GATE_SLOT[t.id], { sizes: '(min-width: 62rem) 440px, 50vw', className: 'hx-gate__media' }).then((m) => gate.prepend(m));
    row.append(gate);
  }
  return el('section', { class: 'section hx-browse', 'aria-labelledby': 'hx-browse-h' },
    el('h2', { class: 'hx-h', id: 'hx-browse-h', text: 'Browse the Bible' }), row);
}

function recentSection(navigate) {
  const recent = study.history().slice(1, 5);
  const section = el('div', { class: 'section' },
    el('p', { class: 'eyebrow', text: 'Recently read' }));

  if (!recent.length) {
    section.append(el('div', { class: 'empty', text: 'Chapters you read will appear here.' }));
    return section;
  }
  const list = el('div', { class: 'stack' });
  for (const h of recent) {
    list.append(el('button', {
      class: 'card continue',
      onclick: () => navigate(`#/read/${h.translation}/${h.bookId}/${h.chapter}`),
    },
      el('div', {},
        el('div', { style: 'font-family:var(--serif); font-size:1rem; font-weight:550', text: bible.formatRef(h.bookId, h.chapter) }),
        el('div', { class: 'continue__meta', text: `${bible.getTranslation(h.translation).abbr} · ${relative(h.at)}` })),
      el('span', { class: 'continue__go', html: icon('chevronRight') })
    ));
  }
  section.append(list);
  return section;
}

function relative(ts) {
  if (!ts) return '';
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
