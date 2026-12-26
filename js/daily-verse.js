/* The Daily Word: a rota of references, not text. The verse itself is always read from the
   chosen translation's own file. Shared by the Today screen and the /welcome page so both show the same verse. */
import * as bible from './bible-engine.js';

export const DAILY = [
  ['PSA', 23, 1], ['JHN', 3, 16], ['PRO', 3, 5], ['ISA', 40, 31], ['ROM', 8, 28],
  ['PHP', 4, 13], ['JOS', 1, 9], ['MAT', 6, 33], ['PSA', 46, 1], ['JER', 29, 11],
  ['HEB', 11, 1], ['GAL', 5, 22], ['PSA', 119, 105], ['1CO', 13, 4], ['EPH', 2, 8],
  ['MAT', 11, 28], ['PSA', 27, 1], ['ROM', 12, 2], ['ISA', 41, 10], ['2CO', 5, 17],
  ['PRO', 16, 3], ['JAS', 1, 5], ['PSA', 34, 8], ['COL', 3, 23], ['1PE', 5, 7],
  ['MIC', 6, 8], ['PSA', 91, 1], ['JHN', 14, 6], ['ROM', 5, 8], ['LAM', 3, 22],
  ['ECC', 3, 1], ['MAT', 5, 16], ['PSA', 51, 10], ['HEB', 12, 1], ['1JN', 4, 19],
  ['PSA', 121, 1], ['PRO', 18, 10], ['ACT', 1, 8], ['GAL', 2, 20], ['PHP', 4, 6],
  ['DEU', 31, 6], ['PSA', 139, 14], ['MRK', 12, 30], ['ROM', 15, 13], ['1TH', 5, 16],
  ['JOB', 19, 25], ['PSA', 103, 2], ['ISA', 53, 5], ['LUK', 6, 31], ['2TI', 1, 7],
];

export const dayOfYear = () => {
  const d = new Date();
  const start = Date.UTC(d.getFullYear(), 0, 0);
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000);
};
export const dayIndex = () => dayOfYear() % DAILY.length;


/* Webster's marks supplied words in [square brackets]; a reading card looks better without them. */
export const cleanVerse = (t) => String(t || '').replace(/[\[\]]/g, '');

/* In some translations a Psalm's heading is printed as part of verse 1; show only what follows it. */
const TITLE_LEAD = /^(?:To the chief Musician[^.]*\.\s*)?(?:(?:A |An |Maschil|Michtam|Shiggaion|Al-taschith)[^.]*\.\s*)?/;
export const stripPsalmTitle = (t, bookId, verse) => {
  if (bookId === 'PSA') t = t.replace(/^[A-Z]{3,6}\.\s+(?=[A-Z])/, ''); // Psalm 119's Hebrew letter headings
  if (bookId !== 'PSA' || verse !== 1) return t;
  const rest = t.replace(TITLE_LEAD, '');
  return rest.length > 20 ? rest : t;
};

/** Today's verse: { bookId, chapter, verse, text, ref } for a translation, falling back to Webster's. */
export async function todaysVerse(translationId = 'webster') {
  const [bookId, chapter, verse] = DAILY[dayIndex()];
  let text = '';
  try { text = await bible.getVerse(translationId, bookId, chapter, verse); } catch { text = ''; }
  if (!text && translationId !== 'webster') { try { text = await bible.getVerse('webster', bookId, chapter, verse); } catch { /* offline */ } }
  text = stripPsalmTitle(cleanVerse(text), bookId, verse);
  await bible.loadCanon();
  return { bookId, chapter, verse, text, ref: bible.formatRef(bookId, chapter, verse) };
}
