import { describe, it, expect } from 'vitest'
import { findMatches, highlight, snippet } from '../src/js/search/snippet.js'

describe('findMatches', () => {
  it('matches folded terms against the original spelling, as whole words', () => {
    const text = 'Categorieën en subgrid, maar ook Grid.'
    expect(findMatches(text, ['categorieen', 'grid']).map(([s, e]) => text.slice(s, e))).toEqual(['Categorieën', 'Grid'])
  })
})

describe('highlight', () => {
  it('wraps matches in <mark> and escapes everything else', () => {
    expect(highlight('<div> met grid', ['grid'])).toBe('&lt;div&gt; met <mark>grid</mark>')
  })

  it('only escapes when there are no terms', () => {
    expect(highlight('a & b', [])).toBe('a &amp; b')
  })
})

describe('snippet', () => {
  const long = `${'woord '.repeat(40)}hier staat grid-gap uitgelegd ${'meer '.repeat(60)}`.trim()

  it('centres the excerpt on the first match with ellipses on both sides', () => {
    const out = snippet(long, ['grid'], 80)
    expect(out.startsWith('… ')).toBe(true)
    expect(out.endsWith(' …')).toBe(true)
    expect(out).toContain('<mark>grid</mark>-gap')
    expect(out.replace(/<\/?mark>/g, '').length).toBeLessThanOrEqual(80 + 4)
  })

  it('starts at the beginning when nothing matches', () => {
    expect(snippet('Korte tekst.', ['x'])).toBe('Korte tekst.')
  })

  it('returns an empty string for empty text', () => {
    expect(snippet('', ['grid'])).toBe('')
  })
})
