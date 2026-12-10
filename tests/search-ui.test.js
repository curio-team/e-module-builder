// @vitest-environment jsdom

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { createSearchIndex } from '../src/lib/search-index.mjs'

vi.mock('../src/js/search/load-index.js', async () => {
  const { default: MiniSearch } = await import('minisearch')
  const { INDEX_OPTIONS } = await import('../src/js/search/options.js')
  const index = MiniSearch.loadJS(
    JSON.parse(JSON.stringify(createSearchIndex([
      { title: 'Wat is CSS Grid?', context: 'Week 1 · Theorie', href: '/pages/week1-theorie.html#wat-is-css-grid', text: 'Een raster op de container.' },
      { title: 'Je eerste grid', context: 'Week 1 · Oefening 1', href: '/pages/week1-oefening.html?id=1', text: 'Maak twee kolommen.' },
    ]))),
    INDEX_OPTIONS
  )
  return { loadSearchIndex: () => Promise.resolve(index) }
})

const { initSearch, renderSearchTrigger } = await import('../src/js/search/index.js')

beforeAll(() => {
  // jsdom has <dialog> but not its modal behaviour.
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
  Element.prototype.scrollIntoView ??= function () {}

  document.body.innerHTML = renderSearchTrigger()
  initSearch()
})

const dialog = () => document.querySelector('.search-dialog')
const input = () => document.querySelector('[data-search-input]')
const results = () => [...document.querySelectorAll('.search-result')]
const flush = () => new Promise((r) => setTimeout(r, 0))

async function type(value) {
  input().value = value
  input().dispatchEvent(new Event('input'))
  await flush()
}

beforeEach(() => {
  if (dialog().open) dialog().close()
  input().value = ''
})

describe('search dialog', () => {
  it('opens from the topbar button', () => {
    document.querySelector('[data-search-trigger]').click()
    expect(dialog().open).toBe(true)
  })

  it('opens with Ctrl+K, but not from inside the code editor', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))
    expect(dialog().open).toBe(true)
    dialog().close()

    const editor = document.createElement('div')
    editor.className = 'monaco-editor'
    editor.innerHTML = '<textarea></textarea>'
    document.body.appendChild(editor)
    editor.querySelector('textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))
    expect(dialog().open).toBe(false)
    editor.remove()
  })

  it('opens with "/" unless the reader is typing somewhere', () => {
    const field = document.createElement('input')
    document.body.appendChild(field)
    field.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }))
    expect(dialog().open).toBe(false)
    field.remove()

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }))
    expect(dialog().open).toBe(true)
  })

  it('shows highlighted results with links resolved for the current page', async () => {
    document.querySelector('[data-search-trigger]').click()
    await type('raster')
    expect(results()).toHaveLength(1)
    expect(results()[0].getAttribute('href')).toBe('pages/week1-theorie.html#wat-is-css-grid')
    expect(results()[0].querySelector('.search-result-snippet').innerHTML).toContain('<mark>raster</mark>')
    expect(results()[0].getAttribute('aria-selected')).toBe('true')
  })

  it('moves the selection with the arrow keys and follows it on Enter', async () => {
    document.querySelector('[data-search-trigger]').click()
    await type('grid')
    expect(results()).toHaveLength(2)

    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }))
    const selected = results()[1]
    expect(selected.getAttribute('aria-selected')).toBe('true')
    expect(input().getAttribute('aria-activedescendant')).toBe(selected.id)

    const clicked = vi.fn((e) => e.preventDefault())
    selected.addEventListener('click', clicked)
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))
    expect(clicked).toHaveBeenCalledOnce()
    expect(dialog().open).toBe(false)
  })

  it('says so when nothing matches', async () => {
    document.querySelector('[data-search-trigger]').click()
    await type('zzzzz')
    expect(results()).toHaveLength(0)
    expect(document.querySelector('[data-search-status]').textContent).toContain('Geen resultaten')
  })
})
