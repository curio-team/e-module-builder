/**
 * MiniSearch configuration, shared by the build (build.mjs creates the index) and
 * the browser (search/index.js loads it). A serialized index can only be loaded
 * with the options it was built with, so both sides import them from here.
 */

/** Lowercase and strip diacritics, so "categorieen" finds "categorieën". */
export function foldText(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export const SEARCH_OPTIONS = {
  boost: { title: 3 },
  prefix: true,
  // Allow a typo or two in longer words; short words must match exactly.
  fuzzy: (term) => (term.length > 4 ? 0.2 : false),
  combineWith: 'AND',
}

export const INDEX_OPTIONS = {
  fields: ['title', 'text'],
  storeFields: ['title', 'context', 'href', 'text'],
  processTerm: (term) => foldText(term) || null,
  searchOptions: SEARCH_OPTIONS,
}
