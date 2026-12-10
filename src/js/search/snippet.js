import { foldText } from './options.js'

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// foldText per character, so every index still points at the same character of
// the original text (needed to put <mark> around the original spelling).
function foldAligned(text) {
  let out = ''
  for (const ch of text) {
    const folded = foldText(ch)
    out += folded.length === ch.length ? folded : ch
  }
  return out
}

/** [start, end) ranges where any of the (already folded) index terms occurs as a whole word. */
export function findMatches(text, terms) {
  const words = [...new Set(terms)].filter(Boolean).sort((a, b) => b.length - a.length).map(escapeRegExp)
  if (!text || !words.length) return []
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'gu')
  return [...foldAligned(text).matchAll(re)].map((m) => [m.index, m.index + m[0].length])
}

function renderRanges(text, ranges, from, to) {
  let html = ''
  let pos = from
  for (const [start, end] of ranges) {
    if (end <= from || start >= to) continue
    const s = Math.max(start, pos)
    const e = Math.min(end, to)
    html += escapeHtml(text.slice(pos, s)) + `<mark>${escapeHtml(text.slice(s, e))}</mark>`
    pos = e
  }
  return html + escapeHtml(text.slice(pos, to))
}

/** Escaped HTML of `text` with every matched term wrapped in <mark>. */
export function highlight(text, terms) {
  return renderRanges(text, findMatches(text, terms), 0, text.length)
}

/**
 * An excerpt of about `length` characters around the first match, escaped and
 * highlighted; the start of the text when nothing matches.
 */
export function snippet(text, terms, length = 160) {
  if (!text) return ''
  const ranges = findMatches(text, terms)
  let start = ranges.length ? Math.max(0, ranges[0][0] - 40) : 0
  if (start > 0) {
    const space = text.indexOf(' ', start)
    if (space !== -1 && space < ranges[0][0]) start = space + 1
  }
  let end = Math.min(text.length, start + length)
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end)
    if (space > start) end = space
  }
  return `${start > 0 ? '… ' : ''}${renderRanges(text, ranges, start, end)}${end < text.length ? ' …' : ''}`
}
