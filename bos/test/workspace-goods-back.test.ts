// On a phone the way back is the arrow in the bar, which only a page under another one has; the link on the page itself is hidden there.
import { expect, it } from 'vitest'
import { goodsModule } from '../workspace/src/goods/module.tsx'
import { PAGE_NAMES } from '../workspace/src/goods/pages.ts'

it('every page of Products but the list and a product itself has a way back on a phone', () => {
  const { deep } = goodsModule('en', (en) => en)
  for (const page of PAGE_NAMES) expect(deep!([page]), page).toBe(1)
  expect(deep!([])).toBe(0)
  // A product stands beside the list and has a way back of its own.
  expect(deep!(['p1'])).toBe(0)
  expect(deep!(['online', 'p1'])).toBe(0)
})
