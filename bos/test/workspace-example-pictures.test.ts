// @vitest-environment jsdom
// The made-up agency's pictures have no stored bytes behind them: each carries its own image. On a real server, where a kept file has an address,
// they are still drawn from that image and never asked of the server, which has nothing to give (a broken picture and a 404).
import { act, createElement, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/bos/ui'
import { expect, it } from 'vitest'
import { lastTry } from '../workspace/src/bespoke/piece.ts'
import { Look } from '../workspace/src/bespoke/parts.tsx'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Shots } from '../workspace/src/base/shots.tsx'
import { agency } from '../workspace/src/sample/agency/open.ts'

const held = agency({}), box = new Box({ ...memorySource(), fileAt: (id) => `/api/files/${id}` }, held)
const drawn = (node: ReactNode) => {
  const host = document.createElement('div'), root = createRoot(host)
  act(() => root.render(createElement(BoxContext, { value: box }, createElement(ToastProvider, null, node))))
  const shown = host.innerHTML
  act(() => root.unmount())
  return shown
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

it('draws an example picture from its own image, not from a server that has no bytes for it', () => {
  const made = held.commission!.filter((one) => lastTry(one) && !lastTry(one)!.film)
  expect(made.length).toBeGreaterThan(2)
  for (const one of made) {
    const shown = drawn(createElement(Look, { one })) + drawn(createElement(Shots, { shots: [`kept:${lastTry(one)!.file}`], label: 'Proof' }))
    expect(shown, one.id).toContain('<img')
    expect(shown, one.id).not.toContain('/api/files/')
  }
})

it('still asks the server for a file that carries no image of its own', () => {
  expect(drawn(createElement(Shots, { shots: ['kept:a-real-upload'], label: 'Proof' }))).toContain('/api/files/a-real-upload')
})

it('has something to show for every picture and every client file of the made-up agency, with no upload first', () => {
  const bare = (agency({}).file ?? []).filter((one) => !one.url && (one.type.startsWith('image/') || one.id.startsWith('cw-')))
  expect(bare.map((one) => one.id)).toEqual([])
})
