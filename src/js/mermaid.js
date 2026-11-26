// Renders ```mermaid code fences (emitted by build.mjs as <pre class="mermaid">)
// into SVG diagrams. Mermaid is large, so it's only loaded on pages that
// actually contain a diagram.

let mermaidPromise = null

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'default',
        fontFamily: 'inherit',
      })
      return mermaid
    })
  }
  return mermaidPromise
}

/**
 * Render all not-yet-rendered Mermaid diagrams inside `container`.
 * On a syntax error the diagram source stays visible, with an error note.
 */
export async function initMermaid(container) {
  if (!container) return
  const nodes = [...container.querySelectorAll('pre.mermaid:not([data-processed])')]
  if (!nodes.length) return

  let mermaid
  try {
    mermaid = await loadMermaid()
  } catch (err) {
    console.error('Mermaid kon niet geladen worden:', err)
    return
  }

  for (const node of nodes) {
    const source = node.textContent
    try {
      await mermaid.run({ nodes: [node] })
    } catch (err) {
      console.error('Mermaid-diagram kon niet getekend worden:', err)
      node.textContent = source
      node.dataset.processed = 'error'
      node.closest('.mermaid-diagram')?.classList.add('mermaid-diagram--error')
    }
  }
}
