// @vitest-environment jsdom
// Whose name stands on the page somebody comes in by: the business's, and nobody else's. Ours is there only while nobody has named the app.
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { HouseFirst } from '../workspace/src/departments/house-name.tsx'
import type { House } from '../workspace/src/base/model.ts'
import { Door } from '../workspace/src/door.tsx'

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  setLocale('en')
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

/** What the page says to somebody who is not signed in, on a server that lets people in by a link. */
const said = (name: string) => shown({ name }, h(ToastProvider, null, h(Door)))
async function shown(house: Partial<House>, what: ReactNode): Promise<string> {
  const box = new Box({ ...memorySource(), keys: true }, bare({ ground: 'drawn:contour', ...house })), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  try { await act(async () => root.render(h(BoxContext, { value: box }, what))); return host.textContent ?? '' } finally { await act(async () => root.unmount()); host.remove() }
}

describe('the page a client\'s people come in by', () => {
  it('says the name of the business, and not what it is made with', async () => {
    const words = await said('Tarn Agency')
    expect(words).toContain('Tarn Agency')
    expect(words).not.toMatch(/agency os/i)
  })
  it('says ours while nobody has named it', async () => expect(await said('Agency OS')).toContain('Made with Agency OS'))
})

it('a logo that is the name in letters still says the name as words, for whoever cannot see it', async () => {
  const words = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E'
  expect(await shown({ name: 'Tarn', logo: { day: words, night: words, wide: 3.6 } }, h(HouseFirst, { mark: null, name: 'Tarn', alone: true }))).toBe('Tarn')
})
