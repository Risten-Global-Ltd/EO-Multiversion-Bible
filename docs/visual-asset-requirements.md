# EO Bibles — visual asset requirements

Generated from `data/visual-assets.json` (run `node scripts/asset-requirements.mjs`). Photography is supplied by the owner; no unlicensed third-party images are used. Every slot below already works with the original navy and gold artwork (`assets/art/dawn.svg`), so nothing in the interface changes when a photograph arrives: drop the files in, set `"status": "supplied"`, add the alt text, and the slot switches over.

## How to supply an image
1. Export each width listed for the slot, at exactly the listed size, in the listed format.
2. Save under the listed filename (the width is part of the name) in `assets/photo/`.
3. In `data/visual-assets.json` set the slot's `status` to `supplied` and fill in `alt`. Adjust `focal` (x% y%) if the subject sits off-centre.
4. Run `bash tests/run-all.sh`. The service worker cache version is bumped on release.

## General rules for every image
- Original or properly licensed photography only. Keep the licence record with the owner; no stock watermarks.
- No people's faces, no visible text, logos or signage. Scripture is always rendered by the app, never baked into an image.
- sRGB, WebP (JPEG only for the social card), quality about 78, each file under 250 KB where possible (the 1600 px and 2400 px files under 400 KB).
- Keep the area where text sits calm and mid-to-dark; the app adds a gradient overlay, but contrast of 4.5:1 for body text must hold on the final image.
- Do not reuse one photograph in two slots.
- Provide a one-sentence description for the alt text of each image (what is seen, not what it means).

## Still needed (9)

| Slot | Files and widths | Aspect ratio | Placement | Intended composition |
|---|---|---|---|---|
| `daily-word-app` | `assets/photo/daily-word-app-640.webp`, `assets/photo/daily-word-app-1024.webp`, `assets/photo/daily-word-app-1600.webp` (640×360, 1024×576, 1600×900) | 16:9 (also cropped to 4:5 on phones) | In-app Today screen, behind today's verse | Calm natural landscape (still water, dawn hills or open sky). Keep the lower 45% quiet and darker so the verse is legible. Different image from the welcome page. Text overlay: bottom. Focal point 50% 40%. |
| `daily-word-night` | `assets/photo/daily-word-night-640.webp`, `assets/photo/daily-word-night-1024.webp`, `assets/photo/daily-word-night-1600.webp` (640×360, 1024×576, 1600×900) | 16:9 | In-app Today screen in the Midnight appearance (optional, falls back to daily-word-app) | Night sky over still water or hills, deep navy tones with a warm gold horizon glow. Text overlay: bottom. Focal point 50% 45%. |
| `library-old-testament` | `assets/photo/library-old-testament-640.webp`, `assets/photo/library-old-testament-1024.webp`, `assets/photo/library-old-testament-1600.webp` (640×267, 1024×427, 1600×667) | 12:5 | Bible Library, Old Testament band | Ancient landscape: desert dawn, olive grove or stone hills. Warm gold light. Quiet on the left third for the heading. Text overlay: left. Focal point 50% 50%. |
| `library-new-testament` | `assets/photo/library-new-testament-640.webp`, `assets/photo/library-new-testament-1024.webp`, `assets/photo/library-new-testament-1600.webp` (640×267, 1024×427, 1600×667) | 12:5 | Bible Library, New Testament band | Galilee-style shoreline or a hillside at first light. Clear sky. Quiet on the left third for the heading. Text overlay: left. Focal point 50% 50%. |
| `audio-listen` | `assets/photo/audio-listen-640.webp`, `assets/photo/audio-listen-1024.webp`, `assets/photo/audio-listen-1600.webp` (640×360, 1024×576, 1600×900) | 16:9 | Audio player artwork, behind the reading controls | Peaceful dusk landscape with a soft horizon; no people, no text. Text overlay: bottom. Focal point 50% 50%. |
| `welcome-closing` | `assets/photo/welcome-closing-1024.webp`, `assets/photo/welcome-closing-1600.webp`, `assets/photo/welcome-closing-2400.webp` (1024×427, 1600×667, 2400×1000) | 12:5 | /welcome, closing verse section | Wide panoramic sky or mountain ridge at golden hour. Different image from the other slots. Text overlay: bottom. Focal point 50% 50%. |
| `social-card` | `assets/photo/social-card-1200.jpg` (1200×630) | 1.91:1 | Open Graph / social share image | Brand-led: navy ground, gold arc, a single photographic element. Leave the centre third clear for the title. Text overlay: none. Focal point 50% 50%. |
| `home-gate-old-testament` | `assets/photo/home-gate-old-testament-480.webp`, `assets/photo/home-gate-old-testament-800.webp` (480×600, 800×1000) | 4:5 (portrait) | Home, Old Testament gateway tile under Browse the Bible | Ancient landscape in portrait: stone hills, desert dawn or an olive grove with warm gold light. Keep the lower 40% darker and quiet; the title sits there. Text overlay: bottom. Focal point 50% 40%. |
| `home-gate-new-testament` | `assets/photo/home-gate-new-testament-480.webp`, `assets/photo/home-gate-new-testament-800.webp` (480×600, 800×1000) | 4:5 (portrait) | Home, New Testament gateway tile under Browse the Bible | Galilee-style scene in portrait: still lake shore, a small wooden boat, olive trees or low hills at first light. Keep the lower 40% darker and quiet; the title sits there. Text overlay: bottom. Focal point 50% 40%. |

## Already supplied (1)

| Slot | Files | Aspect ratio | Placement |
|---|---|---|---|
| `daily-word-sunrise` | `assets/photo/daily-word-sunrise-640.webp`, `assets/photo/daily-word-sunrise-1024.webp`, `assets/photo/daily-word-sunrise-1600.webp` | 16:9 | /welcome Daily Word section, and the Home hero directly below the header |

## Product showcase screenshots
`assets/showcase/` holds authentic screenshots of the app used on /welcome. They are regenerated from the live interface with the Playwright scripts in `tests/tools/`, so they stay true to the product; replace them with iPhone captures if preferred (portrait 1170×2532 and a desktop 1600×1000 capture).
