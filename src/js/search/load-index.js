import MiniSearch from 'minisearch'
import { INDEX_OPTIONS } from './options.js'

let indexPromise = null

/**
 * The index build.mjs wrote to src/data/search-index.json. Vite splits it into a
 * separate chunk, so it is only downloaded once someone opens the search.
 */
export function loadSearchIndex() {
  indexPromise ??= import('../../data/search-index.json')
    .then((m) => MiniSearch.loadJS(m.default, INDEX_OPTIONS))
    .catch((err) => {
      indexPromise = null
      throw err
    })
  return indexPromise
}
