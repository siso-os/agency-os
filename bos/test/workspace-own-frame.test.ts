import { expect, it } from 'vitest'
import { running } from '../workspace/src/own/running.ts'
import { topRows } from '../workspace/src/shell/rows.ts'

it('shows a pinned business app exactly once, even if the saved order repeats it', () => {
  const places = ['shop', 'boards', 'checks'].map(id => ({ id, label: id }))
  expect(topRows(places, false, ['shop', 'boards', 'shop']).map(p => p.id)).toEqual(['shop', 'boards', 'checks'])
})

it('keeps the hosted header and phone navigation even if an app also hides a selector', () => {
  const app = running(() => ({ id: 'shop', label: 'Shop', icon: null, ownFrame: true, away: ['.banner'] }))((en) => en, 'en')
  expect(app.alone).toBe(true)
  expect(app.whole?.([])).toBe(true)
  expect(app.away).toContain('.banner')
  const plain = running(() => ({ id: 'shop', label: 'Shop', icon: null, away: ['.banner'] }))((en) => en, 'en')
  expect(plain.alone).toBe(false)
})
