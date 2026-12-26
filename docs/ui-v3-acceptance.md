# UI v3 — acceptance pack (branch `ui-v3`, not deployed)

Status: development complete for Steps 1–5. **Production deployment: NO GO** until the owner issues the instruction DEPLOY. `main` is untouched (`287be4f`).

## What changed (by step)
1. Fonts (Manrope, Playfair Display, Source Serif 4), type scale and 8-point spacing tokens.
2. Flagship homepage: hero "The Word. / Alive in You.", three approved buttons, real-screenshot desktop and phone showcase, supplied `daily-word-sunrise` photograph (16:9) placed once.
3. Bible Library (Testament separation), Daily Word (cinematic-ready, accessible overlay), Daily Affirmation (full text preserved, restrained accents), five-tab bottom navigation (safe-area spacing, 44 px targets).
4. Listen session and mini-player (keeps audio going between screens); Compare workspace (`#/compare/BOOK/CHAPTER?v=VERSE`): parallel columns on desktop, labelled stack on phones, translation chips remembered.
5. Verification (this document), asset requirements (`docs/visual-asset-requirements.md`).

Also in this branch: all 372 affirmations revised to 140–160 words (max 175, mean 152.8), 3–4 Scripture references each.

## Scripture content integrity
- `tests/scripture-checksums.sha256` verified in the full suite: ALL PASS.
- `git diff github/main..HEAD -- data/translations` is empty: no Scripture file, translation, URL scheme or licence text was changed.
- Hash routes, deep links and static pages are unchanged; `/welcome` is additive.

## Functional regression (`bash tests/run-all.sh`)
Scripture checksums, affirmation manuscript, static pages build, contrast (3 themes), routes, home, phase 1 tokens/nav, phase 2 home, phase 2 welcome, phase 3 reader, phase 4 responsive, phase 5 features, daily affirmation, affirmation actions, listen session / mini-player (40 checks), compare workspace (25 checks): **EVERYTHING PASSED**.

## Accessibility
- axe-core 4 (WCAG 2.0/2.1/2.2 A and AA plus best-practice rules) on 12 screens × Day/Sepia/Night × desktop 1440 and phone 390: **0 violations** (after fixing the Compare table row/cell semantics found by the first run).
- Lighthouse accessibility, best-practices and SEO: 100 on every tested page.
- Contrast test passes in all three themes. Interactive targets ≥ 44 px (tested on Compare and audio screens).
- Not done: screen-reader pass with VoiceOver/TalkBack on a real device.

## Performance (Lighthouse 13.9.1, mobile profile = simulated slow 4G + 4× CPU, local server with Brotli like production)
| Page | Before (main) LCP | After LCP | After score | CLS | TBT |
|---|---|---|---|---|---|
| Home | 4.39 s | 2.79 s | 96 | 0 | 21 ms |
| Reader (John 3) | 3.55 s | 3.36 s | 92 | 0 | 0 |
| Welcome | n/a | 1.39 s | 100 | 0 | 1 ms |
| Library | n/a | 2.26 s | 98 | 0 | 0 |
| Daily Word | n/a | 3.34 s | 92 | 0 | 0 |
| Affirmation | n/a | 1.15 s | 100 | 0 | 1 ms |
| Compare | n/a | 4.00 s | 87 | 0.049 | 0 |

Desktop profile: home 97 (LCP 1.25 s), welcome 100 (LCP 0.69 s), CLS 0.
INP (field metric; approximated by event timing under 4× CPU throttle on phone emulation): worst interaction 112 ms (target ≤ 200 ms).

Targets: CLS ≤ 0.1 met everywhere. INP ≤ 200 ms met in the sample. **LCP ≤ 2.5 s is not met on Home (2.79 s), Reader (3.36 s), Daily Word (3.34 s) and Compare (4.00 s) under the simulated slow-4G profile.** The reader text cannot paint until the book file for the chapter has been fetched (a request chain: page → modules → book data). Home improved by 1.6 s against `main`. Real-device and real-network field data has not been collected.

## Design tokens, typography, components
- Palette tokens in `css/tokens.css`: Midnight Navy #0B1529, Deep Ink #172338, Heritage Gold #B39349 (gold text on light uses #7A5F20), Warm Ivory #F8F6F0, Slate #536176, Soft Silver #E2E6ED, Midnight Black #090F1C. Three appearance modes: Day, Sepia, Night (plus Auto).
- Type: Playfair Display (headlines), Manrope (interface), Source Serif 4 (Scripture, affirmations). Scale `--fs-12 … --fs-49`; reading text default 19 px (range 15–30).
- Spacing `--sp-1 … --sp-9` (4 px base, 8-point rhythm).
- Components: top bar, five-tab bottom nav and desktop rail, Today card, hero, device showcase, library lists, reader, verse sheet, Compare sheet and workspace, listen player, mini-player, affirmation reader and action bar, speed chips, toasts, visual slots.

## Visual assets
Replaceable slots live in `data/visual-assets.json` and render through `js/visual-slot.js` with the navy/gold `assets/art/dawn.svg` fallback. 1 supplied (`daily-word-sunrise`), 7 awaiting images; filenames, sizes, ratios and composition are in `docs/visual-asset-requirements.md`.

## Unresolved issues and limits
1. LCP target not met on four screens (see above); a fix would be a head-level preload of the chapter file, which needs an architectural change (not made).
2. Phone header title truncates ("EO Multiversi…") now that the search icon sits in the header.
3. Photographic imagery pending: pages use the navy/gold artwork fallback until the owner supplies the 7 images.
4. Never tested on a real iPhone: long-press highlight, text-to-speech continuing in the background (iOS may stop speech when the page is hidden), mini-player behaviour, safe-area spacing.
5. Search, Plans, Study and Settings left the bottom bar (five tabs); they are reached through the desktop rail, header search icon and Home links.
6. Affirmations: Scripture-wording copyright review is still the owner's; 7 December entries `pending_owner_review`, the rest `draft`.
7. Affirmation short-form v3 live check and `affirmations-v4` drafts still await the owner.
8. Leftover remote branches `preview-check` and `preview-check-2` could not be deleted from the sandbox (403).
