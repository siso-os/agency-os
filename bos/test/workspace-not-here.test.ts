// @vitest-environment jsdom
// Every workspace page that takes an ID, opened with one that is not there, renders the one shared `NotHere` page state:
// a calm scene, what is true, one line on why, and a button back — never a blank sheet or an error.
import { Suspense, act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Held, Source } from '../workspace/src/base/model.ts'
import { EveryModule, ModulesContext } from '../workspace/src/modules.tsx'
import { Workspace } from '../workspace/src/os.tsx'
import { sample } from '../workspace/src/sample.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'

const ID = 'zzz-not-here'
const memorySource = (held: Held): Source => ({
  read: async () => held,
  write: async () => undefined,
  follow: () => () => undefined,
})

const boxOf = (held: Held) => {
  const box = new Box(memorySource(held), held)
  box.me = held.house?.[0]?.me ?? held.person?.[0]?.id ?? ''
  return box
}

let root: Root | undefined, host: HTMLElement

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('min-width'),
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() { return false },
  }))
  vi.stubGlobal('IntersectionObserver', class {
    root = null
    rootMargin = ''
    thresholds = []
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return [] }
  })
  vi.stubGlobal('FontFace', class {
    async load() { return this }
  })
  Object.defineProperty(document, 'fonts', { value: { add() {}, ready: Promise.resolve() }, configurable: true })
  window.HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true }
  window.HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false }
  Element.prototype.scrollIntoView = () => {}
})

afterEach(async () => {
  if (root) {
    await act(async () => { root?.unmount() })
    root = undefined
  }
  host?.remove()
  document.body.innerHTML = ''
  location.hash = ''
  vi.unstubAllGlobals()
})

async function waitForNotHere(limitMs = 25_000) {
  const end = Date.now() + limitMs
  while (Date.now() < end) {
    if (document.querySelector('[data-not-here]')) return
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)) })
  }
}

async function openRoute(box: Box, moduleId: string, path: string[]) {
  const all = modulesFor('en')
  const mod = all.find((one) => one.id === moduleId)
  expect(mod, `module ${moduleId} should exist`).toBeTruthy()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root!.render(
      h(
        ToastProvider,
        null,
        h(
          BoxContext,
          { value: box },
          h(
            EveryModule,
            { value: all },
            h(
              ModulesContext,
              { value: all },
              h(Suspense, { fallback: null }, h(mod!.page, { path })),
            ),
          ),
        ),
      ),
    )
  })
  await waitForNotHere()
}

function assertNotHere(route: string, requireButton = true) {
  const el = document.querySelector('[data-not-here]')
  expect(el, `${route}: expected [data-not-here]`).toBeTruthy()
  expect(el!.querySelector('h1')?.textContent?.trim(), `${route}: heading`).toBeTruthy()
  expect(el!.querySelector('p')?.textContent?.trim(), `${route}: reason line`).toBeTruthy()
  expect(el!.getAttribute('data-scene'), `${route}: scenery name`).toBeTruthy()
  if (requireButton) {
    expect(el!.querySelector('button, a'), `${route}: back action`).toBeTruthy()
  }
  expect(document.body.textContent).not.toContain('This page broke')
}

describe('missing IDs render the one shared NotHere state', () => {
  const shopHeld = sample({ lang: 'en' })
  const agencyHeld = agency({ lang: 'en' })
  const firstTableId = shopHeld.table?.[0]?.id ?? 'goods'

  const SHOP_ROUTES: [string, string[], boolean?][] = [
    ['after', ['claim', ID]],
    ['after', ['piece', ID]],
    ['after', ['visit', ID]],
    ['agents', [ID]],
    ['bank', ['paper', ID]],
    ['bespoke', [ID]],
    ['boards', [ID]],
    ['buying', [ID]],
    ['buying', ['paper', ID]],
    ['buying', ['at', ID]],
    ['calendar', [ID]],
    ['cash', [ID]],
    ['cash', ['pay', ID]],
    ['checks', [ID]],
    ['customers', [ID]],
    ['debts', [ID]],
    ['debts', ['way', ID]],
    ['deliver', ['at', ID]],
    ['deliver', ['make', ID]],
    ['deliver', ['money', ID]],
    ['deliver', ['files', ID]],
    ['dept', [ID]],
    ['docs', [ID]],
    ['files', [ID]],
    ['files', ['products', ID]],
    ['flow', [ID]],
    ['flow', ['way', ID]],
    ['found', ['page', ID]],
    ['goods', [ID]],
    ['inbox', [ID]],
    ['money', [ID]],
    ['money', ['payee', ID]],
    ['money', ['bank', 'line', ID]],
    ['numbers', ['goal', ID]],
    ['numbers', ['card', ID]],
    ['orders', [ID]],
    ['orders', ['live', ID]],
    ['people', [ID]],
    ['posts', ['at', ID]],
    ['adverts', ['at', ID]],
    ['print', ['bill', ID]],
    ['print', ['labels', ID]],
    ['print', ['unknown', ID]],
    ['profit', ['sales', 'thing', ID]],
    ['rules', [ID]],
    ['screens', [ID]],
    ['stock', ['thing', ID]],
    ['stock', ['slip', ID]],
    ['supply', ['at', ID]],
    ['supply', ['sources', ID]],
    ['tables', [ID]],
    ['tables', [firstTableId, 'row', ID]],
    ['talk', [ID]],
    ['till', ['sale', ID]],
    ['till', ['back', ID]],
    ['till', ['pay', ID]],
    ['till', ['drawer', ID]],
    ['ways', ['change', ID]],
    ['ways', ['course', ID]],
    ['ways', ['see', ID]],
    ['yes', [ID]],
  ]

  const AGENCY_ROUTES: [string, string[], boolean?][] = [
    ['care', ['case', ID]],
    ['coach', [ID]],
    ['coach', ['good', ID]],
    ['coach', ['who', ID]],
    ['coach', ['practice', ID]],
    ['cover', ['account', ID]],
    ['partners', [ID]],
    ['reach', [ID]],
    ['retainer', [ID]],
    ['shows', [ID]],
    ['studio', [ID]],
    ['studio', ['upload', ID], false],
    ['talent', [ID]],
    ['talent', ['dates', ID]],
    ['talent', ['statements', ID]],
    ['talent', ['lists', ID]],
  ]

  for (const [mod, path, reqBtn = true] of SHOP_ROUTES) {
    it(`shop: #/${[mod, ...path].join('/')}`, async () => {
      await openRoute(boxOf(shopHeld), mod, path)
      assertNotHere(`${mod}/${path.join('/')}`, reqBtn)
    }, 60_000)
  }

  for (const [mod, path, reqBtn = true] of AGENCY_ROUTES) {
    it(`agency: #/${[mod, ...path].join('/')}`, async () => {
      await openRoute(boxOf(agencyHeld), mod, path)
      assertNotHere(`${mod}/${path.join('/')}`, reqBtn)
    }, 60_000)
  }

  it('unknown top-level address renders NotHere inside Workspace', async () => {
    location.hash = `#/${ID}`
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => {
      root!.render(h(Workspace, { box: boxOf(shopHeld) }))
    })
    await waitForNotHere()
    assertNotHere(`#/${ID}`, true)
  }, 60_000)
})
