import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { execFileSync } from 'child_process'
import { cpSync, existsSync, mkdtempSync, rmSync, readFileSync, unlinkSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import { fileURLToPath } from 'url'
import os from 'os'

const PKG_DIR = join(fileURLToPath(import.meta.url), '..', '..')
const TESTBED_CONTENT = join(PKG_DIR, 'testbed', 'content')

let tmpDir

beforeAll(() => {
  tmpDir = mkdtempSync(join(os.tmpdir(), 'e-module-build-test-'))
  cpSync(TESTBED_CONTENT, join(tmpDir, 'content'), { recursive: true })
  try {
    execFileSync(process.execPath, [join(PKG_DIR, 'build.mjs')], {
      env: { ...process.env, E_MODULE_PROJECT_DIR: tmpDir },
      stdio: 'pipe',
    })
  } catch (err) {
    console.error('Build pipeline failed:\n', err.stderr?.toString() ?? err.message)
    throw err
  }
})

afterAll(() => {
  if (tmpDir) rmSync(tmpDir, { recursive: true, force: true })
})

function readJson(rel) {
  return JSON.parse(readFileSync(join(tmpDir, rel), 'utf8'))
}

describe('build pipeline — manifest', () => {
  it('generates manifest.json with correct module name and week count', () => {
    const manifest = readJson('src/data/manifest.json')
    expect(manifest.module.name).toBe('CSS Grid Basis')
    expect(manifest.weeks).toHaveLength(4)
    expect(manifest.nav).toBeDefined()
  })
})

describe('build pipeline — theory', () => {
  it('generates theory-week1.json with required fields', () => {
    const theory = readJson('src/data/theory-week1.json')
    expect(theory).toMatchObject({
      week: 1,
      title: expect.any(String),
      goal: expect.any(String),
      html: expect.any(String),
    })
  })

  it('theory HTML contains rendered markdown', () => {
    const theory = readJson('src/data/theory-week1.json')
    expect(theory.html).toContain('<h2>')
  })

  it('theory HTML contains interactive x-components with data-config', () => {
    const theory = readJson('src/data/theory-week1.json')
    expect(theory.html).toContain('<x-keuzevraag')
    expect(theory.html).toContain('data-config=')
    expect(theory.html).toContain('<x-koppelvraag')
    expect(theory.html).toContain('<x-vind-de-fout')
    expect(theory.html).toContain('<x-invul')
    expect(theory.html).toContain('class="x-component-label">Meerkeuzevraag')
    expect(theory.html).toContain('class="x-component-label">Invuloefening')
    expect(theory.html).toContain('data-component-body')
  })

  it('renders <x-hints> with markdown-parsed hint bodies in the config', () => {
    const theory = readJson('src/data/theory-extra.json')
    expect(theory.html).toContain('<x-hints')
    expect(theory.html).toContain('data-component="hints"')
    expect(theory.html).toContain('class="x-component-label">Hints')
    // hint bodies are run through marked and escaped into data-config
    expect(theory.html).toContain('&lt;a href=')
  })

  it('renders ```mermaid fences as an escaped <pre class="mermaid"> placeholder, not as highlighted code', () => {
    const theory = readJson('src/data/theory-extra.json')
    expect(theory.html).toContain('<div class="mermaid-diagram"><pre class="mermaid">erDiagram')
    expect(theory.html).toContain('<pre class="mermaid">flowchart LR')
    // source is HTML-escaped so the browser keeps it as text for Mermaid to read
    expect(theory.html).toContain('"mag &lt;b&gt;niet&lt;/b&gt; leeg"')
    expect(theory.html).toContain('A[Verzoek] --&gt; B{Ingelogd?}')
    expect(theory.html).not.toContain('language-mermaid')
  })
})

describe('build pipeline — quiz', () => {
  it('generates meetmoment-quiz-week1.json with questions and passScore', () => {
    const quiz = readJson('src/data/meetmoment-quiz-week1.json')
    expect(quiz.questions).toHaveLength(4)
    expect(quiz.passScore).toBe(70)
  })
})

describe('build pipeline — exercises', () => {
  it('generates exercises/week1.json with all three exercise types', () => {
    const ex = readJson('src/data/exercises/week1.json')
    const types = ex.exercises.map(e => e.type)
    expect(types).toContain('css-playground')
    expect(types).toContain('areas')
    expect(types).toContain('responsive')
  })

  it('generates exercises/week2.json with external and text types', () => {
    const ex = readJson('src/data/exercises/week2.json')
    const types = ex.exercises.map(e => e.type)
    expect(types).toContain('external')
    expect(types).toContain('text')
  })

  it('round-trips starterJs and checks for js-playground exercises untouched', () => {
    const ex = readJson('src/data/exercises/week2.json')
    const jsEx = ex.exercises.find(e => e.type === 'js-playground')
    expect(jsEx.starterJs).toContain('fetch')
    expect(jsEx.checks).toEqual([
      {
        type: 'sourceIncludesAll',
        values: ['fetch', 'jsonplaceholder.typicode.com'],
        msg: 'gebruikt fetch() om de JSONPlaceholder API aan te roepen',
      },
      {
        type: 'consoleIncludes',
        value: 'delectus aut autem',
        msg: 'logt de titel van het to-do item naar de console',
      },
    ])
    expect(jsEx.descriptionHtml).toBeUndefined()
  })

  it('adds descriptionHtml only to text-type exercises', () => {
    const ex = readJson('src/data/exercises/week2.json')
    const textEx = ex.exercises.find(e => e.type === 'text')
    const extEx = ex.exercises.find(e => e.type === 'external')
    expect(textEx.descriptionHtml).toBeDefined()
    expect(extEx.descriptionHtml).toBeUndefined()
  })

  it('parses markdown body content into descriptionHtml for text exercises', () => {
    const ex = readJson('src/data/exercises/week2.json')
    const bodyEx = ex.exercises.find(e => e.id === 3)
    expect(bodyEx.descriptionHtml).toContain('<strong>')
    expect(bodyEx.descriptionHtml).toContain('<h2>')
  })

  it('parses interactive x-components in text exercise bodies', () => {
    const ex = readJson('src/data/exercises/week2.json')
    const textEx = ex.exercises.find(e => e.id === 2)
    expect(textEx.descriptionHtml).toContain('<x-keuzevraag')
    expect(textEx.descriptionHtml).toContain('data-config=')
  })

  it('renders <x-hints> in the week1 showcase exercise body', () => {
    const ex = readJson('src/data/exercises/week1.json')
    const showcase = ex.exercises.find(e => e.id === 4)
    expect(showcase.descriptionHtml).toContain('<x-hints')
    expect(showcase.descriptionHtml).toContain('data-component="hints"')
    expect(showcase.descriptionHtml).toContain('class="x-component-label">Hints')
  })
})

describe('build pipeline — assignment', () => {
  it('generates inleveropdracht-week1.json with required fields', () => {
    const hw = readJson('src/data/inleveropdracht-week1.json')
    expect(hw).toMatchObject({
      week: 1,
      title: expect.any(String),
      html: expect.any(String),
    })
    expect(hw.criteria.length).toBeGreaterThan(0)
    expect(hw.maxPoints).toBeGreaterThan(0)
  })

  it('assignment HTML contains rendered markdown', () => {
    const hw = readJson('src/data/inleveropdracht-week1.json')
    expect(hw.html).toContain('<h2>')
    expect(hw.html).toContain('<strong>')
  })

  it('does not contain legacy case or assignment fields', () => {
    const hw = readJson('src/data/inleveropdracht-week1.json')
    expect(hw.case).toBeUndefined()
    expect(hw.assignment).toBeUndefined()
  })

  it('generates inleveropdracht-week2.json with html field', () => {
    const hw = readJson('src/data/inleveropdracht-week2.json')
    expect(hw.html).toContain('<h2>')
    expect(hw.html).toContain('<code>')
  })
})

describe('build pipeline — search index', () => {
  function storedDocs() {
    return Object.values(readJson('src/data/search-index.json').storedFields)
  }

  it('indexes every theory heading with a link to its anchor', () => {
    const hrefs = storedDocs().map(d => d.href)
    expect(hrefs).toContain('/pages/week1-theorie.html')
    expect(hrefs).toContain('/pages/week1-theorie.html#wat-is-css-grid')
    expect(hrefs).toContain('/pages/week1-theorie.html#container-en-items')
    expect(hrefs).toContain('/pages/extra-theorie.html')
  })

  it('indexes exercises, assignments and the practical assessment', () => {
    const docs = storedDocs()
    expect(docs).toContainEqual(expect.objectContaining({ href: '/pages/week1-oefening.html?id=1', title: 'Je eerste grid' }))
    expect(docs.some(d => d.href.startsWith('/pages/week1-inleveropdracht.html'))).toBe(true)
    expect(docs.some(d => d.href === '/pages/meetmoment-praktijk.html#inleveren')).toBe(true)
  })

  it('numbers documents in reading order: navigation order, theory before exercises, assessments last', () => {
    const { storedFields } = readJson('src/data/search-index.json')
    const manifest = readJson('src/data/manifest.json')
    const idOf = href => Number(Object.keys(storedFields).find(id => storedFields[id].href === href))

    const theoryIds = manifest.curriculum.map(sec => idOf(`/pages/${sec.dirName}-theorie.html`))
    expect(theoryIds).toEqual([...theoryIds].sort((a, b) => a - b))

    expect(idOf('/pages/week1-theorie.html')).toBeLessThan(idOf('/pages/week1-theorie.html#wat-is-css-grid'))
    expect(idOf('/pages/week1-theorie.html#wat-is-css-grid')).toBeLessThan(idOf('/pages/week1-theorie.html#container-en-items'))
    expect(idOf('/pages/week1-theorie.html#container-en-items')).toBeLessThan(idOf('/pages/week1-oefening.html?id=1'))
    expect(idOf('/pages/week1-oefening.html?id=1')).toBeLessThan(idOf('/pages/week1-oefening.html?id=2'))
    expect(idOf('/pages/meetmoment-praktijk.html')).toBeGreaterThan(Math.max(...theoryIds))
  })

  it('indexes quizzes by title only, never their questions or answers', () => {
    const quiz = storedDocs().find(d => d.href === '/pages/week1-meetmoment.html')
    expect(quiz).toMatchObject({ title: 'Meetmoment Week 1 — CSS Grid Basis', text: '' })
    expect(JSON.stringify(storedDocs())).not.toContain('Grid is bedoeld voor layouts in twee richtingen tegelijk')
  })

  it('stores plain text, without rendered markup or component config', () => {
    // Literal HTML inside code examples is legitimate text; rendering artefacts are not.
    const text = storedDocs().map(d => d.text).join('\n')
    expect(text).not.toMatch(/class="hljs|data-config|<\/p>|&amp;|&lt;/)
  })
})

describe('build pipeline — checklist', () => {
  it('generates checklist.json with groups from leeruitkomsten', () => {
    const checklist = readJson('src/data/checklist.json')
    expect(checklist.groups.length).toBeGreaterThanOrEqual(2)
    expect(checklist.groups[0].items.length).toBeGreaterThan(0)
  })

  it('includes the algemeen group from module.md', () => {
    const checklist = readJson('src/data/checklist.json')
    const algemeen = checklist.groups.find(g => g.id === 'algemeen')
    expect(algemeen).toBeDefined()
    expect(algemeen.items.length).toBeGreaterThan(0)
  })
})

describe('build pipeline — woordzoeker', () => {
  it('generates woordzoeker.json with module and week keywords', () => {
    const data = readJson('src/data/woordzoeker.json')
    expect(data.module.length).toBeGreaterThan(0)
    expect(data.weeks.week1.length).toBeGreaterThan(0)
  })
})

describe('build pipeline — assessments', () => {
  it('generates meetmoment-theorie.json with questions', () => {
    const assessment = readJson('src/data/meetmoment-theorie.json')
    expect(assessment.questions.length).toBeGreaterThan(0)
  })

  it('generates meetmoment-praktijk.json with html content', () => {
    const assessment = readJson('src/data/meetmoment-praktijk.json')
    expect(typeof assessment.html).toBe('string')
    expect(assessment.html.length).toBeGreaterThan(0)
  })

  it('parses interactive x-components in practical assessment HTML', () => {
    const assessment = readJson('src/data/meetmoment-praktijk.json')
    expect(assessment.html).toContain('<x-keuzevraag')
    expect(assessment.html).toContain('data-config=')
    expect(assessment.html).toContain('class="x-component-label">Meerkeuzevraag')
  })
})

describe('build pipeline — static assets', () => {
  it('copies non-markdown files from content/weekN/ to public/weekN/', () => {
    expect(existsSync(join(tmpDir, 'public/week1/grid-diagram.svg'))).toBe(true)
    expect(existsSync(join(tmpDir, 'public/week1/wireframe.svg'))).toBe(true)
  })

  it('copies exercise assets preserving subfolder structure', () => {
    expect(existsSync(join(tmpDir, 'public/week2/exercises/ex-image.svg'))).toBe(true)
  })

  it('copies package public files (logo, favicon) to public/', () => {
    expect(existsSync(join(tmpDir, 'public/logo.png'))).toBe(true)
    expect(existsSync(join(tmpDir, 'public/favicon.png'))).toBe(true)
  })

  it('rewrites relative image src in theory HTML to ../weekN/ prefix', () => {
    const theory = readJson('src/data/theory-week1.json')
    expect(theory.html).toContain('<img src="../week1/grid-diagram.svg"')
  })

  it('does not rewrite external image URLs in theory HTML', () => {
    const theory = readJson('src/data/theory-week1.json')
    expect(theory.html).toContain('src="https://placehold.co/600x400"')
  })

  it('rewrites relative image src in assignment HTML to ../weekN/ prefix', () => {
    const hw = readJson('src/data/inleveropdracht-week1.json')
    expect(hw.html).toContain('<img src="../week1/wireframe.svg"')
  })

  it('rewrites relative image src in exercise descriptionHtml to ../weekN/exercises/ prefix', () => {
    const ex = readJson('src/data/exercises/week2.json')
    const textEx = ex.exercises.find(e => e.type === 'text')
    expect(textEx.descriptionHtml).toContain('<img src="../week2/exercises/ex-image.svg"')
  })
})

describe('build pipeline — HTML pages', () => {
  it('generates per-week page stubs for both weeks', () => {
    expect(existsSync(join(tmpDir, 'pages/week1-theorie.html'))).toBe(true)
    expect(existsSync(join(tmpDir, 'pages/week1-oefeningen.html'))).toBe(true)
    expect(existsSync(join(tmpDir, 'pages/week1-meetmoment.html'))).toBe(true)
    expect(existsSync(join(tmpDir, 'pages/week1-inleveropdracht.html'))).toBe(true)
    expect(existsSync(join(tmpDir, 'pages/week2-theorie.html'))).toBe(true)
  })

  it('generates static pages (checklist, assessment pages)', () => {
    expect(existsSync(join(tmpDir, 'pages/checklist.html'))).toBe(true)
    expect(existsSync(join(tmpDir, 'pages/meetmoment-theorie.html'))).toBe(true)
    expect(existsSync(join(tmpDir, 'pages/meetmoment-praktijk.html'))).toBe(true)
  })

  it('meetmoment-praktijk page hydrates interactive x-components', () => {
    const html = readFileSync(join(tmpDir, 'pages/meetmoment-praktijk.html'), 'utf8')
    expect(html).toContain('initProseContent')
  })

  it('generates index.html in the project root', () => {
    expect(existsSync(join(tmpDir, 'index.html'))).toBe(true)
  })
})

describe('build pipeline — optional quiz.md', () => {
  let noQuizDir

  beforeAll(() => {
    noQuizDir = mkdtempSync(join(os.tmpdir(), 'e-module-build-no-quiz-test-'))
    cpSync(TESTBED_CONTENT, join(noQuizDir, 'content'), { recursive: true })
    // Remove quiz.md for week2 to simulate a week without a quiz
    unlinkSync(join(noQuizDir, 'content', 'week2', 'quiz.md'))
    try {
      execFileSync(process.execPath, [join(PKG_DIR, 'build.mjs')], {
        env: { ...process.env, E_MODULE_PROJECT_DIR: noQuizDir },
        stdio: 'pipe',
      })
    } catch (err) {
      console.error('Build pipeline failed:\n', err.stderr?.toString() ?? err.message)
      throw err
    }
  })

  afterAll(() => {
    if (noQuizDir) rmSync(noQuizDir, { recursive: true, force: true })
  })

  function readNoQuizJson(rel) {
    return JSON.parse(readFileSync(join(noQuizDir, rel), 'utf8'))
  }

  it('does not generate meetmoment-quiz-week2.json when quiz.md is absent', () => {
    expect(existsSync(join(noQuizDir, 'src/data/meetmoment-quiz-week2.json'))).toBe(false)
  })

  it('still generates meetmoment-quiz-week1.json when quiz.md exists', () => {
    expect(existsSync(join(noQuizDir, 'src/data/meetmoment-quiz-week1.json'))).toBe(true)
  })

  it('does not generate week2-meetmoment.html when quiz.md is absent', () => {
    expect(existsSync(join(noQuizDir, 'pages/week2-meetmoment.html'))).toBe(false)
  })

  it('still generates week1-meetmoment.html when quiz.md exists', () => {
    expect(existsSync(join(noQuizDir, 'pages/week1-meetmoment.html'))).toBe(true)
  })

  it('excludes Quiz link from week2 nav when quiz.md is absent', () => {
    const manifest = readNoQuizJson('src/data/manifest.json')
    const week2Nav = manifest.nav.weeks.find(w => w.children.some(c => c.href.includes('week2')))
    expect(week2Nav.children.some(c => c.label === 'Quiz')).toBe(false)
  })

  it('includes Quiz link in week1 nav when quiz.md exists', () => {
    const manifest = readNoQuizJson('src/data/manifest.json')
    const week1Nav = manifest.nav.weeks.find(w => w.children.some(c => c.href.includes('week1')))
    expect(week1Nav.children.some(c => c.label === 'Quiz')).toBe(true)
  })

  it('excludes meetmoment page from manifest pages.week for week2', () => {
    const manifest = readNoQuizJson('src/data/manifest.json')
    expect(manifest.pages.week).not.toContain('pages/week2-meetmoment.html')
  })

  it('includes meetmoment page in manifest pages.week for week1', () => {
    const manifest = readNoQuizJson('src/data/manifest.json')
    expect(manifest.pages.week).toContain('pages/week1-meetmoment.html')
  })
})

describe('build pipeline — custom section label', () => {
  let labelDir

  beforeAll(() => {
    labelDir = mkdtempSync(join(os.tmpdir(), 'e-module-build-label-test-'))
    cpSync(TESTBED_CONTENT, join(labelDir, 'content'), { recursive: true })
    const addFrontmatter = (dir, lines) => {
      const file = join(labelDir, 'content', dir, 'theory.md')
      const source = readFileSync(file, 'utf8').replace(/^sort:.*\r?\n/m, '')
      writeFileSync(file, source.replace(/^---\r?\n/, `---\n${lines}\n`))
    }
    addFrontmatter('week1', 'label: Week 1A')
    addFrontmatter('extra', 'label: Week 1B\nsort: 1.5')
    execFileSync(process.execPath, [join(PKG_DIR, 'build.mjs')], {
      env: { ...process.env, E_MODULE_PROJECT_DIR: labelDir },
      stdio: 'pipe',
    })
  })

  afterAll(() => {
    if (labelDir) rmSync(labelDir, { recursive: true, force: true })
  })

  function readLabelJson(rel) {
    return JSON.parse(readFileSync(join(labelDir, rel), 'utf8'))
  }

  it('uses the label in the navigation and on the home page', () => {
    const manifest = readLabelJson('src/data/manifest.json')
    const expected = ['Week 1A', 'Week 1B', 'Week 2', 'Week 3', 'Week 4']
    expect(manifest.nav.weeks.map(w => w.label)).toEqual(expected)
    expect(manifest.curriculum.map(s => s.label)).toEqual(expected)
  })

  it('keeps labelled extra sections in navigation order in the checklist', () => {
    const { groups } = readLabelJson('src/data/checklist.json')
    expect(groups.slice(0, 3).map(g => g.id)).toEqual(['week1', 'extra', 'week2'])
    expect(groups[1].title).toMatch(/^Week 1B — /)
  })

  it('uses the label on the generated pages', () => {
    const page = readFileSync(join(labelDir, 'pages', 'extra-theorie.html'), 'utf8')
    expect(page).toContain("label: 'Week 1B'")
  })
})

describe('build pipeline — week3 (no quiz.md)', () => {
  it('generates theory-week3.json with required fields', () => {
    const theory = readJson('src/data/theory-week3.json')
    expect(theory).toMatchObject({
      week: 3,
      title: expect.any(String),
      goal: expect.any(String),
      html: expect.any(String),
    })
  })

  it('generates inleveropdracht-week3.json with required fields', () => {
    const hw = readJson('src/data/inleveropdracht-week3.json')
    expect(hw).toMatchObject({
      week: 3,
      title: expect.any(String),
      html: expect.any(String),
    })
    expect(hw.criteria.length).toBeGreaterThan(0)
  })

  it('does not generate meetmoment-quiz-week3.json because quiz.md is absent', () => {
    expect(existsSync(join(tmpDir, 'src/data/meetmoment-quiz-week3.json'))).toBe(false)
  })

  it('does not generate week3-meetmoment.html because quiz.md is absent', () => {
    expect(existsSync(join(tmpDir, 'pages/week3-meetmoment.html'))).toBe(false)
  })

  it('excludes Quiz link from week3 nav in the manifest', () => {
    const manifest = readJson('src/data/manifest.json')
    const week3Nav = manifest.nav.weeks.find(w => w.children.some(c => c.href.includes('week3')))
    expect(week3Nav).toBeDefined()
    expect(week3Nav.children.some(c => c.label === 'Quiz')).toBe(false)
  })
})

describe('build pipeline — week4 (no assignment.md)', () => {
  it('generates theory-week4.json and the theory page', () => {
    const theory = readJson('src/data/theory-week4.json')
    expect(theory).toMatchObject({
      week: 4,
      title: expect.any(String),
      goal: expect.any(String),
      html: expect.any(String),
    })
    expect(existsSync(join(tmpDir, 'pages/week4-theorie.html'))).toBe(true)
  })

  it('does not generate inleveropdracht-week4.json because assignment.md is absent', () => {
    expect(existsSync(join(tmpDir, 'src/data/inleveropdracht-week4.json'))).toBe(false)
  })

  it('does not generate week4-inleveropdracht.html because assignment.md is absent', () => {
    expect(existsSync(join(tmpDir, 'pages/week4-inleveropdracht.html'))).toBe(false)
  })

  it('excludes the Inleveropdracht link/page from week4 in the manifest', () => {
    const manifest = readJson('src/data/manifest.json')
    const week4Nav = manifest.nav.weeks.find(w => w.children.some(c => c.href.includes('week4')))
    expect(week4Nav).toBeDefined()
    expect(week4Nav.children.some(c => c.label === 'Inleveropdracht')).toBe(false)

    const week4Curr = manifest.curriculum.find(c => c.dirName === 'week4')
    expect(week4Curr.pages.some(p => p.key === 'inleveropdracht')).toBe(false)
    expect(manifest.pages.week).not.toContain('pages/week4-inleveropdracht.html')
  })

  it('still generates the Inleveropdracht entries for weeks that have assignment.md', () => {
    const manifest = readJson('src/data/manifest.json')
    for (const week of ['week1', 'week2', 'week3']) {
      expect(existsSync(join(tmpDir, `src/data/inleveropdracht-${week}.json`))).toBe(true)
      expect(existsSync(join(tmpDir, `pages/${week}-inleveropdracht.html`))).toBe(true)
      expect(manifest.pages.week).toContain(`pages/${week}-inleveropdracht.html`)
    }
  })
})

describe('build pipeline — numbered section with non-week prefix', () => {
  let dir

  beforeAll(() => {
    dir = mkdtempSync(join(os.tmpdir(), 'e-module-build-prefix-test-'))
    cpSync(TESTBED_CONTENT, join(dir, 'content'), { recursive: true })

    // A numbered section whose folder is NOT named weekN — data files and pages
    // must be keyed by the folder name, not `week9`.
    // testbed module.md caps `weeks: 4`; lift the cap so the new section is processed
    const modPath = join(dir, 'content', 'module.md')
    writeFileSync(modPath, readFileSync(modPath, 'utf8').replace(/^weeks: \d+$/m, 'weeks: 0'))

    const sec = join(dir, 'content', 'hoofdstuk9')
    mkdirSync(join(sec, 'exercises'), { recursive: true })
    writeFileSync(join(sec, 'theory.md'), [
      '---',
      'week: 9',
      'title: Genummerd met eigen prefix',
      'goal: je kunt een genummerde sectie onder een eigen prefix plaatsen',
      'accent: primary',
      'summary: Test.',
      'leeruitkomsten:',
      '  - Ik snap dat de mapnaam de sleutel is',
      '---',
      '',
      '## Kop',
      '',
      '![diagram](diagram.svg)',
      '',
      'Zie de [uitleg](diagram.svg).',
      '',
    ].join('\n'))
    writeFileSync(join(sec, 'diagram.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    writeFileSync(join(sec, 'exercises', '_meta.md'), [
      '---', 'week: 9', 'title: Oefeningen hoofdstuk 9', 'color: primary', '---', '',
    ].join('\n'))
    writeFileSync(join(sec, 'exercises', '1.md'), [
      '---', 'id: 1', 'difficulty: 1', 'title: Oefening', 'type: text',
      'description: Een korte oefening.', '---', '', 'Werk dit uit.', '',
    ].join('\n'))

    try {
      execFileSync(process.execPath, [join(PKG_DIR, 'build.mjs')], {
        env: { ...process.env, E_MODULE_PROJECT_DIR: dir },
        stdio: 'pipe',
      })
    } catch (err) {
      console.error('Build pipeline failed:\n', err.stderr?.toString() ?? err.message)
      throw err
    }
  })

  afterAll(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
  })

  it('keys data files by the folder name, not weekN', () => {
    expect(existsSync(join(dir, 'src/data/theory-hoofdstuk9.json'))).toBe(true)
    expect(existsSync(join(dir, 'src/data/exercises/hoofdstuk9.json'))).toBe(true)
    expect(existsSync(join(dir, 'src/data/theory-week9.json'))).toBe(false)
    expect(existsSync(join(dir, 'src/data/exercises/week9.json'))).toBe(false)
  })

  it('generates pages that reference the folder name', () => {
    const theoriePage = join(dir, 'pages/hoofdstuk9-theorie.html')
    const oefeningenPage = join(dir, 'pages/hoofdstuk9-oefeningen.html')
    expect(existsSync(theoriePage)).toBe(true)
    expect(existsSync(oefeningenPage)).toBe(true)
    expect(readFileSync(oefeningenPage, 'utf8')).toContain('/src/data/exercises/hoofdstuk9.json')
  })

  it('rewrites relative assets to the folder-name prefix and copies them', () => {
    const theory = JSON.parse(readFileSync(join(dir, 'src/data/theory-hoofdstuk9.json'), 'utf8'))
    expect(theory.html).toContain('../hoofdstuk9/diagram.svg')
    expect(existsSync(join(dir, 'public/hoofdstuk9/diagram.svg'))).toBe(true)
  })

  it('keeps the numeric week field inside the payload', () => {
    const theory = JSON.parse(readFileSync(join(dir, 'src/data/theory-hoofdstuk9.json'), 'utf8'))
    expect(theory.week).toBe(9)
  })
})
