/* build-pages.mjs — turns the Scripture data already in this repo into plain,
 * crawlable web pages, so search engines (and people without JavaScript) can read
 * the Bible on eobibles.com. The app itself is untouched.
 *
 *   node scripts/build-pages.mjs
 *
 * Writes (all regenerated on every run, none committed):
 *   bible.html                          every book, Old and New Testament
 *   bible/<book>.html                   original introduction + chapter list
 *   bible/<book>/<n>.html               the chapter text (Webster's 1833, public domain)
 *   about.html how-to-use.html translations.html   short guide pages
 *   welcome.html                        the landing page (existing copy only; see WELCOME below)
 *   sitemap.xml                         the core pages above plus every generated page
 *
 * Each page is a single .html file, like the legal pages. Cloudflare serves
 * bible/psalms/23.html at /bible/psalms/23, so every link, canonical tag and
 * sitemap entry uses that extensionless form and nothing needs to redirect.
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://eobibles.com';
const TRANSLATION = { id: 'webster', label: 'Webster’s Bible (1833)' };
const APP_NAME = 'The EO Multiversion Bible';
const today = new Date().toISOString().slice(0, 10);

const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const write = (rel, text) => {
  const full = join(ROOT, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text);
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const canon = read('data/canon.json').books;
const intros = read('data/book-intros.json');
const slugs = new Map(canon.map((b) => [b.id, slug(b.name)]));
if (new Set(slugs.values()).size !== canon.length) throw new Error('Book slugs are not unique');
const bookUrl = (b) => `/bible/${slugs.get(b.id)}`;
const chapterUrl = (b, n) => `/bible/${slugs.get(b.id)}/${n}`;
const appUrl = (tr, b, n) => `/#/read/${tr}/${b.id}/${n}`;

/* ---- shared page shell ------------------------------------------------------ */
const NAV = [['/', 'Open the app'], ['/bible', 'Bible'], ['/translations', 'Translations'], ['/how-to-use', 'How to use'], ['/about', 'About']];
function page({ path, title, description, body, type = 'website', bodyClass = 'doc', mainClass = 'doc__main', topbar = null, preload = [], scripts = [] }) {
  const url = SITE + path;
  return `<!DOCTYPE html>
<html lang="en-GB" data-theme="day">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(APP_NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta name="theme-color" content="#F8F6F0">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
${preload.map((f) => `<link rel="preload" href="/assets/fonts/${f}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/app.css">
<link rel="stylesheet" href="/css/pages.css">
</head>
<body class="${bodyClass}">
${topbar ?? `<header class="doc__top">
<a class="doc__brand" href="/" aria-label="${esc(APP_NAME)}, go to Home">${esc(APP_NAME)}</a>
<nav aria-label="Site">${NAV.map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join('')}</nav>
</header>`}
<main class="${mainClass}">
${body}
</main>
<footer class="doc__foot">
<p>${esc(APP_NAME)} is free to read, with five public-domain English translations. Scripture text is in the public domain.</p>
<p><a href="/legal/privacy">Privacy</a> · <a href="/legal/terms">Terms</a> · <a href="/legal/licences">Scripture licensing</a> · <a href="/legal/faq">FAQ</a> · <a href="mailto:admin@risten.co.uk">Contact</a></p>
</footer>
${scripts.map((u) => `<script type="module" src="${u}"></script>`).join('\n')}
</body>
</html>
`;
}

const urls = []; // every generated page, for the sitemap
const emit = (path, p) => {
  write(path.replace(/^\//, '') + '.html', page({ path, ...p }));
  urls.push({ path, priority: p.priority ?? '0.5' });
};

/* clean out the last run so deleted or renamed pages never linger */
rmSync(join(ROOT, 'bible'), { recursive: true, force: true });
for (const f of ['bible.html', 'about.html', 'how-to-use.html', 'translations.html', 'welcome.html']) rmSync(join(ROOT, f), { force: true });

/* ---- chapter pages ---------------------------------------------------------- */
let chapterCount = 0, verseCount = 0;
canon.forEach((b, bi) => {
  const data = read(`data/translations/${TRANSLATION.id}/${b.id}.json`);
  const intro = intros[b.id];
  const prevBook = canon[bi - 1], nextBook = canon[bi + 1];

  data.c.forEach((verses, ci) => {
    const n = ci + 1;
    chapterCount++; verseCount += verses.length;
    const text = verses.map((v, i) => `<p class="verse" id="v${i + 1}"><sup>${i + 1}</sup> ${esc(v)}</p>`).join('\n');
    const prev = n > 1 ? { href: chapterUrl(b, n - 1), label: `${b.name} ${n - 1}` }
      : prevBook ? { href: chapterUrl(prevBook, prevBook.chapters.length), label: `${prevBook.name} ${prevBook.chapters.length}` } : null;
    const next = n < b.chapters.length ? { href: chapterUrl(b, n + 1), label: `${b.name} ${n + 1}` }
      : nextBook ? { href: chapterUrl(nextBook, 1), label: `${nextBook.name} 1` } : null;
    const snippet = verses.slice(0, 3).join(' ').replace(/\s+/g, ' ').slice(0, 150).trim();
    emit(chapterUrl(b, n), {
      title: `${b.name} ${n} — ${TRANSLATION.label} — ${APP_NAME}`,
      description: `Read ${b.name} chapter ${n} in ${TRANSLATION.label}. ${snippet}…`,
      priority: '0.6',
      body: `<nav class="crumbs" aria-label="Breadcrumb"><a href="/bible">Bible</a> › <a href="${bookUrl(b)}">${esc(b.name)}</a> › ${n}</nav>
<h1>${esc(b.name)} ${n}</h1>
<p class="meta">${esc(TRANSLATION.label)} · ${verses.length} verses</p>
<article class="scripture">
${text}
</article>
<div class="pager">${prev ? `<a rel="prev" href="${prev.href}">‹ ${esc(prev.label)}</a>` : '<span></span>'}${next ? `<a rel="next" href="${next.href}">${esc(next.label)} ›</a>` : '<span></span>'}</div>
<aside class="callout">
<p><strong>Read this chapter in the app.</strong> Compare five translations, listen aloud, highlight and save notes — free, with no account.</p>
<p><a class="btn-link" href="${appUrl(TRANSLATION.id, b, n)}">Open ${esc(b.name)} ${n} in the app</a>
<a href="${appUrl('asv', b, n)}">ASV</a> · <a href="${appUrl('bsb', b, n)}">BSB</a> · <a href="${appUrl('webbe', b, n)}">WEB-BE</a> · <a href="${appUrl('ylt', b, n)}">YLT</a></p>
</aside>`,
    });
  });

  /* ---- book page ---- */
  const li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('');
  const chapters = b.chapters.map((_, i) => `<a href="${chapterUrl(b, i + 1)}">${i + 1}</a>`).join('');
  emit(bookUrl(b), {
    title: `${b.name} — introduction and chapters — ${APP_NAME}`,
    description: `${intro.summary} Read all ${b.chapters.length} chapters of ${b.name} online.`.slice(0, 300),
    priority: '0.7',
    body: `<nav class="crumbs" aria-label="Breadcrumb"><a href="/bible">Bible</a> › ${esc(b.name)}</nav>
<h1>${esc(b.name)}</h1>
<p class="meta">${b.testament === 'OT' ? 'Old Testament' : 'New Testament'} · ${b.chapters.length} ${b.chapters.length === 1 ? 'chapter' : 'chapters'}</p>
<p class="lead">${esc(intro.summary)}</p>
<dl class="facts"><dt>Author</dt><dd>${esc(intro.author)}</dd><dt>Date</dt><dd>${esc(intro.date)}</dd></dl>
<h2>Main themes</h2>
<ul>${li(intro.themes)}</ul>
<h2>Outline</h2>
<ul>${li(intro.outline)}</ul>
<h2>Read ${esc(b.name)}</h2>
<div class="chapters">${chapters}</div>
<div class="pager">${prevBook ? `<a rel="prev" href="${bookUrl(prevBook)}">‹ ${esc(prevBook.name)}</a>` : '<span></span>'}${nextBook ? `<a rel="next" href="${bookUrl(nextBook)}">${esc(nextBook.name)} ›</a>` : '<span></span>'}</div>
<aside class="callout"><p><a class="btn-link" href="${appUrl(TRANSLATION.id, b, 1)}">Open ${esc(b.name)} in the app</a></p></aside>`,
  });
});

/* ---- Bible index ------------------------------------------------------------ */
const group = (t) => `<ul class="books">${canon.filter((b) => b.testament === t).map((b) => `<li><a href="${bookUrl(b)}">${esc(b.name)}</a> <span>${b.chapters.length}</span></li>`).join('')}</ul>`;
emit('/bible', {
  title: `Read the Bible online — all 66 books — ${APP_NAME}`,
  description: `Read all 66 books of the Bible online in ${TRANSLATION.label}, with a short introduction to every book. Free, no account.`,
  priority: '0.9',
  body: `<h1>Read the Bible online</h1>
<p class="lead">All 66 books in ${esc(TRANSLATION.label)}, each with a short introduction. For five translations side by side, audio and study tools, <a href="/">open the app</a>.</p>
<h2>Old Testament</h2>${group('OT')}
<h2>New Testament</h2>${group('NT')}`,
});

/* ---- shared copy -------------------------------------------------------------
 * The guide pages and the landing page draw on the same strings, so nothing on
 * the landing page is new wording. */
const TAGLINE = 'Five translations. One Scripture library.';
const ABOUT_INTRO = `${APP_NAME} is a free Bible app built to be simple, fast and private. You can read five public-domain English translations, compare them verse by verse, listen to a chapter read aloud, highlight and add notes, follow reading plans and use the app without a connection once a translation is saved to your device.`;
const TR = [
  { id: 'webster', name: 'Webster’s Bible (1833)', text: 'Noah Webster’s careful revision of the King James Version. It keeps the familiar sound of the KJV while correcting some grammar and replacing words that had become obscure. A good choice if you love traditional wording.' },
  { id: 'asv', name: 'American Standard Version (1901)', text: 'A careful, literal revision of the KJV tradition, valued for its consistency and accuracy. It renders the divine name as “Jehovah”. Often used for close study of wording.' },
  { id: 'bsb', name: 'Berean Standard Bible (2023)', text: 'A modern, readable translation that stays close to the original languages. A good everyday reading Bible and a helpful comparison beside older versions.' },
  { id: 'webbe', name: 'World English Bible, British Edition', text: 'A modern update of the American Standard Version, written in clear contemporary English, with British spelling in this edition. Easy to read aloud.' },
  { id: 'ylt', name: 'Young’s Literal Translation (1898)', text: 'A very literal rendering that follows the original word order and tenses closely. It can read stiffly, but it is useful for seeing exactly how the original expresses an idea.' },
];
const HOW = [
  ['Reading', 'Choose a book and chapter from the Bible tab, or tap the book or chapter button while reading to jump somewhere else without going back. Swipe left or right to move between chapters. The Old and New Testament tabs keep long lists short.'],
  ['Changing translation', 'Tap the version button to switch translation. The app keeps your place, so you can read the same chapter in another version straight away.'],
  ['Comparing translations', 'Turn on Compare, then tap any verse to see it in every translation together. This is a quick way to see where wording differs and why.'],
  ['Listening', 'Tap Listen to hear the chapter read aloud. You can pick a voice in Settings, and set any speed from very slow to fast. Tap a verse while listening to jump to it. The voice comes from your own device, so quality depends on the voices installed on your phone or computer.'],
  ['Highlights, bookmarks and notes', 'Press and hold a verse to bookmark it, highlight it in a colour or write a private note. Everything you save appears in the Study tab and stays on your device.'],
  ['Searching', 'Use the Search tab to find a word or phrase across the Bible.'],
  ['Reading offline', 'In Settings, choose Save this translation for offline reading to download all 66 books to your device so the Bible works with no connection.'],
];

/* ---- guide pages ------------------------------------------------------------ */
emit('/about', {
  title: `About ${APP_NAME}`,
  description: `${APP_NAME} is a free Bible reading and study app with five public-domain English translations, offline reading, audio and compare tools.`,
  priority: '0.6',
  body: `<h1>About ${esc(APP_NAME)}</h1>
<p class="lead">${TAGLINE}</p>
<p>${esc(ABOUT_INTRO)}</p>
<h2>Why public-domain translations?</h2>
<p>The text of Webster’s Bible, the American Standard Version, the Berean Standard Bible, the World English Bible (British Edition) and Young’s Literal Translation can be shared freely. That lets the app stay free for readers and keeps the text reliable and unaltered. Each translation has its own character, explained in the <a href="/translations">translations guide</a>.</p>
<h2>Your reading stays yours</h2>
<p>There is no account and no sign-in. Your bookmarks, highlights and notes are kept on your own device. The app is supported by advertising where the law and your choices allow; the <a href="/legal/privacy">privacy policy</a> explains what that involves.</p>
<h2>Who makes it</h2>
<p>The app is published by Risten Global Ltd, a company registered in the United Kingdom. Questions and corrections are welcome at <a href="mailto:admin@risten.co.uk">admin@risten.co.uk</a>.</p>
<p><a class="btn-link" href="/">Open the app</a> <a href="/bible">Browse the books online</a></p>`,
});

emit('/how-to-use', {
  title: `How to use ${APP_NAME}`,
  description: 'A short guide to reading, comparing translations, listening, searching, highlighting and saving notes in The EO Multiversion Bible.',
  priority: '0.6',
  body: `<h1>How to use the app</h1>
<p class="lead">A quick tour of the main features.</p>
${HOW.map(([h, t]) => `<h2>${h}</h2>\n<p>${t}</p>`).join('\n')}
<p><a class="btn-link" href="/">Open the app</a></p>`,
});

emit('/translations', {
  title: `The five Bible translations in ${APP_NAME}`,
  description: 'A plain-English guide to Webster’s Bible, the American Standard Version, the Berean Standard Bible, the World English Bible (British Edition) and Young’s Literal Translation.',
  priority: '0.8',
  body: `<h1>The five translations</h1>
<p class="lead">Each one is in the public domain, and each has a different strength. Reading two or three side by side is one of the best ways to understand a passage.</p>
${TR.map((t) => `<h2>${t.name}</h2>\n<p>${t.text}</p>`).join('\n')}
<h2>Which should I choose?</h2>
<p>For devotional reading, many people like Webster’s or the Berean Standard Bible. For study, compare the ASV and Young’s with a modern version. In the app, turn on Compare and tap any verse to see all five at once.</p>
<p><a class="btn-link" href="/">Open the app</a> <a href="/bible">Browse the books online</a></p>`,
});

/* ---- landing page ------------------------------------------------------------
 * /welcome. Every sentence here is existing website copy (TAGLINE, ABOUT_INTRO,
 * TR, HOW and the navigation labels). The only words not already on the site are
 * the screenshot's alt text. The hero verse and the specimen verses are read
 * straight from the Scripture data; nothing is paraphrased. */
const verseOf = (tr, bookId, ch, v) => {
  const t = read(`data/translations/${tr}/${bookId}.json`).c[ch - 1][v - 1];
  if (!t) throw new Error(`Missing ${tr} ${bookId} ${ch}:${v}`);
  return t;
};
const HERO = { book: 'JHN', ch: 1, v: 1 };
const SPECIMEN = { book: 'JHN', ch: 3, v: 16 };
const heroBook = canon.find((b) => b.id === HERO.book), specBook = canon.find((b) => b.id === SPECIMEN.book);
const first = (t) => (t.includes('. ') ? t.slice(0, t.indexOf('. ') + 1) : t);
const monogram = readFileSync(join(ROOT, 'assets/eo-monogram.svg'), 'utf8').trim().replace(' role="img" aria-label="EO"', ' aria-hidden="true" focusable="false"');
const SHOW = (name, w, h) => ({ src: `/assets/showcase/${name}-${w[0]}.webp`, srcset: w.map((x) => `/assets/showcase/${name}-${x}.webp ${x}w`).join(', '), width: w[w.length - 1], height: h });
const img = (name, widths, h, sizes, alt, { eager = false } = {}) => { const o = SHOW(name, widths, h); return `<img src="${o.src}" srcset="${o.srcset}" sizes="${sizes}" width="${widths[0]}" height="${h}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" alt="${esc(alt)}">`; };
const SLOTS = JSON.parse(readFileSync(join(ROOT, 'data/visual-assets.json'), 'utf8')).slots;
/* A visual slot: the supplied photograph as a responsive <img>, or the original brand artwork when still pending. */
const slotImg = (id, sizes, { eager = false } = {}) => {
  const s = SLOTS[id];
  if (!s || s.status !== 'supplied') return '';
  const set = s.widths.map((w) => `/${s.file}-${w}.${s.ext} ${w}w`).join(', ');
  return `<img src="/${s.file}-${s.widths[Math.min(1, s.widths.length - 1)]}.${s.ext}" srcset="${set}" sizes="${sizes}" width="${s.w}" height="${s.h}" alt="${esc(s.alt)}" style="object-position:${s.focal}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
};
const psaBook = canon.find((b) => b.id === 'PSA');
const dailyFallback = verseOf('webster', 'PSA', 23, 1);
const welcomeTop = `<header class="w-top">
<div class="w-top__in">
<a class="w-top__brand" href="/" aria-label="${esc(APP_NAME)}, go to Home">${monogram}<span>${esc(APP_NAME)}</span></a>
<nav class="w-top__nav" id="w-nav" aria-label="Site">
<a href="/bible">Bible</a><a href="/translations">Translations</a><a href="/#/affirmation">Affirmations</a><a href="/#/search">Search</a><a href="/how-to-use">How to use</a><a href="/about">About</a>
</nav>
<a class="w-top__cta" href="/">Open the app</a>
</div>
</header>`;
const welcomeBody = `<section class="w-hero" aria-labelledby="w-title">
<div class="w-inner w-hero__grid">
<div class="w-hero__copy">
<h1 id="w-title"><span>The Word.</span> <em>Alive in You.</em></h1>
<p class="w-tagline">${TAGLINE}</p>
<p class="w-actions"><a class="w-btn w-btn--primary" href="/#/library">Start Reading →</a><a class="w-btn w-btn--line" href="/#/affirmation">Today’s Affirmation</a><a class="w-btn w-btn--line" href="/#/read/webster/JHN/1">Listen to Scripture</a></p>
</div>
<div class="w-stage">
<div class="w-device w-device--desktop"><div class="w-device__bar" aria-hidden="true"><i></i><i></i><i></i></div>${img('reader-desktop', [800, 1120], 500, '(min-width: 64rem) 560px, 92vw', 'The reader on a desktop screen: John 1 in Webster’s Bible, set as a page of a book, with the book, chapter and translation selectors above the text.', { eager: true })}</div>
<div class="w-device w-device--phone">${img('affirmation-mobile', [390, 780], 844, '(min-width: 64rem) 190px, 34vw', 'The app on a phone: a daily affirmation set in a large serif on ivory, under a Playfair Display title, with the bottom navigation bar.', { eager: true })}</div>
</div>
</div>
</section>
<section class="w-daily" aria-labelledby="w-daily-h">
<div class="slot ${SLOTS['daily-word-sunrise']?.status === 'supplied' ? '' : 'slot--art'} w-daily__media" data-slot="daily-word-sunrise">${slotImg('daily-word-sunrise', '100vw')}</div>
<div class="w-daily__shade" aria-hidden="true"></div>
<div class="w-inner w-daily__body"><div class="w-daily__col">
<h2 id="w-daily-h">Daily Word</h2>
<blockquote class="w-daily__verse"><p id="w-daily-text">${esc(dailyFallback)}</p></blockquote>
<p class="w-daily__ref" id="w-daily-ref">${esc(psaBook.name)} 23:1 · ${esc(TRANSLATION.label)}</p>
<p class="w-actions"><a class="w-btn w-btn--primary" href="/">Read in the app</a></p>
</div></div>
</section>
<section class="w-section w-section--trs">
<div class="w-inner w-split">
<div class="w-split__head"><h2>The five translations</h2><p class="w-more"><a href="/translations">Translations</a></p></div>
<ul class="w-trs">
${TR.map((t) => `<li class="w-tr"><div class="w-tr__text"><h3>${t.name}</h3><p>${t.text}</p></div><div class="w-tr__verse"><p class="w-spec"><sup>${SPECIMEN.v}</sup> ${esc(verseOf(t.id, SPECIMEN.book, SPECIMEN.ch, SPECIMEN.v))}</p><p class="w-spec-ref">${esc(specBook.name)} ${SPECIMEN.ch}:${SPECIMEN.v}</p></div></li>`).join('\n')}
</ul>
</div>
</section>
<section class="w-band" aria-label="The app on a phone">
<div class="w-inner w-band__grid">
<p class="w-lead">${esc(ABOUT_INTRO)}</p>
<div class="w-phones">
<div class="w-device w-device--phone">${img('reader-mobile', [390, 780], 844, '(min-width: 48rem) 220px, 42vw', 'The reader on a phone: John 1 set at a comfortable reading size, with the Compare, Listen and Speed controls above the verses.')}</div>
<div class="w-device w-device--phone">${img('home-mobile', [390, 780], 844, '(min-width: 48rem) 220px, 42vw', 'The Today screen on a phone: the greeting, today’s verse and the Continue reading and Browse the Bible sections.')}</div>
</div>
</div>
</section>
<section class="w-section">
<div class="w-inner w-split">
<div class="w-split__head"><h2>How to use the app</h2><p class="w-more"><a href="/how-to-use">How to use</a></p></div>
<ul class="w-feats">
${HOW.map(([h, t]) => `<li><h3>${h}</h3><p>${first(t)}</p></li>`).join('\n')}
</ul>
</div>
</section>
<section class="w-close">
<div class="w-inner">
<figure class="w-fig">
<blockquote class="w-verse"><p>${esc(verseOf('webster', HERO.book, HERO.ch, HERO.v))}</p></blockquote>
<figcaption class="w-cite">${esc(heroBook.name)} ${HERO.ch}:${HERO.v} · ${esc(TRANSLATION.label)}</figcaption>
</figure>
<p class="w-actions"><a class="w-btn w-btn--primary" href="/">Open the app</a><a class="w-btn w-btn--line" href="/bible">Browse the books online</a></p>
<nav class="w-links" aria-label="Explore"><a href="/translations">Translations</a><a href="/#/affirmation">Affirmations</a><a href="/#/search">Search</a><a href="/how-to-use">How to use</a><a href="/about">About</a></nav>
</div>
</section>`;
emit('/welcome', {
  title: `${APP_NAME} — ${TAGLINE}`,
  description: `${APP_NAME} is a free Bible reading and study app with five public-domain English translations, offline reading, audio and compare tools.`,
  priority: '0.8',
  bodyClass: 'doc welcome',
  mainClass: 'welcome__main',
  topbar: welcomeTop,
  preload: ['playfair-display.woff2', 'manrope.woff2'],
  scripts: ['/js/welcome-daily.js'],
  body: welcomeBody,
});

/* ---- sitemap ---------------------------------------------------------------- */
const core = [['/', '1.0', 'weekly'], ['/legal/privacy', '0.3', 'monthly'], ['/legal/terms', '0.3', 'monthly'], ['/legal/licences', '0.3', 'monthly'], ['/legal/faq', '0.3', 'monthly']];
const entry = (p, pri, freq) => `  <url>\n    <loc>${SITE}${p}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${pri}</priority>\n  </url>`;
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...core.map(([p, pri, f]) => entry(p, pri, f)), ...urls.map((u) => entry(u.path, u.priority, 'monthly'))].join('\n')}
</urlset>
`);

console.log(`Built ${urls.length} pages: ${chapterCount} chapters (${verseCount} verses), ${canon.length} books, index, 4 guides. Sitemap lists ${urls.length + core.length} URLs.`);
