import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import matter from '@11ty/gray-matter'
import { Marked } from 'marked'
import hljs from 'highlight.js';
import YAML from 'yaml'
import { INTERACTIVE_TAGS, getComponentMeta } from './src/js/x-components/registry.js'
import { renderComponentLabel } from './src/js/x-components/shared.js'
import { extractKeywordsFromMarkdown, mergeKeywordLists } from './src/js/components/word-search/keywords.js'
import { languageLabel } from './src/lib/language-labels.mjs'
import { pageSearchDocuments, htmlToText, createSearchIndex } from './src/lib/search-index.mjs'

const PKG_DIR = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_DIR = process.env.E_MODULE_PROJECT_DIR ?? process.cwd()
const CONTENT = path.join(PROJECT_DIR, 'content')
const SRC_DATA = path.join(PROJECT_DIR, 'src/data')
const PAGES = path.join(PROJECT_DIR, 'pages')
const TEMPLATES = path.join(PKG_DIR, 'templates/pages')

function escapeHtmlText(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

const marked = new Marked({
  renderer: {
    code({ text, lang }) {
      const rawLang = (lang ?? '').trim().split(/\s+/)[0].toLowerCase()
      // ```mermaid fences become a diagram placeholder; src/js/mermaid.js renders
      // it in the browser. The escaped source stays readable if JS fails.
      if (rawLang === 'mermaid') {
        return `<div class="mermaid-diagram"><pre class="mermaid">${escapeHtmlText(text)}</pre></div>\n`
      }
      const language = hljs.getLanguage(rawLang) ? rawLang : 'plaintext'
      const highlighted = hljs.highlight(text, { language }).value
      const label = rawLang && rawLang !== 'plaintext' ? languageLabel(rawLang) : null
      const labelHtml = label ? `<div class="code-block-label">${label}</div>` : ''
      return `<div class="code-block-wrapper">${labelHtml}<pre><code class="hljs language-${language}">${highlighted}</code></pre></div>\n`
    },
  },
})

const SECTION_RE = /^([a-zA-Z]+)(\d+)$/

function sectionLabel(prefix, num) {
  return `${prefix.charAt(0).toUpperCase()}${prefix.slice(1)} ${num}`
}

// ─── helpers ────────────────────────────────────────────────────────────────

// Content pages are always rendered into pages/*.html, so a root-absolute
// link written in Markdown (e.g. "/pages/week1-oefeningen.html") must be
// resolved relative to that directory — mirrors sitePath.js's runtime logic,
// but baked in at build time so links work without JS and under any
// GitHub Pages subpath.
function resolveSiteAbsolutePath(sitePath) {
  const trimmed = sitePath.slice(1)
  if (trimmed.startsWith('pages/')) return trimmed.slice('pages/'.length)
  return `../${trimmed}`
}

function rewriteAssetPaths(html, basePath) {
  if (!html) return html
  if (basePath) {
    const prefix = `../${basePath}/`
    html = html.replace(
      /(<img\s[^>]*\bsrc=")(?!https?:\/\/|\/|data:|\.\.)([^"]+)(")/g,
      `$1${prefix}$2$3`
    )
    html = html.replace(
      /(<a\s[^>]*\bhref=")(?!https?:\/\/|\/|#|mailto:|\.\.)([^"]+)(")/g,
      `$1${prefix}$2$3`
    )
  }
  html = html.replace(
    /(<img\s[^>]*\bsrc=")\/(?!\/)([^"]+)(")/g,
    (_, pre, sitePath, post) => `${pre}${resolveSiteAbsolutePath('/' + sitePath)}${post}`
  )
  html = html.replace(
    /(<a\s[^>]*\bhref=")\/(?!\/)([^"]+)(")/g,
    (_, pre, sitePath, post) => `${pre}${resolveSiteAbsolutePath('/' + sitePath)}${post}`
  )
  return html
}

function copyStaticAssets() {
  const PUBLIC_DIR = path.join(PROJECT_DIR, 'public')

  const pkgPublic = path.join(PKG_DIR, 'public')
  if (fs.existsSync(pkgPublic)) {
    fs.cpSync(pkgPublic, PUBLIC_DIR, { recursive: true })
  }

  function walkAndCopy(srcDir, relPath) {
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      const srcPath = path.join(srcDir, entry.name)
      const destRel = relPath ? `${relPath}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        walkAndCopy(srcPath, destRel)
      } else if (!entry.name.endsWith('.md') && !entry.name.endsWith('.html')) {
        const destPath = path.join(PUBLIC_DIR, destRel)
        fs.mkdirSync(path.dirname(destPath), { recursive: true })
        fs.copyFileSync(srcPath, destPath)
      }
    }
  }
  walkAndCopy(CONTENT, '')
}

// The id keys the saved checkbox state, so fall back to the position when an author omits it.
function normalizeCriteria(criteria) {
  return (criteria ?? []).map((c, i) => ({ ...c, id: c.id ?? `criterion-${i}` }))
}

function readMd(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8')
  return matter(raw)
}

function writeJson(dir, filename, data) {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, filename), JSON.stringify(data, null, 2))
}

function applyTemplate(tpl, vars) {
  return Object.entries(vars).reduce(
    (str, [k, v]) => str.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'g'), v),
    tpl
  )
}

function warnDeadNavLinks(markdown, filePath, dirName, { hasQuiz, hasAssignment, hasTheoryAssessment, hasPracticalAssessment }) {
  const linkRe = /\[[^\]]+\]\(([^)]+)\)/g
  let m
  while ((m = linkRe.exec(markdown ?? ''))) {
    const file = m[1].split('/').pop()
    if (file === `${dirName}-meetmoment.html` && !hasQuiz)
      console.warn(`⚠ ${filePath}: link naar "${file}" maar er is geen quiz.md voor ${dirName}`)
    else if (file === `${dirName}-inleveropdracht.html` && !hasAssignment)
      console.warn(`⚠ ${filePath}: link naar "${file}" maar er is geen assignment.md voor ${dirName}`)
    else if (file === 'meetmoment-theorie.html' && !hasTheoryAssessment)
      console.warn(`⚠ ${filePath}: link naar "meetmoment-theorie.html" maar er is geen theory-assessment.md`)
    else if (file === 'meetmoment-praktijk.html' && !hasPracticalAssessment)
      console.warn(`⚠ ${filePath}: link naar "meetmoment-praktijk.html" maar er is geen practical-assessment.md`)
  }
}

function collectSectionMarkdown(dir) {
  const chunks = []
  for (const name of ['theory.md', 'quiz.md', 'assignment.md']) {
    const filePath = path.join(dir, name)
    if (fs.existsSync(filePath)) chunks.push(fs.readFileSync(filePath, 'utf8'))
  }
  const exDir = path.join(dir, 'exercises')
  if (fs.existsSync(exDir)) {
    for (const file of fs.readdirSync(exDir)) {
      if (file.endsWith('.md')) chunks.push(fs.readFileSync(path.join(exDir, file), 'utf8'))
    }
  }
  return chunks.join('\n')
}

const woordzoekerData = { weeks: {}, module: [] }

// ─── search index ───────────────────────────────────────────────────────────
// Every page a student can read becomes searchable documents; long pages are
// split at their h2/h3 headings so a result links straight to that anchor.
// Quizzes are indexed by title only, so search never gives away answers.
// Documents are collected per section and put in reading order in step 5c:
// the browser lists matches in that order.

const searchDocsBySection = new Map()

function addSectionToSearch({ dirName, label, theory, summary, exercises, quizTitle, assignment }) {
  const searchDocs = []
  searchDocsBySection.set(dirName, searchDocs)

  searchDocs.push(...pageSearchDocuments({
    href: `/pages/${dirName}-theorie.html`,
    title: theory.title ?? label,
    context: `${label} · Theorie`,
    lead: [theory.goal, summary].filter(Boolean).join(' '),
    html: theory.html,
  }))

  for (const ex of exercises) {
    searchDocs.push({
      title: htmlToText(ex.title ?? `Oefening ${ex.id}`),
      context: `${label} · Oefening${ex.id != null ? ` ${ex.id}` : ''}`,
      href: ex.id != null ? `/pages/${dirName}-oefening.html?id=${ex.id}` : `/pages/${dirName}-oefeningen.html`,
      text: [ex.descriptionHtml ?? ex.descriptionInlineHtml, ex.taskHtml].map(htmlToText).filter(Boolean).join(' '),
    })
  }

  if (quizTitle) {
    searchDocs.push({ title: quizTitle, context: `${label} · Quiz`, href: `/pages/${dirName}-meetmoment.html`, text: '' })
  }

  if (assignment) {
    searchDocs.push(...pageSearchDocuments({
      href: `/pages/${dirName}-inleveropdracht.html`,
      title: assignment.title ?? 'Inleveropdracht',
      context: `${label} · Inleveropdracht`,
      lead: [assignment.subtitle, ...assignment.deliverables.map(String)].filter(Boolean).join(' '),
      html: assignment.html,
    }))
  }
}
const INTERACTIVE_TAG_SET = INTERACTIVE_TAGS

function escapeHtmlAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
}

function prepareInteractiveConfig(tag, body) {
  const config = YAML.parse(body.trim()) ?? {}

  if (typeof config.question === 'string') {
    config.question = marked.parseInline(config.question)
  }
  if (typeof config.prompt === 'string') {
    config.prompt = marked.parseInline(config.prompt)
  }
  if (typeof config.intro === 'string') {
    config.intro = marked.parseInline(config.intro)
  }
  if (Array.isArray(config.hints)) {
    config.hints = config.hints.map((hint) => {
      const item = typeof hint === 'string' ? { body: hint } : hint
      return {
        title: item.title ? marked.parseInline(String(item.title)) : null,
        body: marked.parse(String(item.body ?? '')),
      }
    })
  }

  return config
}

// Recognize <x-*> tags as block-level elements so marked doesn't wrap them in <p>.
marked.use({
  extensions: [{
    name: 'customElement',
    level: 'block',
    start(src) { return src.indexOf('<x-') },
    tokenizer(src) {
      const match = /^<(x-[a-z-]+)([^>]*)>([\s\S]*?)<\/\1>/.exec(src)
      if (match) {
        return { type: 'customElement', raw: match[0], tag: match[1], attrs: match[2].trim(), html: match[3] }
      }
    },
    renderer(token) {
      if (INTERACTIVE_TAG_SET.has(token.tag)) {
        const meta = getComponentMeta(token.tag)
        const config = prepareInteractiveConfig(token.tag, token.html)
        const attrs = token.attrs ? `${token.attrs} ` : ''
        return `<${token.tag} ${attrs}data-component="${meta.slug}" data-config="${escapeHtmlAttr(JSON.stringify(config))}">${renderComponentLabel(meta.label)}<div data-component-body></div></${token.tag}>\n`
      }

      return `<${token.tag}${token.attrs ? ' ' + token.attrs : ''}>${marked.parse(token.html)}</${token.tag}>\n`
    },
  }],
})

// ─── 1. parse module.md ─────────────────────────────────────────────────────

const moduleMd = readMd(path.join(CONTENT, 'module.md'))
const mod = moduleMd.data

// ─── 2. discover week directories ────────────────────────────────────────────

const weekDirs = fs
  .readdirSync(CONTENT)
  .filter(d => SECTION_RE.test(d) && fs.statSync(path.join(CONTENT, d)).isDirectory())
  .sort((a, b) => parseInt(a.match(SECTION_RE)[2]) - parseInt(b.match(SECTION_RE)[2]))

const weekCount = mod.weeks > 0 ? mod.weeks : weekDirs.length
const activeWeeks = weekDirs.slice(0, weekCount)

// ─── 2b. module-level assessment existence (needed while scanning sections below) ──

const ASSESSMENTS_DIR = path.join(CONTENT, 'assessments')
const hasTheoryAssessment = fs.existsSync(path.join(ASSESSMENTS_DIR, 'theory-assessment.md'))
const hasPracticalAssessment = fs.existsSync(path.join(ASSESSMENTS_DIR, 'practical-assessment.md'))

// ─── 3. process each week ────────────────────────────────────────────────────

const weeksData = []

for (const weekDir of activeWeeks) {
  const [, sectionPrefix, sectionNumStr] = weekDir.match(SECTION_RE)
  const weekNum = parseInt(sectionNumStr)
  const dir = path.join(CONTENT, weekDir)

  // theory.md → src/data/theory-<dirName>.json (keyed by folder name, so a
  // numbered section works under any prefix — week1, hoofdstuk1, mod2, …)
  const theoryMd = readMd(path.join(dir, 'theory.md'))
  const theoryOut = {
    week: theoryMd.data.week ?? weekNum,
    title: theoryMd.data.title,
    goal: theoryMd.data.goal,
    accent: theoryMd.data.accent,
    html: rewriteAssetPaths(marked.parse(theoryMd.content ?? ''), weekDir),
  }
  writeJson(SRC_DATA, `theory-${weekDir}.json`, theoryOut)

  // quiz.md → src/data/meetmoment-quiz-<dirName>.json (optional)
  const quizPath = path.join(dir, 'quiz.md')
  const hasQuiz = fs.existsSync(quizPath)
  let quizOut = null
  if (hasQuiz) {
    const quizMd = readMd(quizPath)
    quizOut = {
      title: quizMd.data.title,
      passScore: quizMd.data.passScore ?? 70,
      questions: quizMd.data.questions ?? [],
    }
    writeJson(SRC_DATA, `meetmoment-quiz-${weekDir}.json`, quizOut)
  }

  // exercises/ subfolder → src/data/exercises/<dirName>.json (optional)
  const exDir = path.join(dir, 'exercises')
  const hasExercises = fs.existsSync(exDir) && fs.existsSync(path.join(exDir, '_meta.md'))
  let exercises = []
  if (hasExercises) {
    const metaMd = readMd(path.join(exDir, '_meta.md'))
    const exerciseFiles = fs.readdirSync(exDir)
      .filter(f => f.endsWith('.md') && f !== '_meta.md')
      .sort((a, b) => parseInt(a) - parseInt(b))
    exercises = exerciseFiles.map(f => {
      const { data: ex, content } = readMd(path.join(exDir, f))
      if (!ex.type || ex.type === 'text') {
        const src = content?.trim() ? content : (ex.description ?? '')
        ex.descriptionHtml = rewriteAssetPaths(marked.parse(src), `${weekDir}/exercises`)
      }
      ex.descriptionInlineHtml = marked.parseInline(ex.description ?? '')
      if (ex.type === 'external') {
        if (ex.task) ex.taskHtml = marked.parseInline(ex.task)
        if (ex.hint) ex.hintHtml = marked.parse(ex.hint)
        if (ex.solution) ex.solutionHtml = marked.parse(ex.solution)
      }
      return ex
    })
    const exOut = {
      week: metaMd.data.week ?? weekNum,
      title: metaMd.data.title,
      color: metaMd.data.color,
      ...(metaMd.data.mode ? { mode: metaMd.data.mode } : {}),
      exercises,
    }
    writeJson(path.join(SRC_DATA, 'exercises'), `${weekDir}.json`, exOut)
  }

  // assignment.md → src/data/inleveropdracht-<dirName>.json (optional)
  const assignmentPath = path.join(dir, 'assignment.md')
  const hasAssignment = fs.existsSync(assignmentPath)
  let hwOut = null
  if (hasAssignment) {
    const hwMd = readMd(assignmentPath)
    hwOut = {
      week: hwMd.data.week ?? weekNum,
      title: hwMd.data.title,
      subtitle: hwMd.data.subtitle ?? '',
      html: rewriteAssetPaths(marked.parse(hwMd.content ?? ''), weekDir),
      deliverables: hwMd.data.deliverables ?? [],
      criteria: normalizeCriteria(hwMd.data.criteria),
      maxPoints: hwMd.data.maxPoints ?? 0,
      tips: hwMd.data.tips ?? [],
      ...(hwMd.data.linked_theory ? { linked_theory: hwMd.data.linked_theory } : {}),
    }
    writeJson(SRC_DATA, `inleveropdracht-${weekDir}.json`, hwOut)
  }

  warnDeadNavLinks(theoryMd.content, path.join(dir, 'theory.md'), weekDir, {
    hasQuiz,
    hasAssignment,
    hasTheoryAssessment,
    hasPracticalAssessment,
  })

  woordzoekerData.weeks[weekDir] = extractKeywordsFromMarkdown(collectSectionMarkdown(dir))

  const weekLabel = theoryMd.data.label ?? sectionLabel(sectionPrefix, weekNum)
  addSectionToSearch({
    dirName: weekDir,
    label: weekLabel,
    theory: theoryOut,
    summary: theoryMd.data.summary,
    exercises,
    quizTitle: quizOut && (quizOut.title ?? `Quiz ${weekLabel}`),
    assignment: hwOut,
  })

  weeksData.push({
    week: weekNum,
    dirName: weekDir,
    prefix: sectionPrefix,
    label: weekLabel,
    hasQuiz,
    hasExercises,
    hasAssignment,
    title: theoryMd.data.title,
    summary: marked.parseInline(theoryMd.data.summary ?? ''),
    goal: theoryMd.data.goal,
    leeruitkomsten: theoryMd.data.leeruitkomsten ?? [],
    color: theoryMd.data.accent,
    pages: [
      { key: 'theorie', href: `/pages/${weekDir}-theorie.html`, label: 'Theorie' },
      ...(hasExercises ? [{ key: 'oefeningen', href: `/pages/${weekDir}-oefeningen.html`, label: 'Oefeningen' }] : []),
      ...(hasQuiz ? [{ key: 'meetmoment', href: `/pages/${weekDir}-meetmoment.html`, label: 'Meetmoment' }] : []),
      ...(hasExercises ? [{ key: 'oefening', href: `/pages/${weekDir}-oefening.html`, label: 'Oefening' }] : []),
      ...(hasAssignment ? [{ key: 'inleveropdracht', href: `/pages/${weekDir}-inleveropdracht.html`, label: 'Inleveropdracht' }] : []),
    ],
  })
}

// ─── 3b. discover & process extra (theory-only) folders ─────────────────────

const IGNORED_DIRS = new Set(['assessments'])

const extraSectionsData = []
for (const d of fs.readdirSync(CONTENT)) {
  if (SECTION_RE.test(d)) continue
  if (IGNORED_DIRS.has(d)) continue
  const dir = path.join(CONTENT, d)
  if (!fs.statSync(dir).isDirectory()) continue
  const theoryPath = path.join(dir, 'theory.md')
  if (!fs.existsSync(theoryPath)) continue

  const theoryMd = readMd(theoryPath)
  const sortKey = theoryMd.data.sort ?? 999

  const theoryOut = {
    title: theoryMd.data.title,
    goal: theoryMd.data.goal,
    accent: theoryMd.data.accent,
    html: rewriteAssetPaths(marked.parse(theoryMd.content ?? ''), d),
  }
  writeJson(SRC_DATA, `theory-${d}.json`, theoryOut)

  // exercises/ subfolder → src/data/exercises/{dirName}.json (optional)
  let hasExercises = false
  let exercises = []
  const exDir = path.join(dir, 'exercises')
  if (fs.existsSync(exDir) && fs.existsSync(path.join(exDir, '_meta.md'))) {
    hasExercises = true
    const metaMd = readMd(path.join(exDir, '_meta.md'))
    const exerciseFiles = fs.readdirSync(exDir)
      .filter(f => f.endsWith('.md') && f !== '_meta.md')
      .sort((a, b) => parseInt(a) - parseInt(b))
    exercises = exerciseFiles.map(f => {
      const { data: ex, content } = readMd(path.join(exDir, f))
      if (!ex.type || ex.type === 'text') {
        const src = content?.trim() ? content : (ex.description ?? '')
        ex.descriptionHtml = rewriteAssetPaths(marked.parse(src), `${d}/exercises`)
      }
      ex.descriptionInlineHtml = marked.parseInline(ex.description ?? '')
      if (ex.type === 'external') {
        if (ex.task) ex.taskHtml = marked.parseInline(ex.task)
        if (ex.hint) ex.hintHtml = marked.parse(ex.hint)
        if (ex.solution) ex.solutionHtml = marked.parse(ex.solution)
      }
      return ex
    })
    const exOut = {
      title: metaMd.data.title,
      color: metaMd.data.color,
      ...(metaMd.data.mode ? { mode: metaMd.data.mode } : {}),
      exercises,
    }
    writeJson(path.join(SRC_DATA, 'exercises'), `${d}.json`, exOut)
  }

  // quiz.md → src/data/meetmoment-quiz-{dirName}.json (optional)
  const quizPath = path.join(dir, 'quiz.md')
  const hasQuiz = fs.existsSync(quizPath)
  let quizOut = null
  if (hasQuiz) {
    const quizMd = readMd(quizPath)
    quizOut = {
      title: quizMd.data.title,
      passScore: quizMd.data.passScore ?? 70,
      questions: quizMd.data.questions ?? [],
    }
    writeJson(SRC_DATA, `meetmoment-quiz-${d}.json`, quizOut)
  }

  // assignment.md → src/data/inleveropdracht-{dirName}.json (optional)
  const assignmentPath = path.join(dir, 'assignment.md')
  const hasAssignment = fs.existsSync(assignmentPath)
  let hwOut = null
  if (hasAssignment) {
    const hwMd = readMd(assignmentPath)
    hwOut = {
      title: hwMd.data.title,
      subtitle: hwMd.data.subtitle ?? '',
      html: rewriteAssetPaths(marked.parse(hwMd.content ?? ''), d),
      deliverables: hwMd.data.deliverables ?? [],
      criteria: normalizeCriteria(hwMd.data.criteria),
      maxPoints: hwMd.data.maxPoints ?? 0,
      tips: hwMd.data.tips ?? [],
      ...(hwMd.data.linked_theory ? { linked_theory: hwMd.data.linked_theory } : {}),
    }
    writeJson(SRC_DATA, `inleveropdracht-${d}.json`, hwOut)
  }

  warnDeadNavLinks(theoryMd.content, path.join(dir, 'theory.md'), d, {
    hasQuiz,
    hasAssignment,
    hasTheoryAssessment,
    hasPracticalAssessment,
  })

  const extraLabel = theoryMd.data.label ?? d.charAt(0).toUpperCase() + d.slice(1)
  addSectionToSearch({
    dirName: d,
    label: extraLabel,
    theory: theoryOut,
    summary: theoryMd.data.summary,
    exercises,
    quizTitle: quizOut && (quizOut.title ?? `Quiz ${extraLabel}`),
    assignment: hwOut,
  })

  extraSectionsData.push({
    dirName: d,
    sortKey,
    label: extraLabel,
    hasCustomLabel: theoryMd.data.label != null,
    title: theoryMd.data.title,
    summary: marked.parseInline(theoryMd.data.summary ?? ''),
    leeruitkomsten: theoryMd.data.leeruitkomsten ?? [],
    color: theoryMd.data.accent,
    hasExercises,
    hasQuiz,
    hasAssignment,
    isExtra: true,
    pages: [
      { key: 'theorie', href: `/pages/${d}-theorie.html`, label: 'Theorie' },
      ...(hasExercises ? [{ key: 'oefeningen', href: `/pages/${d}-oefeningen.html`, label: 'Oefeningen' }] : []),
      ...(hasQuiz ? [{ key: 'meetmoment', href: `/pages/${d}-meetmoment.html`, label: 'Meetmoment' }] : []),
      ...(hasExercises ? [{ key: 'oefening', href: `/pages/${d}-oefening.html`, label: 'Oefening' }] : []),
      ...(hasAssignment ? [{ key: 'inleveropdracht', href: `/pages/${d}-inleveropdracht.html`, label: 'Inleveropdracht' }] : []),
    ],
  })

  woordzoekerData.weeks[d] = extractKeywordsFromMarkdown(collectSectionMarkdown(dir))
}

// ─── 4. assessment data (parsed early so navLabel is available for manifest) ───────

function buildAssessmentData(filePath, fallbackTitle, fallbackNavLabel, fallbackDescription) {
  if (fs.existsSync(filePath)) {
    const md = readMd(filePath)
    return {
      title: md.data.title ?? fallbackTitle,
      navLabel: md.data.navLabel ?? fallbackNavLabel,
      description: marked.parseInline(md.data.description ?? fallbackDescription),
      passScore: md.data.passScore ?? 70,
      questions: md.data.questions ?? [],
    }
  }
  return { title: fallbackTitle, navLabel: fallbackNavLabel, description: marked.parseInline(fallbackDescription), passScore: 70, questions: [] }
}

function buildPracticalAssessmentData(filePath, fallbackTitle, fallbackNavLabel) {
  if (fs.existsSync(filePath)) {
    const md = readMd(filePath)
    return {
      title: md.data.title ?? fallbackTitle,
      navLabel: md.data.navLabel ?? fallbackNavLabel,
      description: marked.parseInline(md.data.description ?? ''),
      html: rewriteAssetPaths(marked.parse(md.content ?? ''), 'assessments'),
    }
  }
  return { title: fallbackTitle, navLabel: fallbackNavLabel, description: '', html: '' }
}

const theoryAssessmentData = buildAssessmentData(
  path.join(ASSESSMENTS_DIR, 'theory-assessment.md'),
  `Meetmoment theorie — ${mod.name}`,
  'Meetmoment Theorie',
  'Meerkeuzevragen over de module. Minimaal 70% om te slagen.'
)
const practicalAssessmentData = buildPracticalAssessmentData(
  path.join(ASSESSMENTS_DIR, 'practical-assessment.md'),
  `Meetmoment praktijk — ${mod.name}`,
  'Meetmoment Praktijk'
)

// ─── 5. manifest.json ────────────────────────────────────────────────────────

const allNavSections = [
  ...weeksData.map(wk => ({ ...wk, sortKey: wk.week })),
  ...extraSectionsData,
].sort((a, b) => a.sortKey - b.sortKey)

const manifest = {
  module: {
    name: mod.name,
    subtitle: mod.subtitle ?? 'E-module',
    youtube: mod.youtube ?? null,
    youtubeTitle: mod.youtubeTitle ?? null,
    weeks: weekCount,
    language: mod.language ?? 'nl',
    description: marked.parseInline(mod.description ?? ''),
    logoAlt: mod.logoAlt ?? mod.name,
    exerciseMode: mod.exerciseMode ?? 'external',
  },
  weeks: weeksData,
  curriculum: allNavSections.map(sec => ({
    dirName: sec.dirName,
    isExtra: !!sec.isExtra,
    label: sec.label,
    title: sec.title,
    summary: sec.summary,
    pages: sec.pages,
  })),
  nav: {
    home: { href: '/index.html', label: 'Home' },
    weeks: allNavSections.map(sec => ({
      label: sec.label,
      title: sec.title,
      children: sec.isExtra
        ? [
          { href: `/pages/${sec.dirName}-theorie.html`, label: 'Theorie' },
          ...(sec.hasExercises ? [{ href: `/pages/${sec.dirName}-oefeningen.html`, label: 'Oefeningen' }] : []),
          ...(sec.hasQuiz ? [{ href: `/pages/${sec.dirName}-meetmoment.html`, label: 'Quiz' }] : []),
          ...(sec.hasAssignment ? [{ href: `/pages/${sec.dirName}-inleveropdracht.html`, label: 'Inleveropdracht' }] : []),
        ]
        : [
          { href: `/pages/${sec.dirName}-theorie.html`, label: 'Theorie' },
          ...(sec.hasExercises ? [{ href: `/pages/${sec.dirName}-oefeningen.html`, label: 'Oefeningen' }] : []),
          ...(sec.hasQuiz ? [{ href: `/pages/${sec.dirName}-meetmoment.html`, label: 'Quiz' }] : []),
          ...(sec.hasAssignment ? [{ href: `/pages/${sec.dirName}-inleveropdracht.html`, label: 'Inleveropdracht' }] : []),
        ],
    })),
    assessmentSection: {
      label: mod.assessmentSectionLabel ?? 'Afronding',
      children: [
        { href: '/pages/checklist.html', label: 'Checklist' },
        ...(hasTheoryAssessment ? [{ href: '/pages/meetmoment-theorie.html', label: theoryAssessmentData.navLabel }] : []),
        ...(hasPracticalAssessment ? [{ href: '/pages/meetmoment-praktijk.html', label: practicalAssessmentData.navLabel }] : []),
      ],
    },
  },
  pages: {
    static: [
      'index.html',
      'pages/checklist.html',
      ...(hasTheoryAssessment ? ['pages/meetmoment-theorie.html'] : []),
      ...(hasPracticalAssessment ? ['pages/meetmoment-praktijk.html'] : []),
    ],
    week: weeksData.flatMap(wk => [
      `pages/${wk.dirName}-theorie.html`,
      ...(wk.hasExercises ? [`pages/${wk.dirName}-oefeningen.html`] : []),
      ...(wk.hasQuiz ? [`pages/${wk.dirName}-meetmoment.html`] : []),
      ...(wk.hasExercises ? [`pages/${wk.dirName}-oefening.html`] : []),
      ...(wk.hasAssignment ? [`pages/${wk.dirName}-inleveropdracht.html`] : []),
    ]),
    extra: extraSectionsData.flatMap(s => [
      `pages/${s.dirName}-theorie.html`,
      ...(s.hasExercises ? [`pages/${s.dirName}-oefeningen.html`, `pages/${s.dirName}-oefening.html`] : []),
      ...(s.hasQuiz ? [`pages/${s.dirName}-meetmoment.html`] : []),
      ...(s.hasAssignment ? [`pages/${s.dirName}-inleveropdracht.html`] : []),
    ]),
  },
  content: {
    status: 'generated',
    aiInstructions: mod.aiInstructions ?? '',
  },
}

writeJson(SRC_DATA, 'manifest.json', manifest)

// ─── 5. checklist.json ───────────────────────────────────────────────────────

// Extra sections with their own label keep their place in the navigation order;
// other extra sections go last.
const hasLabelledTitle = sec => !sec.isExtra || sec.hasCustomLabel

const checklistGroups = [
  ...allNavSections.filter(hasLabelledTitle),
  ...extraSectionsData.filter(sec => !hasLabelledTitle(sec)),
].map(sec => ({
  id: sec.dirName,
  title: hasLabelledTitle(sec) ? `${sec.label} — ${sec.title}` : sec.title,
  color: sec.color,
  items: (sec.leeruitkomsten ?? []).map((text, i) => ({
    id: `${sec.dirName}-item-${i}`,
    text,
    textHtml: marked.parseInline(text),
  })),
}))

if (mod.algemeen?.length) {
  checklistGroups.push({
    id: 'algemeen',
    title: 'Algemeen',
    color: 'slate',
    items: mod.algemeen.map((text, i) => ({ id: `algemeen-item-${i}`, text, textHtml: marked.parseInline(text) })),
  })
}

writeJson(SRC_DATA, 'checklist.json', { groups: checklistGroups })

woordzoekerData.module = mergeKeywordLists(
  Object.values(woordzoekerData.weeks).flat(),
  extractKeywordsFromMarkdown((mod.algemeen ?? []).join('\n')),
  mod.woordzoeker ?? []
)

writeJson(SRC_DATA, 'woordzoeker.json', woordzoekerData)

// ─── 5b. write assessment data JSON files ──────────────────────────────────────────

writeJson(SRC_DATA, 'meetmoment-theorie.json', theoryAssessmentData)
writeJson(SRC_DATA, 'meetmoment-praktijk.json', practicalAssessmentData)

// ─── 5c. search index ──────────────────────────────────────────────────────────

// Reading order: sections as in the navigation (pages within a section in the
// order addSectionToSearch added them), then the assessments. Each document's
// id is its position, which is what the browser sorts results by.
const searchDocs = allNavSections.flatMap(sec => searchDocsBySection.get(sec.dirName) ?? [])

const assessmentContext = mod.assessmentSectionLabel ?? 'Afronding'
if (hasTheoryAssessment) {
  searchDocs.push({
    title: theoryAssessmentData.navLabel,
    context: assessmentContext,
    href: '/pages/meetmoment-theorie.html',
    text: htmlToText(theoryAssessmentData.description),
  })
}
if (hasPracticalAssessment) {
  searchDocs.push(...pageSearchDocuments({
    href: '/pages/meetmoment-praktijk.html',
    title: practicalAssessmentData.navLabel,
    context: assessmentContext,
    lead: practicalAssessmentData.description,
    html: practicalAssessmentData.html,
  }))
}

// Compact, unlike the other data files: it is loaded over the network and never read by hand.
fs.writeFileSync(path.join(SRC_DATA, 'search-index.json'), JSON.stringify(createSearchIndex(searchDocs)))

// ─── 6. generate per-week page stubs ─────────────────────────────────────────

const PAGE_TYPES = [
  {
    tplFile: 'theorie.html',
    suffix: 'theorie',
    pageTitle: wk => `Theorie ${wk.label} — ${wk.title}`,
  },
  {
    tplFile: 'meetmoment.html',
    suffix: 'meetmoment',
    pageTitle: wk => `Meetmoment ${wk.label} — ${wk.title}`,
  },
  {
    tplFile: 'oefeningen.html',
    suffix: 'oefeningen',
    pageTitle: wk => `Oefeningen ${wk.label} — ${wk.title}`,
  },
  {
    tplFile: 'oefening.html',
    suffix: 'oefening',
    pageTitle: wk => `Oefening — ${wk.label}`,
  },
  {
    tplFile: 'inleveropdracht.html',
    suffix: 'inleveropdracht',
    pageTitle: wk => `Inleveropdracht ${wk.label} — ${wk.title}`,
  },
]

fs.mkdirSync(PAGES, { recursive: true })

for (const { tplFile, suffix, pageTitle } of PAGE_TYPES) {
  const tpl = fs.readFileSync(path.join(TEMPLATES, tplFile), 'utf8')
  for (const wk of weeksData) {
    if (suffix === 'meetmoment' && !wk.hasQuiz) continue
    if ((suffix === 'oefeningen' || suffix === 'oefening') && !wk.hasExercises) continue
    if (suffix === 'inleveropdracht' && !wk.hasAssignment) continue
    const out = applyTemplate(tpl, {
      dirName: wk.dirName,
      sectionLabel: wk.label,
      sectionDataKey: wk.dirName,
      sectionHeaderLabel: wk.label,
      hasMeetmoment: wk.hasQuiz ? 'true' : '',
      week: String(wk.week),
      weekPadded: String(wk.week).padStart(2, '0'),
      weekTitle: wk.title,
      pageTitle: pageTitle(wk),
    })
    fs.writeFileSync(path.join(PAGES, `${wk.dirName}-${suffix}.html`), out)
  }
}

// generate pages for extra sections
const theorieTplStr = fs.readFileSync(path.join(TEMPLATES, 'theorie.html'), 'utf8')
const oefenTplStr = fs.readFileSync(path.join(TEMPLATES, 'oefeningen.html'), 'utf8')
const oefeningTplStr = fs.readFileSync(path.join(TEMPLATES, 'oefening.html'), 'utf8')
const meetmomentTplStr = fs.readFileSync(path.join(TEMPLATES, 'meetmoment.html'), 'utf8')
const inleverTplStr = fs.readFileSync(path.join(TEMPLATES, 'inleveropdracht.html'), 'utf8')
for (const sec of extraSectionsData) {
  const label = sec.label
  fs.writeFileSync(path.join(PAGES, `${sec.dirName}-theorie.html`), applyTemplate(theorieTplStr, {
    dirName: sec.dirName,
    sectionLabel: label,
    pageTitle: `${label} — ${sec.title}`,
  }))
  if (sec.hasExercises) {
    fs.writeFileSync(path.join(PAGES, `${sec.dirName}-oefeningen.html`), applyTemplate(oefenTplStr, {
      dirName: sec.dirName,
      sectionLabel: label,
      hasMeetmoment: sec.hasQuiz ? 'true' : '',
      week: sec.dirName,
      weekTitle: sec.title,
      pageTitle: `Oefeningen ${label} — ${sec.title}`,
    }))
    fs.writeFileSync(path.join(PAGES, `${sec.dirName}-oefening.html`), applyTemplate(oefeningTplStr, {
      dirName: sec.dirName,
      sectionLabel: label,
      week: sec.dirName,
      pageTitle: `Oefening — ${label}`,
    }))
  }
  if (sec.hasQuiz) {
    fs.writeFileSync(path.join(PAGES, `${sec.dirName}-meetmoment.html`), applyTemplate(meetmomentTplStr, {
      dirName: sec.dirName,
      sectionLabel: label,
      sectionDataKey: sec.dirName,
      sectionHeaderLabel: label,
      weekTitle: sec.title,
      pageTitle: `Quiz ${label} — ${sec.title}`,
    }))
  }
  if (sec.hasAssignment) {
    fs.writeFileSync(path.join(PAGES, `${sec.dirName}-inleveropdracht.html`), applyTemplate(inleverTplStr, {
      dirName: sec.dirName,
      sectionLabel: label,
      sectionDataKey: sec.dirName,
      sectionHeaderLabel: label,
      pageTitle: `Inleveropdracht ${label} — ${sec.title}`,
    }))
  }
}

// ─── 7. copy static pages (checklist, assessments) with title substitution ─────────

const STATIC_PAGES = [
  { src: 'checklist.html', pageTitle: `Checklist — ${mod.name}` },
  ...(hasTheoryAssessment ? [{
    src: 'meetmoment-theorie.html',
    pageTitle: `${theoryAssessmentData.navLabel} — ${mod.name}`,
    assessmentTitle: theoryAssessmentData.navLabel,
    assessmentDescription: theoryAssessmentData.description,
  }] : []),
  ...(hasPracticalAssessment ? [{
    src: 'meetmoment-praktijk.html',
    pageTitle: `${practicalAssessmentData.navLabel} — ${mod.name}`,
    assessmentTitle: practicalAssessmentData.navLabel,
    assessmentDescription: practicalAssessmentData.description,
  }] : []),
]

for (const { src, pageTitle, assessmentTitle, assessmentDescription } of STATIC_PAGES) {
  const tpl = fs.readFileSync(path.join(TEMPLATES, src), 'utf8')
  const out = applyTemplate(tpl, { pageTitle, assessmentTitle, assessmentDescription })
  fs.writeFileSync(path.join(PAGES, src), out)
}

// ─── 8. copy content/*.html files verbatim to pages/ ─────────────────────────

const htmlFiles = fs.readdirSync(CONTENT).filter(f => f.endsWith('.html'))
for (const f of htmlFiles) {
  fs.copyFileSync(path.join(CONTENT, f), path.join(PAGES, f))
}

// ─── 8b. generate index.html from template ───────────────────────────────────

const indexTpl = fs.readFileSync(path.join(PKG_DIR, 'templates/index.html'), 'utf8')
fs.writeFileSync(path.join(PROJECT_DIR, 'index.html'), applyTemplate(indexTpl, {
  pageTitle: mod.name,
  hasTheoryAssessment: hasTheoryAssessment ? 'true' : '',
  hasPracticalAssessment: hasPracticalAssessment ? 'true' : '',
}))

copyStaticAssets()

console.log(`Build complete: ${weekCount} weeks + ${extraSectionsData.length} extra section(s) → src/data/ and pages/`)
