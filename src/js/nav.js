import { mountLayout } from './layout.js'
import manifest from '../data/manifest.json'
import { sitePath } from './site-path.js'
import { prefixedKey } from './storage.js'
import { initSearch } from './search/index.js'

function buildNavItems() {
  const items = [{ href: manifest.nav.home.href, label: manifest.nav.home.label }]

  for (const week of manifest.nav.weeks) {
    items.push({
      label: week.label,
      title: week.title,
      children: week.children,
    })
  }

  items.push(manifest.nav.assessmentSection)

  return items
}

const NAV_ITEMS = buildNavItems()

function isActive(href) {
  const path = window.location.pathname.replace(/\/$/, '')
  const target = href.replace(/\/$/, '')
  if (target.endsWith('index.html') || target === '/index.html') {
    return path.endsWith('/') || path.endsWith('/index.html') || path === ''
  }
  return path.endsWith(target) || path.includes(target)
}

function renderNavLink(item, nested = false) {
  const active = isActive(item.href)
  const base = nested
    ? 'block pl-6 pr-3 py-2 text-[13px] transition rounded'
    : 'block px-3 py-2.5 text-[13px] font-medium transition rounded'
  const classes = active
    ? `${base} text-white bg-white/10`
    : `${base} text-white/70 hover:text-white hover:bg-white/5`

  const external = item.external ? ' target="_blank" rel="noopener noreferrer"' : ''
  return `<a href="${sitePath(item.href)}" class="${classes}"${external}>${item.label}</a>`
}

function renderCrashCourseLink() {
  const url = manifest.module.youtube
  if (!url) return ''

  return `
    <a
      href="${url}"
      class="nav-cta"
      target="_blank"
      rel="noopener noreferrer"
    >
      <svg class="h-4 w-4 shrink-0 text-white/70" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.75 15.02V8.98L15.5 12l-5.75 3.02z"/>
      </svg>
      ${manifest.module.youtubeTitle ?? 'Crash Course'}
    </a>
  `
}

function renderNavGroup(group) {
  const childLinks = group.children.map((c) => renderNavLink(c, true)).join('')
  const title = group.title
    ? `<p class="mt-0.5 text-[10px] font-normal leading-snug text-muted">${group.title}</p>`
    : ''
  return `
    <div class="space-y-0.5" data-nav-group="${group.label}">
      <button class="nav-group-toggle" data-group-toggle="${group.label}">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">${group.label}</p>
          ${title}
        </div>
        <svg class="nav-group-chevron" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" />
        </svg>
      </button>
      <div class="nav-group-children" data-group-children="${group.label}">
        <div class="nav-group-inner">${childLinks}</div>
      </div>
    </div>
  `
}

function initCollapsible(navEl, defaultExpandedKeys) {
  const STORAGE_KEY = prefixedKey('nav-collapsed-groups')

  function getCollapsed() {
    try {
      return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'))
    } catch {
      return new Set()
    }
  }

  function saveCollapsed(collapsed) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsed]))
  }

  if (localStorage.getItem(STORAGE_KEY) === null) {
    const allKeys = [...navEl.querySelectorAll('[data-group-toggle]')].map((b) => b.dataset.groupToggle)
    saveCollapsed(new Set(allKeys.filter((k) => !defaultExpandedKeys.has(k))))
  }

  const collapsed = getCollapsed()

  navEl.querySelectorAll('[data-group-toggle]').forEach((btn) => {
    const key = btn.dataset.groupToggle
    const children = navEl.querySelector(`[data-group-children="${key}"]`)
    const chevron = btn.querySelector('.nav-group-chevron')
    const hasActive = !!children?.querySelector('.text-white')

    if (!hasActive && collapsed.has(key)) {
      children?.classList.add('collapsed')
      chevron?.classList.add('-rotate-90')
    }

    btn.addEventListener('click', () => {
      const nowCollapsed = children?.classList.toggle('collapsed')
      chevron?.classList.toggle('-rotate-90', nowCollapsed)

      const saved = getCollapsed()
      if (nowCollapsed) saved.add(key)
      else saved.delete(key)
      saveCollapsed(saved)
    })
  })
}

/** Every navigation is a full page load, so carry the sidebar's scroll position over to the next page. */
function initScrollPersistence(scrollEl) {
  const STORAGE_KEY = prefixedKey('nav-scroll')

  scrollEl.scrollTop = Number(sessionStorage.getItem(STORAGE_KEY)) || 0

  window.addEventListener('pagehide', () => {
    sessionStorage.setItem(STORAGE_KEY, String(scrollEl.scrollTop))
  })
}

export function getManifest() {
  return manifest
}

export function initNav() {
  const navEl = document.querySelector('[data-module-nav]')
  if (!navEl) return

  const mod = manifest.module
  const parts = []
  for (const item of NAV_ITEMS) {
    if (item.label === 'Week 1' && mod.youtube) {
      parts.push(renderCrashCourseLink())
    }
    parts.push(item.children ? renderNavGroup(item) : renderNavLink(item))
  }
  const links = parts.join('')

  navEl.innerHTML = `
    <div class="flex min-h-0 flex-1 flex-col">
      <div class="shrink-0 border-b border-white/10 px-5 py-5">
        <a href="${sitePath('/index.html')}" class="flex flex-col items-center text-center">
          <img src="${sitePath('/logo.png')}" alt="${mod.logoAlt}" class="sidebar-logo" width="96" height="96" />
          <p class="mt-2.5 text-[11px] uppercase tracking-[0.15em] text-muted">E-MODULE</p>
          <p class="mt-1 text-sm font-bold text-surface">${mod.name}</p>
        </a>
      </div>
      <div class="sidebar-scroll space-y-1">${links}</div>
    </div>
  `
  const groups = NAV_ITEMS.filter((i) => i.children)
  const defaultExpandedKeys = new Set()
  if (groups[0]) defaultExpandedKeys.add(groups[0].label)
  if (manifest.nav.assessmentSection?.label) defaultExpandedKeys.add(manifest.nav.assessmentSection.label)
  initCollapsible(navEl, defaultExpandedKeys)
  // After collapsing groups, since that determines how far the sidebar can scroll.
  initScrollPersistence(navEl.querySelector('.sidebar-scroll'))
}

export function initMobileNav() {
  const toggle = document.querySelector('[data-nav-toggle]')
  const sidebar = document.querySelector('[data-sidebar]')
  const overlay = document.querySelector('[data-nav-overlay]')

  if (!toggle || !sidebar) return

  const isMobile = () => !window.matchMedia('(min-width: 768px)').matches

  const close = () => {
    if (!isMobile()) return
    sidebar.classList.remove('translate-x-0')
    overlay?.classList.add('hidden')
    document.body.classList.remove('overflow-hidden')
  }

  const open = () => {
    sidebar.classList.add('translate-x-0')
    overlay?.classList.remove('hidden')
    document.body.classList.add('overflow-hidden')
  }

  toggle.addEventListener('click', () => {
    if (sidebar.classList.contains('translate-x-0')) close()
    else open()
  })

  overlay?.addEventListener('click', close)
  sidebar.querySelectorAll('a').forEach((a) => a.addEventListener('click', close))
}

export function renderBreadcrumbs(crumbs) {
  const el = document.querySelector('[data-breadcrumbs]')
  if (!el || !crumbs?.length) return

  el.innerHTML = crumbs
    .map((c, i) => {
      const isLast = i === crumbs.length - 1
      const content = c.href && !isLast
        ? `<a href="${sitePath(c.href)}" class="text-muted transition hover:text-ink">${c.label}</a>`
        : `<span class="text-ink">${c.label}</span>`
      const sep = i < crumbs.length - 1 ? '<span class="text-ink/25">/</span>' : ''
      return `${content}${sep}`
    })
    .join(' ')
}

export function initPage({ breadcrumbs } = {}) {
  mountLayout()
  initNav()
  initMobileNav()
  renderBreadcrumbs(breadcrumbs)
  initSearch()
}
