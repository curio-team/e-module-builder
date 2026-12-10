/**
 * Heading anchor ids. Shared by the browser (headings.js assigns the ids) and the
 * build (the search index links to them), so both always agree on the slug.
 */

export function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

/** Returns a function that maps heading text to a unique id within one document. */
export function createHeadingIdAllocator() {
  const used = new Set()
  return (text) => {
    const base = slugify(text.trim()) || 'heading'
    let id = base
    let n = 2
    while (used.has(id)) id = `${base}-${n++}`
    used.add(id)
    return id
  }
}
