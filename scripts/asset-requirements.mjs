// Generates docs/visual-asset-requirements.md from data/visual-assets.json.
// Run: node scripts/asset-requirements.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const m = JSON.parse(readFileSync('data/visual-assets.json', 'utf8'));
const rows = Object.entries(m.slots);
const files = (s) => s.widths.map((w) => `\`${s.file}-${w}.${s.ext}\``).join(', ');
const height = (s, w) => Math.round((w * s.h) / s.w);
const sizes = (s) => s.widths.map((w) => `${w}×${height(s, w)}`).join(', ');
const needed = rows.filter(([, s]) => s.status !== 'supplied');
const done = rows.filter(([, s]) => s.status === 'supplied');

let out = `# EO Bibles — visual asset requirements

Generated from \`data/visual-assets.json\` (run \`node scripts/asset-requirements.mjs\`). Photography is supplied by the owner; no unlicensed third-party images are used. Every slot below already works with the original navy and gold artwork (\`assets/art/dawn.svg\`), so nothing in the interface changes when a photograph arrives: drop the files in, set \`"status": "supplied"\`, add the alt text, and the slot switches over.

## How to supply an image
1. Export each width listed for the slot, at exactly the listed size, in the listed format.
2. Save under the listed filename (the width is part of the name) in \`assets/photo/\`.
3. In \`data/visual-assets.json\` set the slot's \`status\` to \`supplied\` and fill in \`alt\`. Adjust \`focal\` (x% y%) if the subject sits off-centre.
4. Run \`bash tests/run-all.sh\`. The service worker cache version is bumped on release.

## General rules for every image
- Original or properly licensed photography only. Keep the licence record with the owner; no stock watermarks.
- No people's faces, no visible text, logos or signage. Scripture is always rendered by the app, never baked into an image.
- sRGB, WebP (JPEG only for the social card), quality about 78, each file under 250 KB where possible (the 1600 px and 2400 px files under 400 KB).
- Keep the area where text sits calm and mid-to-dark; the app adds a gradient overlay, but contrast of 4.5:1 for body text must hold on the final image.
- Do not reuse one photograph in two slots.
- Provide a one-sentence description for the alt text of each image (what is seen, not what it means).

## Still needed (${needed.length})

| Slot | Files and widths | Aspect ratio | Placement | Intended composition |
|---|---|---|---|---|
`;
for (const [k, s] of needed) {
  out += `| \`${k}\` | ${files(s)} (${sizes(s)}) | ${s.ratio} | ${s.placement} | ${s.composition} Text overlay: ${s.overlay}. Focal point ${s.focal}. |\n`;
}
out += `
## Already supplied (${done.length})

| Slot | Files | Aspect ratio | Placement |
|---|---|---|---|
`;
for (const [k, s] of done) out += `| \`${k}\` | ${files(s)} | ${s.ratio} | ${s.placement} |\n`;
out += `
## Product showcase screenshots
\`assets/showcase/\` holds authentic screenshots of the app used on /welcome. They are regenerated from the live interface with the Playwright scripts in \`tests/tools/\`, so they stay true to the product; replace them with iPhone captures if preferred (portrait 1170×2532 and a desktop 1600×1000 capture).
`;
writeFileSync('docs/visual-asset-requirements.md', out);
console.log(`wrote docs/visual-asset-requirements.md (${needed.length} needed, ${done.length} supplied)`);
