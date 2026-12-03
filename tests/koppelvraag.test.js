// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { initKoppelvraag } from '../src/js/x-components/koppelvraag.js'

vi.stubGlobal('ResizeObserver', class { observe() {} })
vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))

describe('koppelvraag connections', () => {
  let el
  const left = (i) => el.querySelector(`[data-side="left"][data-index="${i}"]`)
  const right = (value) => el.querySelector(`[data-side="right"][data-right="${value}"]`)
  const lines = () => el.querySelectorAll('.x-koppelvraag-lines path').length
  const connect = (i, value) => {
    left(i).click()
    right(value).click()
  }

  beforeEach(() => {
    el = document.createElement('x-koppelvraag')
    document.body.replaceChildren(el)
    initKoppelvraag(el, {
      shuffle: false,
      pairs: [
        { left: 'a', right: '1' },
        { left: 'b', right: '2' },
      ],
    })
  })

  it('undoes a connection by clicking the left item', () => {
    connect(0, '2')
    expect(lines()).toBe(1)

    left(0).click()
    expect(lines()).toBe(0)
    expect(right('2').dataset.matched).toBeUndefined()
    expect(el.querySelector('[data-feedback]').innerHTML).toBe('')
  })

  it('changes a connection by clicking the left item and another right item', () => {
    connect(0, '2')
    connect(0, '1')
    expect(lines()).toBe(1)
    expect(left(0).dataset.matched).toBe('1')
  })

  it('undoes a connection by clicking the right item', () => {
    connect(0, '2')
    connect(1, '1')
    right('2').click()
    expect(lines()).toBe(1)
    expect(left(0).dataset.matched).toBeUndefined()
    expect(left(1).dataset.matched).toBe('1')
  })

  it('still allows several left items on one right item', () => {
    connect(0, '2')
    connect(1, '2')
    expect(lines()).toBe(2)
  })

  it('deselects a left item when it is clicked again', () => {
    left(0).click()
    left(0).click()
    right('1').click()
    expect(lines()).toBe(0)
  })

  it('locks the connections once solved', () => {
    connect(0, '1')
    connect(1, '2')
    el.querySelector('.x-koppelvraag-check').click()
    left(0).click()
    right('2').click()
    expect(lines()).toBe(2)
  })
})
