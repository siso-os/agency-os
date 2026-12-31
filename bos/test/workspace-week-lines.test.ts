// @vitest-environment jsdom
// The week: what lasts whole days takes one line each and three rows at most, so the hours start high on the page. One press shows
// every one with its whole name, one more press folds them again.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { DayItem } from '../workspace/src/calendar/days.tsx'
import { Hours, type Column } from '../workspace/src/calendar/hours.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const MONDAY = new Date(2026, 11, 28).getTime(), DAY = 86_400_000, LONG = 'Write down what we do when the line drops in the evening'
let root: Root | undefined
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; document.body.replaceChildren() })

/** A week with that many whole-day items on its Tuesday. */
async function week(many: number) {
  const items: DayItem[] = Array.from({ length: many }, (_, n) => ({ id: `i${n}`, title: `${LONG} ${n}`, start: MONDAY + DAY, all: true, point: true, tone: 'info' as DayItem['tone'], onOpen: () => {} }))
  const columns: Column[] = Array.from({ length: 7 }, (_, n) => ({ key: String(n), day: MONDAY + n * DAY, head: n, items: n === 1 ? items : [] }))
  const place = document.body.appendChild(document.createElement('div'))
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang: 'en', me: 'ann' }], person: [{ id: 'ann', name: 'Ann', role: '', team: '', email: 'ann@firm.example', access: 'owner' }] })
  root = createRoot(place)
  await act(async () => root!.render(h(BoxContext, { value: box }, h(Hours, { columns, work: { from: 540, until: 1080 } }))))
  return { band: () => place.querySelector<HTMLElement>('.ws-hours-long')!, items: () => [...place.querySelectorAll<HTMLElement>('.ws-hours-long .ws-day-item')], more: () => place.querySelector<HTMLButtonElement>('.ws-hours-more') }
}

it('folds a full day to three lines, and shows them all with whole names on a press', async () => {
  const at = await week(9)
  expect(at.items()).toHaveLength(3)
  expect(at.band().dataset.lines).toBe('one')
  expect(at.items()[0]!.title, 'a cut name is still read by pointing at it').toBe(`${LONG} 0`)
  expect(at.more()!.textContent).toContain('6')
  await act(async () => at.more()!.click())
  expect(at.items()).toHaveLength(9)
  expect(at.band().dataset.lines, 'opened to be read: names run on').toBeUndefined()
  await act(async () => at.more()!.click())
  expect(at.items()).toHaveLength(3)
})

it('never folds away a single last line, and leaves a quiet week its whole names', async () => {
  const four = await week(4)
  expect(four.items()).toHaveLength(4)
  expect(four.more()).toBeNull()
  expect(four.band().dataset.lines).toBe('one')
  await act(async () => root!.unmount()); document.body.replaceChildren()
  const two = await week(2)
  expect(two.items()).toHaveLength(2)
  expect(two.band().dataset.lines).toBeUndefined()
})
