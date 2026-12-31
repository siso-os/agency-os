// @vitest-environment jsdom
import { act, createElement, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { useLake } from '../workspace/src/base/sky/use-lake.ts'
import { worldOf } from '../workspace/src/base/sky/worlds.ts'

vi.mock('../workspace/src/base/sky/draw.ts', () => ({ lakeOf: () => lake }))
const lake = { canvas: document.createElement('canvas'), painted: true, show: vi.fn() }

function Greeting() {
  const host = useRef<HTMLSpanElement>(null)
  const drawn = useLake(host, { near: 'night', far: 'night', share: 0 },
    { at: Date.now(), zone: 'UTC', dark: true, world: worldOf(undefined), spot: [.88, .5] }, true)
  return createElement('span', { ref: host, 'data-drawn': drawn })
}

it('hands the painted sky to Home when the opening screen goes away', () => {
  class Observer { observe() {} disconnect() {} }
  vi.stubGlobal('ResizeObserver', Observer)
  vi.stubGlobal('IntersectionObserver', Observer)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const first = document.body.appendChild(document.createElement('div'))
  const full = document.body.appendChild(document.createElement('div'))
  const opening = createRoot(first), home = createRoot(full)
  try {
    act(() => opening.render(createElement(Greeting)))
    act(() => home.render(createElement(Greeting)))
    expect(first.contains(lake.canvas)).toBe(true)
    act(() => opening.unmount())
    expect(full.querySelector('[data-drawn="here"] canvas')).toBe(lake.canvas)
  } finally {
    act(() => { opening.unmount(); home.unmount() })
    first.remove()
    full.remove()
    vi.unstubAllGlobals()
  }
})
