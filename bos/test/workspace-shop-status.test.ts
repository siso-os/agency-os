// @vitest-environment jsdom
import { createElement as h, act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { draftOf } from '../workspace/src/outside/sites.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { Selling } from '../workspace/src/shop-desk/selling.tsx'
import { useT } from '../workspace/src/shop-desk/words.ts'
import { shopHeld } from './shop-goods.ts'

it.each([true, false])('shows the card connection from the service list (%s)', async on => {
  const box = new Box(memorySource(), shopHeld()), host = document.createElement('div'), root = createRoot(host)
  box.source.services = { list: async () => ({ ready: true, all: [{ id: 'stripe', on, fields: [] }] }), put: vi.fn(), end: vi.fn() }
  function View() { return h(Selling, { site: draftOf(box, 'shop'), house: box.one('house', 'house')!, goods: goodsIn(box), lang: 'en', t: useT(), path: [], set: vi.fn(), setSite: vi.fn(), onSee: vi.fn(), onSpot: vi.fn() }) }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  try {
    await act(async () => root.render(h(BoxContext, { value: box }, h(View))))
    expect(host.querySelector('.ws-shopd-wire span')?.textContent).toBe(on ? 'Connected to Stripe' : 'Not connected yet')
  } finally { act(() => root.unmount()); vi.unstubAllGlobals() }
})
