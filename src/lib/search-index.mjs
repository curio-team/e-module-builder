import MiniSearch from 'minisearch'
import { INDEX_OPTIONS } from '../js/search/options.js'
import { createHeadingIdAllocator } from '../js/heading-ids.js'

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : match
    }
    return ENTITIES[code.toLowerCase()] ?? match
  })
}

// Interactive <x-*> components carry their content (including answers) in
// data-config. Students search for explanations, not quiz answers, so skip them.
function removeInteractiveComponents(html) {
  return html.replace(/<(x-[a-z-]+)\b[^>]*\bdata-config=[\s\S]*?<\/\1>/g, ' ')
}

/** Readable plain text from rendered HTML: no markup, diagram source or code-block labels. */
export function htmlToText(html) {
  if (!html) return ''
  return decodeEntities(
    removeInteractiveComponents(String(html))
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<pre class="mermaid">[\s\S]*?<\/pre>/g, ' ')
      .replace(/<div class="code-block-label">[\s\S]*?<\/div>/g, ' ')
      // Block-level boundaries become spaces; inline tags vanish so `<code>grid</code>-gap` stays one word.
      .replace(/<\/?(p|div|li|ul|ol|h[1-6]|pre|br|hr|tr|td|th|table|blockquote|section|details|summary|figure|figcaption)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Split rendered HTML at its h2/h3 headings — the headings that headings.js gives
 * an anchor id in the browser, with the same ids.
 */
export function splitHtmlAtHeadings(html) {
  const source = removeInteractiveComponents(String(html ?? ''))
  const headingRe = /<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/gi
  const allocateId = createHeadingIdAllocator()
  const sections = []
  let intro = null
  let lastEnd = 0
  let current = null
  let m

  while ((m = headingRe.exec(source))) {
    const before = source.slice(lastEnd, m.index)
    if (current) current.text = htmlToText(before)
    else intro = htmlToText(before)

    const heading = htmlToText(m[2])
    current = { heading, id: allocateId(heading), text: '' }
    sections.push(current)
    lastEnd = m.index + m[0].length
  }

  const rest = htmlToText(source.slice(lastEnd))
  if (current) current.text = rest
  else intro = rest

  return { intro: intro ?? '', sections }
}

/**
 * Search documents for one content page: one for the page itself (title, lead
 * text and anything before the first heading) plus one per h2/h3 section, which
 * links straight to that heading.
 */
export function pageSearchDocuments({ href, title, context, lead = '', html = '' }) {
  const { intro, sections } = splitHtmlAtHeadings(html)
  return [
    { title: htmlToText(title), context, href, text: [htmlToText(lead), intro].filter(Boolean).join(' ') },
    ...sections
      .filter((s) => s.heading)
      .map((s) => ({
        title: s.heading,
        context: `${context} · ${htmlToText(title)}`,
        href: `${href}#${s.id}`,
        text: s.text,
      })),
  ]
}

/** Build the MiniSearch index and return its serializable form. */
export function createSearchIndex(documents) {
  const index = new MiniSearch(INDEX_OPTIONS)
  index.addAll(documents.map((doc, i) => ({ id: i, ...doc })))
  return index.toJSON()
}
