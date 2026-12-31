// @vitest-environment jsdom
// A cost that jumped is agreed to where the old and the new one stand, and nowhere else: not on the first page, not many at once, not from a phone or a chat.
import { act, createElement, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { beforeEach, describe, expect, it } from 'vitest'
import { DeedAsk, DeedPage } from '../workspace/src/agents/deed.tsx'
import { asksFor } from '../workspace/src/asks.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Deed } from '../workspace/src/base/model.ts'
import { cardOf } from '../workspace/src/chat/card.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { mayPress } from '../workspace/src/home/heaps.ts'
import { NeedRow } from '../workspace/src/home/row.tsx'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'
import type { Need } from '../workspace/src/needs.ts'
import { sample } from '../workspace/src/sample.ts'
import Today from '../workspace/src/today/today.tsx'
import { answerMany } from '../workspace/src/yes/many.ts'
import { mayTogether, queueOf } from '../workspace/src/yes/queue.ts'
import Yes from '../workspace/src/yes/yes.tsx'

/** The one place that has something waiting. */
const PAGES = [{ id: 'yes', name: 'Approvals', asks: asksFor('en').yes }] as unknown as Module[]
beforeEach(() => { setLocale('en'); location.hash = '' })
function shop() {
  const { steps: _steps, ...all } = sample(), box = new Box(memorySource(), { ...all, house: all.house!.map((one) => ({ ...one, me: 'ines' })) })
  const table = box.all('table').find((one) => one.stock?.cost && box.all('row').some((row) => row.table === one.id && Number(row.values[one.stock!.cost!]) > 0))!, field = table.stock!.cost!
  const row = box.all('row').find((one) => one.table === table.id && Number(one.values[field]) > 0)!, was = Number(row.values[field]), by = 'tom'
  const now = { ...row, values: { ...row.values, [field]: was * 2 } }
  box.put('deed', { id: 'dear', state: 'asks', by, at: 1, tool: 'step', told: '', gates: ['cost'], needs: 1, changes: [{ id: 'c', of: 'row', item: row.id, was: row, now, by, at: 1 }] } as unknown as Deed)
  return { box, dear: box.one('deed', 'dear')!, cost: () => Number(box.one('row', row.id)!.values[field]), was }
}
/** Draws a page, presses whatever says yes to the dear one there, and says where that led. */
async function press(box: Box, page: ComponentType<never>, props: object, which: (button: HTMLElement) => boolean) {
  const into = document.createElement('div'), root = createRoot(into); document.body.append(into)
  await act(async () => { root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(ModulesContext, { value: PAGES }, createElement(page, props as never))))) })
  const found = () => [...into.querySelectorAll<HTMLElement>('button, a')].filter(which)
  // The first page gathers what waits after it is drawn.
  for (let n = 0; n < 100 && !found().length; n++) await act(async () => { await new Promise((done) => setTimeout(done, 20)) })
  const buttons = found(); expect(buttons.length).toBeGreaterThan(0)
  await act(async () => { buttons[0]!.click() }); const at = location.hash; await act(async () => root.unmount()); into.remove(); return at
}

describe('a yes to a cost that jumped', () => {
  it('does nothing unless both costs were in view', () => {
    const { box, dear, cost, was } = shop()
    expect(agree(box, dear)).toBe('read'); expect([box.one('deed', 'dear')!.state, cost()]).toEqual(['asks', was])
    expect(agree(box, dear, undefined, true)).toBe('done'); expect([box.one('deed', 'dear')!.state, cost()]).toEqual(['done', was * 2])
  })
  it('is no yes on the first page: its button opens the request', async () => {
    const { box, cost, was } = shop(), ask = asksFor('en').yes(box).find((one) => one.id === 'dear')!
    expect(await press(box, Today as never, {}, (one) => one.tagName === 'BUTTON' && !!one.closest('.ws-today-yes li')?.querySelector('a[href$="/yes/dear"]'))).toContain('/yes/dear')
    expect([box.one('deed', 'dear')!.state, cost()]).toEqual(['asks', was])
    expect(ask.yes).toMatchObject({ opens: true }); expect(ask.yes!.label).not.toBe('Yes')
  })
  it('is no yes in a row of Home, of My day or behind the bell: the row leads to the request', async () => {
    const { box, cost, was } = shop(), ask = asksFor('en').yes(box).find((one) => one.id === 'dear')!, one = { ...ask, of: 'yes', icon: null, rank: 'rest' } as Need
    expect(mayPress(box, one)).toBe(false)
    expect(await press(box, NeedRow as never, { one }, (button) => !!button.closest('.ws-needrow-says'))).toContain('/yes/dear')
    expect([box.one('deed', 'dear')!.state, cost()]).toEqual(['asks', was])
  })
  it('is no yes beside the work of an agent either', async () => {
    for (const page of [DeedAsk, DeedPage]) { const { box, dear, cost, was } = shop(); expect(await press(box, page as never, { deed: dear }, (one) => /^Yes/.test(one.textContent ?? '') || one.textContent === 'Agree')).toContain('/yes/dear'); expect([box.one('deed', 'dear')!.state, cost()]).toEqual(['asks', was]) }
  })
  it('never goes along with others, and a chat only opens it', async () => {
    const { box, cost, was } = shop(), item = queueOf(box, [], 'en', Date.now()).mine.find((one) => one.id === 'dear')!
    expect(mayTogether(item)).toBe(false); await answerMany(box, [{ item, say: 'yes' }], { asked: () => true, gone: '' }); expect([box.one('deed', 'dear')!.state, cost()]).toEqual(['asks', was])
    expect(cardOf(box, asksFor('en').yes(box).find((one) => one.id === 'dear')!, 'en', { most: undefined } as never).open).toBeTruthy()
  })
  it('is said on its own page, under both costs', async () => {
    const { box, cost, was } = shop()
    await press(box, Yes as never, { path: ['dear'] }, (one) => one.tagName === 'BUTTON' && /^Yes/.test(one.textContent ?? ''))
    expect([box.one('deed', 'dear')!.state, cost()]).toEqual(['done', was * 2])
  })
})
