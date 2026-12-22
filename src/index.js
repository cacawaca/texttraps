import words from './proofs/words.js';
import caseSort from './proofs/case-sort.js';
import length from './proofs/length.js';
import names from './proofs/names.js';
import numbersDates from './proofs/numbers-dates.js';
import filesWeb from './proofs/files-web.js';

export const groups = [
  { id: 'words', title: 'Words, search and metrics', proofs: words },
  { id: 'names', title: 'Slugs, names and validation', proofs: names },
  { id: 'case-sort', title: 'Case, sorting and SQL', proofs: caseSort },
  { id: 'length', title: 'Length, cutting and bytes', proofs: length },
  { id: 'numbers-dates', title: 'Plurals, numbers and dates', proofs: numbersDates },
  { id: 'files-web', title: 'Files, HTTP, JSON and PDF', proofs: filesWeb },
];
export const proofs = groups.flatMap((group) => group.proofs.map((proof) => ({ ...proof, group: group.id })));

export { verify, stepsOf, scriptOf, whyNot } from './verify.js';
export { findRuntime, versionsOf } from './runtime.js';
export { renderGroup, renderStep } from './render.js';
export { rules, scanText } from './rules.js';
export { scan } from './scan.js';
