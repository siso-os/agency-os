// @vitest-environment jsdom
// What was typed without a connection and refused later stands on a list until whoever typed it says what becomes of it. The list as people see it, in both languages.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Change, House } from '../workspace/src/base/model.ts'
import { sample } from '../workspace/src/sample.ts'
import { keepUnsent, type KeptStep, type StepStore } from '../workspace/src/sync/kept.ts'
import { unsentOf } from '../workspace/src/sync/left-store.ts'
import LeftBehind, { setUnsent } from '../workspace/src/sync/left.tsx'

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
const text = () => document.body.textContent ?? '', button = (says: string) => [...document.querySelectorAll<HTMLElement>('button, a')].find((one) => one.textContent === says)
const click = async (says: string) => { const one = button(says); if (!one) throw new Error(`No button "${says}" in: ${text()}`); await act(async () => { one.click(); await new Promise((done) => setTimeout(done, 30)) }) }
let shut = async () => {}
afterEach(async () => { await shut(); document.body.replaceChildren(); location.hash = '' })

async function open(lang: 'en' | 'vi', steps: (box: Box) => Change[][]) {
  setLocale(lang)
  const { steps: _steps, ...all } = sample(), box = new Box({ ...memorySource(), rules: true, installationId: 'here' } as never, { ...all, house: all.house!.map((one) => ({ ...one, me: 'ines', lang }) as House) })
  const rows = steps(box).map((step, n): KeptStep => ({ key: `k${n}`, scope: { installationId: 'here', house: box.one('house', 'house')!.id, person: box.me }, page: 'gone', at: Date.now(), typed: Date.now() - 3_600_000, why: 'Every sale needs a phone number', step }))
  const store: StepStore = { put: async (one) => { const at = rows.findIndex((each) => each.key === one.key); if (at < 0) rows.push(one); else rows[at] = one }, drop: async (key) => { const at = rows.findIndex((each) => each.key === key); if (at >= 0) rows.splice(at, 1) }, all: async () => [...rows] }
  setUnsent(box, await keepUnsent(box, { store, locks: null, line: null }))
  const into = document.createElement('div'), root = createRoot(into); document.body.append(into)
  shut = async () => { await act(async () => root.unmount()) }
  await act(async () => { root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(LeftBehind, {})))) })
  return { box, rows }
}
/** As the form writes it: put down as a draft, then confirmed, in one step. */
const sale = (): Change[] => [{ id: 'c1', of: 'order', item: 'off1', was: null, now: { id: 'off1', number: 'S0901', who: 'Lan', lines: [{ id: 'l1', words: 'Cup', count: 2, price: 1250, tax: '0' }], currency: 'GBP', state: 'draft', steps: [], by: 'ines', at: 5 } as never, by: 'ines', at: 5 }, { id: 'c1b', of: 'order', item: 'off1', was: { state: 'draft', steps: [] } as never, now: { state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ines', at: 6 }] } as never, by: 'ines', at: 6 }, { id: 'c1c', of: 'notice', item: 'n1', was: null, now: { id: 'n1' } as never, by: 'ines', at: 6 }]

describe('the list of what was not taken over', () => {
  it('says what it was, why it was refused, and opens the order as a draft', async () => {
    const { box, rows } = await open('en', () => [sale()])
    expect(text()).toContain('Not taken over: 1.'); await click('Look')
    for (const part of ['Every sale needs a phone number', 'S0901', 'Lan', '2 × Cup', '25.00', 'Typed ']) expect(text()).toContain(part)
    for (const part of ['Something', 'Not there any more', 'Another part']) expect(text()).not.toContain(part)
    await click('Open as a draft')
    expect(box.one('order', 'off1')).toMatchObject({ state: 'draft', who: 'Lan', steps: [], lines: [{ words: 'Cup', count: 2 }] }); expect(location.hash).toContain('off1'); await act(async () => { await box.settled(); await unsentOf(box)!.quiet() }); expect(rows).toEqual([]); expect(text()).not.toContain('Not taken over')
  })
  it('says that the draft of a paid order leaves the money out', async () => {
    const { box } = await open('en', () => [[...sale(), { id: 'c3', of: 'payment', item: 'pay1', was: null, now: { id: 'pay1', dir: 'in', way: 'transfer', for: 'rest', amount: 2500, currency: 'GBP', order: 'off1', by: 'ines', at: 6 } as never, by: 'ines', at: 6 }]])
    await click('Look'); for (const part of ['Payment', 'A draft has no payment in it']) expect(text()).toContain(part); expect(text()).not.toContain('Something')
    await click('Open as a draft'); expect(box.one('order', 'off1')).toMatchObject({ state: 'draft' }); expect(box.one('payment', 'pay1')).toBeUndefined()
  })
  it('throws away only after a second look', async () => {
    const { box, rows } = await open('en', () => [sale()])
    await click('Look'); await click('Throw away'); expect(rows).toHaveLength(1)
    await click('Throw away for good?'); expect(rows).toEqual([]); expect(box.one('order', 'off1')).toBeUndefined(); expect(text()).not.toContain('Not taken over')
  })
  it('shows an edit beside what stands there now, with a way to the thing itself, in Vietnamese', async () => {
    const { box } = await open('vi', (box) => { const was = box.all('order').find((one) => one.who)!; return [[{ id: 'c2', of: 'order', item: was.id, was: { note: was.note } as never, now: { note: 'Giao sáng thứ Hai' } as never, by: 'ines', at: 5 }]] })
    expect(text()).toContain('Chưa được ghi nhận: 1.'); await click('Xem')
    for (const part of ['Giao sáng thứ Hai', 'Ghi chú', 'Hiện tại', 'Thử lại', 'Bỏ đi']) expect(text()).toContain(part)
    expect(button('Mở ra')?.getAttribute('href')).toContain(box.all('order').find((one) => one.who)!.id); expect(text()).not.toContain('Mở thành bản nháp')
  })
})
