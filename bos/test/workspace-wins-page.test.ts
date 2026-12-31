// @vitest-environment jsdom
// origin: siso build. The Wins page by its addresses: what an owner or a person switched off does not open from an old link either.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import type { Person } from '../workspace/src/base/model.ts'
import Wins from '../workspace/src/wins/wins.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, ResizeObserver: class { observe() {} disconnect() {} } })
let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {} })

const ANN: Person = { id: 'ann', name: 'Ann Test', role: '', team: '', email: 'ann@example.com', access: 'owner' }
async function at(tab: string, { board, plain }: { board?: true; plain?: true } = {}) {
  await cleanup()
  const held = bare({ lang: 'en' }, { ...ANN, ...(plain ? { plain } : {}) }), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, ...(board ? { board } : {}) }] })
  box.me = 'ann'
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  cleanup = async () => { await act(async () => root.unmount()); host.remove() }
  await act(async () => { root.render(h(BoxContext, { value: box }, h(Wins, { path: [tab] }))) })
  return host.querySelector('.ws-wins')!.getAttribute('data-at')
}

it('opens the weekly board and one’s own page only while they are on', async () => {
  expect([await at('board', { board: true }), await at('board')]).toEqual(['board', 'wall'])
  expect([await at('you'), await at('you', { plain: true })]).toEqual(['you', 'wall'])
  expect([await at('road'), await at('road', { plain: true })]).toEqual(['road', 'road'])
})
