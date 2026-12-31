// @vitest-environment jsdom
import { createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { expect, it, vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { draftOf } from '../workspace/src/outside/sites.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { Rooms } from '../workspace/src/shop-desk/rooms.tsx'
import { newScene } from '../workspace/src/shop-desk/edit.ts'
import { useT } from '../workspace/src/shop-desk/words.ts'
import { shopHeld } from './shop-goods.ts'

it.each([false, true])('goes back inside the selected shop from a room or spot (%s)', spot => {
  const box = new Box(memorySource(), shopHeld()), scene = newScene({ en: 'Room' }), site = { ...draftOf(box, 'shop'), shop: { slug: 'second', scenes: [scene] } }
  function View() { return h(Rooms, { site, house: box.one('house', 'house')!, goods: goodsIn(box), lang: 'en', t: useT(), path: spot ? [scene.id, scene.spots[0]!.id] : [scene.id], set: vi.fn(), setSite: vi.fn(), onSee: vi.fn(), onSpot: vi.fn() }) }
  const host = document.createElement('div'), root = createRoot(host)
  flushSync(() => root.render(h(BoxContext, { value: box }, h(View))))
  const href = host.querySelector('.ws-shopd-back')?.getAttribute('href')
  root.unmount()
  expect(href).toBe('#/shop/of/second/rooms' + (spot ? '/' + scene.id : ''))
})
