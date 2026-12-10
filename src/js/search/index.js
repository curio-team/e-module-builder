import { loadSearchIndex } from './load-index.js'
import { escapeHtml, highlight, snippet } from './snippet.js'
import { sitePath } from '../site-path.js'

// Results come in reading order rather than by score, so keep enough of them
// that a strong match late in the module isn't cut off.
const MAX_RESULTS = 50

const SEARCH_SVG = `<svg class="search-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.08 3.08a.75.75 0 1 1-1.06 1.06l-3.08-3.08A7 7 0 0 1 2 9Z" clip-rule="evenodd" /></svg>`

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

const byReadingOrder = (a, b) => a.id - b.id

/**
 * Matches in the order a student meets them in the module (build.mjs numbers the
 * documents that way). The search gets looser only while it finds nothing:
 * exact and partial words first, then typo-tolerant, then any of the words —
 * those last ones listed by how many of the words they contain.
 */
export function runSearch(index, query) {
  const q = query.trim()
  if (!q) return []

  let results = index.search(q, { fuzzy: false })
  if (!results.length) results = index.search(q)
  if (results.length) return results.sort(byReadingOrder).slice(0, MAX_RESULTS)

  return index.search(q, { combineWith: 'OR' })
    .sort((a, b) => b.queryTerms.length - a.queryTerms.length || byReadingOrder(a, b))
    .slice(0, MAX_RESULTS)
}

/** Topbar button that opens the search; mountLayout puts it in the page shell. */
export function renderSearchTrigger() {
  return `
    <button type="button" data-search-trigger class="search-trigger" aria-label="Zoeken" aria-haspopup="dialog">
      ${SEARCH_SVG}
      <span class="hidden sm:inline">Zoeken</span>
      <kbd class="search-kbd hidden sm:inline" data-search-shortcut>Ctrl K</kbd>
    </button>
  `
}

function renderDialog() {
  const dialog = document.createElement('dialog')
  dialog.className = 'search-dialog'
  dialog.setAttribute('aria-label', 'Zoeken in de e-module')
  dialog.innerHTML = `
    <div class="search-panel">
      <div class="search-input-row">
        ${SEARCH_SVG}
        <input data-search-input type="search" class="search-input"
          placeholder="Zoek in theorie, oefeningen en opdrachten…"
          role="combobox" aria-expanded="false" aria-controls="search-results" aria-autocomplete="list"
          autocomplete="off" spellcheck="false" />
        <kbd class="search-kbd">Esc</kbd>
      </div>
      <div id="search-results" data-search-results role="listbox" aria-label="Zoekresultaten" class="search-results"></div>
      <p data-search-status class="search-status" aria-live="polite"></p>
    </div>
  `
  return dialog
}

function renderResult(result, i) {
  const text = snippet(result.text, result.terms)
  return `
    <a id="search-result-${i}" role="option" aria-selected="false" class="search-result" href="${sitePath(result.href)}">
      <span class="search-result-context">${escapeHtml(result.context ?? '')}</span>
      <span class="search-result-title">${highlight(result.title ?? '', result.terms)}</span>
      ${text ? `<span class="search-result-snippet">${text}</span>` : ''}
    </a>
  `
}

function isTypingTarget(el) {
  return !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"], .monaco-editor')
}

/**
 * Wire up the topbar search button, the Ctrl/Cmd+K and "/" shortcuts and the
 * results dialog. The index is fetched the first time the search opens.
 */
export function initSearch() {
  const trigger = document.querySelector('[data-search-trigger]')
  if (!trigger || document.querySelector('.search-dialog')) return

  const shortcutEl = trigger.querySelector('[data-search-shortcut]')
  if (shortcutEl && isMac()) shortcutEl.textContent = '⌘ K'

  const dialog = renderDialog()
  document.body.appendChild(dialog)
  const input = dialog.querySelector('[data-search-input]')
  const list = dialog.querySelector('[data-search-results]')
  const status = dialog.querySelector('[data-search-status]')

  let active = -1
  let searchToken = 0

  const options = () => [...list.querySelectorAll('[role="option"]')]

  function setActive(i) {
    const items = options()
    if (!items.length) return
    active = (i + items.length) % items.length
    items.forEach((el, n) => el.setAttribute('aria-selected', String(n === active)))
    input.setAttribute('aria-activedescendant', items[active].id)
    items[active].scrollIntoView({ block: 'nearest' })
  }

  function showStatus(message) {
    status.textContent = message
    status.hidden = !message
  }

  async function update() {
    const query = input.value
    const token = ++searchToken
    active = -1
    input.removeAttribute('aria-activedescendant')

    if (!query.trim()) {
      list.innerHTML = ''
      input.setAttribute('aria-expanded', 'false')
      showStatus('Typ een woord om te zoeken in alle theorie, oefeningen en opdrachten.')
      return
    }

    let index
    try {
      index = await loadSearchIndex()
    } catch (err) {
      console.error('Kon de zoekindex niet laden:', err)
      showStatus('Zoeken is op dit moment niet beschikbaar.')
      return
    }
    if (token !== searchToken) return // a newer keystroke already took over

    const results = runSearch(index, query)
    list.innerHTML = results.map(renderResult).join('')
    input.setAttribute('aria-expanded', String(results.length > 0))
    showStatus(results.length ? '' : `Geen resultaten voor “${query.trim()}”.`)
    if (results.length) setActive(0)
  }

  function open() {
    if (dialog.open) return
    dialog.showModal()
    document.body.classList.add('search-open')
    input.select()
    update()
  }

  function close() {
    if (dialog.open) dialog.close()
  }

  dialog.addEventListener('close', () => document.body.classList.remove('search-open'))
  // A click on the ::backdrop lands on the <dialog> element itself.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close()
  })
  // Close before following a link, so a result on the current page (another
  // heading) scrolls into view instead of staying hidden behind the dialog.
  list.addEventListener('click', (e) => {
    if (e.target.closest('a')) close()
  })
  list.addEventListener('mousemove', (e) => {
    const item = e.target.closest('[role="option"]')
    const i = options().indexOf(item)
    if (i !== -1 && i !== active) setActive(i)
  })

  input.addEventListener('input', update)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(active + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(active - 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      options()[active]?.click()
    }
  })

  trigger.addEventListener('click', open)
  // Warm the index up as soon as the button is in reach, so results appear instantly.
  const preload = () => loadSearchIndex().catch(() => {})
  trigger.addEventListener('pointerenter', preload, { once: true })
  trigger.addEventListener('focus', preload, { once: true })

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || dialog.open) return
    const target = e.target
    const ctrlK = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k'
    // Ctrl+K starts a chord in the code editor (e.g. Ctrl+K Ctrl+C), so leave it alone there.
    if (ctrlK && !target?.closest?.('.monaco-editor')) {
      e.preventDefault()
      open()
    } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(target)) {
      e.preventDefault()
      open()
    }
  })
}
