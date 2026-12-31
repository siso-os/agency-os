// @vitest-environment jsdom
import { act, createElement, type ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { begin } from '../workspace/src/begin.tsx'
import type { OpeningView, RecentOrder } from '../workspace/src/base/opening.ts'

vi.mock('../workspace/src/wear.ts', () => ({ wear() {} }))
vi.mock('../workspace/src/base/server.ts', () => ({
  reachServer: async () => ({ who: 'me', house: { lang: 'en' } }),
  serverSource: (_base: string, _hello: unknown, opening: OpeningView, _defer: boolean, newest: (rows: RecentOrder[]) => void) => {
    if (orders) newest([{ id: 'one', number: '001', who: 'Buyer', at: 1, lines: [{ count: 1, words: 'Tea' }] }])
    opening({ house: [{ id: 'house', frame: 'side', lang: 'en' }] } as Parameters<OpeningView>[0],
      { zone: Intl.DateTimeFormat().resolvedOptions().timeZone } as Parameters<OpeningView>[1], { order: 1 })
  },
}))
vi.mock('../workspace/src/today/today.tsx', () => ({
  OpeningToday: () => createElement('strong', null, 'Sold $25'),
}))
vi.mock('../workspace/src/os.tsx', () => ({
  OpeningFrame: ({ children }: { children: ReactNode }) => children,
  openWorkspace: () => records,
  Workspace: () => {
    if (!ready) { suspended = true; throw pending }
    return 'Workspace ready'
  },
}))

let orders: boolean, ready: boolean, suspended: boolean, records: Promise<void>, pending: Promise<void>
afterEach(() => vi.unstubAllGlobals())

it.each(['Sold $25', 'Latest orders'])('keeps %s mounted while the workspace suspends', async screen => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  orders = screen === 'Latest orders'
  ready = suspended = false
  let loaded!: () => void, resume!: () => void
  records = new Promise(resolve => { loaded = resolve })
  pending = new Promise(resolve => { resume = resolve })
  const root = document.createElement('div')
  let started!: Promise<void>
  await act(async () => { started = begin(root, async () => { throw Error('unexpected offline opening') }, () => ({})) })
  expect(root.textContent).toContain(screen)
  const opening = root.firstChild
  if (orders) root.querySelector('details')!.open = true
  await act(async () => { loaded(); await started })
  expect(suspended).toBe(true)
  expect(root.textContent).toContain(screen)
  expect(root.textContent).not.toContain('Loading records…')
  expect(root.firstChild).toBe(opening)
  if (orders) expect(root.querySelector('details')?.open).toBe(true)
  await act(async () => { ready = true; resume() })
  expect(root.textContent).toBe('Workspace ready')
})
