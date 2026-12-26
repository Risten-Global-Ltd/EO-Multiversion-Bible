# EO Bibles daily affirmations — editorial standard

Owner: Risten Global Ltd. Language: British English (en-GB). Programme: 25 December 2026 to 31 December 2027, 372 entries, shown one per local day in sequence.

## What an entry is
A powerful first-person declaration meant to be spoken aloud. It is not a short quotation, a devotional, a sermon or a motivational essay. The seven December entries in `2026/12.json` are the approved editorial benchmark for depth, intensity, rhythm and length.

## Length
Editorial revision 2.0 (owner correction, 26 December 2026): target 140–160 words, maximum 175, average about 150. Titles, dates and references are not counted. Two or three short paragraphs separated by a blank line are allowed; the text is never truncated mechanically. Each entry is reviewed individually, removes redundant declarations, unnecessary adjectives and lengthy explanation, keeps a natural spoken rhythm and ends in faith, victory, gratitude or praise.

## Every entry shows
Identity in Christ; confidence in God's Word; spiritual assurance; bold and purposeful expression; awareness of divine grace; constructive thinking; courage and strength; faith-inspired action; personal responsibility; joyful thanksgiving.

## Shape (a framework, not a template)
Biblical revelation → personal identity → consciousness of divine realities → confident declarations → practical expression in thoughts, words and actions → triumphant thanksgiving. Vary openings, vocabulary, cadence and closings. "I affirm that…" is one opening among many.

## Voice
Original to EO Bibles. No impersonation of any minister or author, and no reproduction of existing devotional publications. Do not reword one entry into another.

## Scripture
Three to four references per entry, held separately from the text. Each must exist in the Scripture datasets and be used in its context. Automated checks confirm existence only; contextual review is still required.

The affirmations paraphrase Scripture far more than they quote it, and where a passage is echoed closely it follows the sense of a modern translation rather than any of the five public-domain texts in the app. Before any entry is approved, the owner must check that no passage reproduces the wording of a copyrighted translation (ESV, NIV, NLT and similar) beyond what is permitted, and reword it where it does. Do not mark entries approved without that review.

## Care
No promises of guaranteed medical cures, immunity from adversity or guaranteed financial outcomes, and no suggestion that suffering shows weak faith. Spiritual confidence without irresponsible factual guarantees.

## Status
`draft` → `reviewed` → `approved`. The seven benchmark entries are `pending_owner_review` until the owner approves them. Nothing is marked approved without the owner's authorisation.

## Review rubric (internal aid, not independent assurance)
Biblical grounding 25 · spiritual intensity 20 · originality and vocabulary 15 · practical value 15 · spoken rhythm 15 · length, grammar, format 10. Minimum target 90/100.

## Tooling
`node scripts/affirmations.mjs` validates every month file (dates, sequence, duplicates, metadata, word counts, reference existence, repeated sentences, near-duplicates) and rebuilds `master.json`, `manifest.json`, `master.md` and `data/daily-affirmations.json`. `--check` validates only.
