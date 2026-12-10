// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest'
import MiniSearch from 'minisearch'
import { htmlToText, splitHtmlAtHeadings, pageSearchDocuments, createSearchIndex } from '../src/lib/search-index.mjs'
import { INDEX_OPTIONS } from '../src/js/search/options.js'
import { initHeadings } from '../src/js/headings.js'
import { runSearch } from '../src/js/search/index.js'

// The real loader imports src/data/search-index.json, which only exists in a built consumer project.
vi.mock('../src/js/search/load-index.js', () => ({ loadSearchIndex: () => Promise.reject(new Error('not used')) }))

describe('htmlToText', () => {
  it('strips markup, decodes entities and collapses whitespace', () => {
    expect(htmlToText('<p>Een <strong>grid</strong> &amp; een <code>flex&lt;box&gt;</code></p>\n<p>Twee</p>'))
      .toBe('Een grid & een flex<box> Twee')
  })

  it('keeps words joined across inline tags but separates blocks', () => {
    expect(htmlToText('<p><code>grid</code>-gap</p><p>volgende</p>')).toBe('grid-gap volgende')
  })

  it('leaves out interactive components, mermaid source and code-block labels', () => {
    const html = [
      '<p>Uitleg</p>',
      '<x-keuzevraag data-component="keuzevraag" data-config="{&quot;answer&quot;:&quot;geheim&quot;}"><p class="x-component-label">Keuzevraag</p><div data-component-body></div></x-keuzevraag>',
      '<div class="mermaid-diagram"><pre class="mermaid">graph TD; A--&gt;B</pre></div>',
      '<div class="code-block-wrapper"><div class="code-block-label">CSS</div><pre><code class="hljs"><span class="hljs-attribute">display</span>: grid;</code></pre></div>',
    ].join('\n')
    expect(htmlToText(html)).toBe('Uitleg display: grid;')
  })
})

describe('splitHtmlAtHeadings', () => {
  it('splits at h2/h3 and keeps h4 inside its section', () => {
    const { intro, sections } = splitHtmlAtHeadings(
      '<p>Intro</p><h2>Eerste</h2><p>Een</p><h4>Klein</h4><p>Nog</p><h3>Tweede</h3><p>Twee</p>'
    )
    expect(intro).toBe('Intro')
    expect(sections).toEqual([
      { heading: 'Eerste', id: 'eerste', text: 'Een Klein Nog' },
      { heading: 'Tweede', id: 'tweede', text: 'Twee' },
    ])
  })

  it('gives headings the same ids the browser does (duplicates, entities, punctuation, accents)', () => {
    const html = [
      '<h2>Wat is CSS Grid?</h2><p>a</p>',
      '<h3>Rijen &amp; kolommen</h3><p>b</p>',
      '<h2>Wat is CSS Grid?</h2><p>c</p>',
      '<h3>Categorieën in <code>grid-area</code></h3>',
      '<h2>!!!</h2>',
      '<x-hints data-config="{}"><p class="x-component-label">Hints</p><div data-component-body></div></x-hints>',
    ].join('')

    const container = document.createElement('div')
    container.innerHTML = html
    initHeadings(container)
    const browserIds = [...container.querySelectorAll('h2, h3')].map((h) => h.id)

    expect(splitHtmlAtHeadings(html).sections.map((s) => s.id)).toEqual(browserIds)
    expect(browserIds).toEqual(['wat-is-css-grid', 'rijen-kolommen', 'wat-is-css-grid-2', 'categorien-in-grid-area', 'heading'])
  })
})

describe('pageSearchDocuments', () => {
  it('creates a page document plus one per heading that links to its anchor', () => {
    const docs = pageSearchDocuments({
      href: '/pages/week1-theorie.html',
      title: 'De grote bouwstenen',
      context: 'Week 1 · Theorie',
      lead: 'Leerdoel',
      html: '<p>Inleiding</p><h2>Wat is CSS Grid?</h2><p>Een raster.</p>',
    })
    expect(docs).toEqual([
      { title: 'De grote bouwstenen', context: 'Week 1 · Theorie', href: '/pages/week1-theorie.html', text: 'Leerdoel Inleiding' },
      {
        title: 'Wat is CSS Grid?',
        context: 'Week 1 · Theorie · De grote bouwstenen',
        href: '/pages/week1-theorie.html#wat-is-css-grid',
        text: 'Een raster.',
      },
    ])
  })
})

describe('search index', () => {
  const docs = [
    { title: 'Kolommen definiëren', context: 'Week 1', href: '/a', text: 'Met grid-template-columns maak je kolommen.' },
    { title: 'Categorieën', context: 'Week 2', href: '/b', text: 'Groepeer items in categorieën.' },
    { title: 'Flexbox', context: 'Week 3', href: '/c', text: 'Flexbox werkt in één richting.' },
  ]
  // Round-trip through JSON, exactly like build.mjs → search-index.json → browser.
  const index = MiniSearch.loadJS(JSON.parse(JSON.stringify(createSearchIndex(docs))), INDEX_OPTIONS)

  const hrefs = (q) => runSearch(index, q).map((r) => r.href)

  it('finds documents by prefix, ignoring case and diacritics', () => {
    expect(hrefs('kolom')).toEqual(['/a'])
    expect(hrefs('CATEGORIEEN')).toEqual(['/b'])
  })

  it('tolerates a typo in longer words', () => {
    expect(hrefs('flexbx')).toEqual(['/c'])
  })

  it('matches hyphenated code terms', () => {
    expect(hrefs('grid-template-columns')).toEqual(['/a'])
  })

  it('falls back to any word when no document has all of them', () => {
    expect(hrefs('flexbox kolommen').sort()).toEqual(['/a', '/c'])
  })

  it('lists matches in reading order, not by score', () => {
    const ordered = MiniSearch.loadJS(JSON.parse(JSON.stringify(createSearchIndex([
      { title: 'Hoofdstuk 1', context: '', href: '/1', text: 'Terloops: een rechtenmatrix.' },
      { title: 'Rechtenmatrix', context: '', href: '/2', text: 'De rechtenmatrix, de rechtenmatrix en nog eens de rechtenmatrix.' },
      { title: 'Hoofdstuk 3', context: '', href: '/3', text: 'Vul je rechtenmatrix aan.' },
    ]))), INDEX_OPTIONS)
    expect(runSearch(ordered, 'rechtenmatrix').map((r) => r.href)).toEqual(['/1', '/2', '/3'])
  })

  it('only tolerates typos when nothing matches exactly, so near-misses never come first', () => {
    const typos = MiniSearch.loadJS(JSON.parse(JSON.stringify(createSearchIndex([
      { title: 'Vroeg', context: '', href: '/vroeg', text: 'Over rechtenmatrices.' },
      { title: 'Laat', context: '', href: '/laat', text: 'Over de rechtenmatrix.' },
    ]))), INDEX_OPTIONS)
    expect(runSearch(typos, 'rechtenmatrix').map((r) => r.href)).toEqual(['/laat'])
  })

  it('lists any-word fallback results by how many words they contain, then reading order', () => {
    const partial = MiniSearch.loadJS(JSON.parse(JSON.stringify(createSearchIndex([
      { title: 'Een', context: '', href: '/een', text: 'grid' },
      { title: 'Twee', context: '', href: '/twee', text: 'grid en flexbox' },
      { title: 'Drie', context: '', href: '/drie', text: 'flexbox' },
    ]))), INDEX_OPTIONS)
    expect(runSearch(partial, 'grid flexbox subgrid').map((r) => r.href)).toEqual(['/twee', '/een', '/drie'])
  })

  it('returns stored fields for rendering results', () => {
    expect(runSearch(index, 'flexbox')[0]).toMatchObject({ title: 'Flexbox', context: 'Week 3', href: '/c' })
  })

  it('returns nothing for an empty query', () => {
    expect(runSearch(index, '   ')).toEqual([])
  })
})
