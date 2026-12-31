// @vitest-environment jsdom
// Fault 4: Opening the demo's Agents page must never trigger an unsolicited write or a "That was not saved…" refusal.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { memorySource, worldOf } from '../workspace/src/base/browser.ts'
import type { Change, Held, Kind, Source } from '../workspace/src/base/model.ts'
import { Workspace, openWorkspace } from '../workspace/src/os.tsx'
import { again, refused } from '../workspace/src/people/refused.ts'
import { watched } from '../workspace/src/people/watched.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { sample } from '../workspace/src/sample.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (() => ({ matches: false, media: '', onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
}
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
}
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
}

let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => {
  act(() => { root?.unmount() })
  host?.remove()
  root = null; host = null
})

/** Mirrors browserSource.write: loads only the kinds named by watched(changes) before running again/refused. */
function browserLikeSource(): Source & { writes: string[]; refused: string[] } {
  const inner = memorySource()
  const writes: string[] = []
  const refusedErrors: string[] = []
  let seeded = false
  return {
    ...inner,
    writes,
    refused: refusedErrors,
    async begin(changes, steps) {
      await inner.write(changes)
      if (steps.length) await inner.keepSteps?.(steps)
      seeded = true
    },
    async write(changes: Change[]) {
      if (seeded) writes.push(changes.map((c) => `${c.of}/${c.item}`).join(','))
      const wants = watched(changes)
      if (wants) {
        const all = await inner.read()
        const subset: Held = {}
        for (const kind of wants) (subset as Record<string, unknown>)[kind] = all[kind as Kind] ?? []
        const world = worldOf(subset)
        const kept = changes.map((change) => ({ ...change, was: world.one(change.of, change.item) ?? null }))
        const said = again(world, kept) ?? refused(world, kept)
        if (said) {
          const msg = said instanceof Error ? said.message : String(said)
          refusedErrors.push(`${changes.map((c) => `${c.of}/${c.item}`).join(',')}: ${msg}`)
          throw typeof said === 'string' ? new Error(said) : said
        }
      }
      return inner.write(changes)
    },
  }
}

async function openAgents(first: () => Held | Promise<Held>, options?: { demo?: boolean }) {
  setLocale('en')
  location.hash = '#/agents'
  const source = browserLikeSource()
  const box = await openWorkspace(source, first, options)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => { root!.render(h(Workspace, { box })) })
  await act(async () => { await new Promise((done) => setTimeout(done, 850)) })
  await box.settled()
  const saving = box.saving
  const text = document.body.textContent ?? ''
  act(() => { root?.unmount() }); host?.remove(); root = null; host = null
  box.dispose()
  return { saving, text, writes: source.writes, refused: source.refused }
}

describe('demo Agents page has no unsolicited or refused writes', () => {
  it('browser-mode shop with watchRules active succeeds without refusing journal writes', async () => {
    const { saving, text, refused } = await openAgents(() => shop())
    expect(refused).toEqual([])
    expect(saving).toEqual({ state: 'saved' })
    expect(text).not.toContain('That was not saved')
  }, 45_000)

  it('demo mode performs zero background writes on #/agents across shop, common, and agency', async () => {
    for (const load of [() => shop(), () => sample(), () => agency()]) {
      const { saving, text, writes, refused } = await openAgents(load, { demo: true })
      expect(writes).toEqual([])
      expect(refused).toEqual([])
      expect(saving).toEqual({ state: 'saved' })
      expect(text).not.toContain('That was not saved')
    }
  }, 45_000)
})
