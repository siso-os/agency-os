// One's debt to us set off against ours to another, from the screens: both sides before and after, another owner's yes, and back again.
import './in-a-page.ts'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Bill, Buy, Payment } from '../workspace/src/base/model.ts'
import { asksFor } from '../workspace/src/asks.ts'
import { customersAsks } from '../workspace/src/customers/asks.ts'
import { Three } from '../workspace/src/customers/tri-offset-sheet.tsx'
import { triParties } from '../workspace/src/customers/tri-offset.ts'
import { mayTogether, queueOf } from '../workspace/src/yes/queue.ts'
import { deskOf, draw, shop } from './money-screens-kit.ts'
import { secondYes } from './second-yes.ts'
import { came, edit, shutAll } from './workspace-ways-kit.ts'

const DOOR = '/api/modules/customers/tri-offset'
let shut: (() => void)[] = []
afterEach(async () => { for (const one of shut) one(); shut = []; await shutAll() })
async function debts() {
  const made = await shop(), { os, currency, table } = made
  for (const [id, name] of [['custA', 'Alpha Dealer'], ['supC', 'Gamma Maker']] as const) os.box.put('row', { id, table: table.id, order: 1, by: 'ann', at: 1, made: 1, values: { name } })
  await made.lay(made.order('oA', 8000, { row: 'custA', who: 'Alpha Dealer', by: 'ann', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: 1 }], lines: [{ id: 'l', words: 'Batch', count: 1, price: 8000, tax: '0' }] }))
  os.box.put('bill', { id: 'inv', number: 'I-1', way: 'in', order: 'oA', who: 'Alpha Dealer', row: 'custA', currency, tax: '0', state: 'sent', sent: '2026-12-01', due: '2026-12-10', lines: [{ id: 'l', words: 'Batch', count: 1, price: 8000, tax: '0' }], by: 'ann', at: 1 })
  os.box.put('buy', { id: 'bC', number: 'P-1', from: 'supC', who: 'Gamma Maker', state: 'in', day: '2026-12-01', currency, lines: [{ id: 'b1', stock: 'item1', words: 'Supply', count: 1, price: 9000 }], steps: [{ to: 'in', by: 'ann', at: 1 }], by: 'ann', at: 1 } satisfies Buy)
  await os.box.settled()
  return { ...made, owed: () => { const { owing, owed } = triParties(os.box, currency); return [owing.find((one) => one.row === 'custA')?.cents ?? 0, owed.find((one) => one.row === 'supC')?.cents ?? 0] } }
}
const screen = async (made: Awaited<ReturnType<typeof debts>>, who: 'ann' | 'olga' | 'bob', write = true) => {
  const desk = await deskOf(made.os, made[who]), page = await draw(desk.box, () => createElement(Three, { row: 'custA', write })); shut.push(page.shut, desk.shut)
  return { ...desk, page }
}

describe('a set-off between three', () => {
  it('is asked for by one, agreed to by another owner, brings both debts and the invoice down, and comes back', async () => {
    const made = await debts(); expect(made.owed()).toEqual([8000, 9000])
    const { page, asked } = await screen(made, 'ann'); await page.until(() => page.text().includes('Whom we owe'), 'the form')
    // The customer whose page it is stands there already; the other side is picked.
    expect((page.field('Who owes us') as HTMLInputElement).value).toContain('Alpha Dealer')
    const pick = page.field('Whom we owe') as HTMLInputElement; pick.focus(); await page.fill('Whom we owe', 'Gamma'); await page.until(() => document.querySelector('[role="option"]'), 'the choice')
    const { act } = await import('react'); await act(async () => { (document.querySelector('[role="option"]') as HTMLElement).click() })
    await page.until(() => page.text().includes('We owe Gamma Maker'), 'both sides')
    expect(page.text()).toMatch(/Alpha Dealer owes us\s*Now.*80.*After.*0/); await page.fill('Why', 'Memo of all three')
    await page.press('Ask for a yes', 2); await page.until(() => made.os.box.all('triOffset').length, 'the paper')
    expect(asked.filter((one) => one.path === DOOR && one.method === 'POST')).toHaveLength(1)
    const one = made.os.box.all('triOffset')[0]!; expect(one).toMatchObject({ customerName: 'Alpha Dealer', supplierName: 'Gamma Maker', cents: 8000, state: 'asks', by: 'ann' }); expect(made.owed(), 'nothing moves before the yes').toEqual([8000, 9000])
    expect((await made.ann.say('POST', DOOR, asked.find((each) => each.path === DOOR && each.method === 'POST')!.body)).status).toBe(200); expect(made.os.box.all('triOffset')).toHaveLength(1)
    page.shut(); shut = []

    const mine = await deskOf(made.os, made.ann); expect(customersAsks(mine.box, 'en').filter((ask) => ask.id.startsWith('three ')), 'never whoever asked').toEqual([]); mine.shut()
    const owner = await deskOf(made.os, made.olga), ask = customersAsks(owner.box, 'en').find((each) => each.id === `three ${one.id}`)!
    expect(ask.facts!.slice(0, 2).map(([name, value]) => `${name}: ${value}`).join(' | ')).toMatch(/Alpha Dealer owes us: .*80.* → .*0.* \| We owe Gamma Maker: .*90.* → .*10/)
    expect(mayTogether(queueOf(owner.box, [{ ...ask, of: 'customers' }], 'en', Date.now()).mine[0]!)).toBe(false)
    await ask.yes!.run(); await expect(Promise.resolve(ask.yes!.run())).rejects.toThrow('This was answered already.'); owner.shut()
    expect(made.os.box.one('triOffset', one.id)).toMatchObject({ state: 'done' }); expect(made.owed()).toEqual([0, 1000]); expect(made.os.box.one('bill', 'inv')!.state).toBe('paid')

    // Money that goes back waits for a person who neither asks for it nor booked it. Then both debts are back.
    made.os.box.put('person', { ...made.os.box.one('person', 'olga')!, id: 'pia', name: 'Pia', email: 'pia@team.test' }); await made.os.box.settled()
    const again = await screen(made, 'ann'); await again.page.press('Undo it'); await again.page.fill('Why it is undone', 'The memo was withdrawn'); await again.page.press('Undo it', 2)
    await again.page.until(() => again.page.text().includes('Waiting: '), 'the question'); expect(again.asked.filter((each) => each.path === DOOR && each.body?.action === 'undo')).toHaveLength(1)
    expect(made.os.box.one('triOffset', one.id)!.state, 'nothing moves before the yes').toBe('done'); expect(made.owed()).toEqual([0, 1000])
    // It says what it is, to whoever asked and to whoever is asked: no money is given back to anybody, and it is not asked for twice.
    again.page.shut(); again.shut(); shut = []; const later = await screen(made, 'ann'); await later.page.until(() => later.page.text().includes('Undo the set-off Alpha Dealer ↔ Gamma Maker Waits for '), 'what waits'); expect(later.page.text()).toMatch(/Waits for .*Pia/); expect(later.page.button('Undo it')).toBeUndefined()
    const third = await deskOf(made.os, await came(made.os, 'pia')), asks = asksFor('en').yes!(third.box); expect(asks.map((each) => [each.title, each.line])).toEqual([['Undo the set-off Alpha Dealer ↔ Gamma Maker', 'The memo was withdrawn']]); third.shut()
    await expect(secondYes(made.os, 'olga'), 'not whoever booked it').rejects.toThrow(); await secondYes(made.os, 'pia')
    expect(made.os.box.one('triOffset', one.id)!.state).toBe('undone'); expect(made.owed()).toEqual([8000, 9000]); expect(made.os.box.one('bill', 'inv')!.state).toBe('sent')
  }, 90_000)

  it('refuses more than the smaller debt, a yes from whoever asked, and a yes after a debt went down', async () => {
    const made = await debts(), ask = { action: 'propose', id: 'w1', customerRow: 'custA', supplierRow: 'supC', cents: 8000, currency: made.currency, why: 'Memo' }
    expect(await made.ann.say('POST', DOOR, { ...ask, cents: 8001 })).toMatchObject({ status: 422, why: 'exceeds' }); expect((await made.ann.say('POST', DOOR, ask)).status).toBe(200)
    expect(await made.ann.say('POST', DOOR, { action: 'decide', id: 'w1', approved: true })).toMatchObject({ status: 403, why: 'self' })
    expect((await made.gus.say('GET', DOOR)).status).toBe(404); expect((await made.gus.say('POST', DOOR, ask)).status).toBe(404)
    made.os.box.put('payment', { id: 'p', dir: 'in', way: 'transfer', for: 'part', amount: 1000, currency: made.currency, order: 'oA', by: 'ann', at: Date.now() }); await made.os.box.settled()
    const { page } = await screen(made, 'olga'); await page.press('Yes'); await page.until(() => page.text().includes('One of the two debts has gone down since it was asked.'), 'the refusal')
    expect(page.text()).not.toContain('Set off. Both debts are down.'); expect(made.os.box.one('triOffset', 'w1')!.state).toBe('asks'); expect(made.owed()).toEqual([7000, 9000])
    // Whoever asked takes it back.
    expect((await made.ann.say('POST', DOOR, { action: 'decide', id: 'w1', approved: false })).status).toBe(200); expect(made.os.box.one('triOffset', 'w1')!.state).toBe('no')
  }, 90_000)

  it('is not said to be done by hand, without what it writes', async () => {
    const made = await debts(); await made.ann.say('POST', DOOR, { action: 'propose', id: 'w2', customerRow: 'custA', supplierRow: 'supC', cents: 500, currency: made.currency, why: 'Memo' })
    const was = made.os.box.one('triOffset', 'w2')!; expect((await made.olga.put(edit('triOffset', was, { ...was, state: 'done', steps: [...was.steps, { to: 'done', by: 'olga', at: 1 }] }))).status).not.toBe(200); expect(made.owed()).toEqual([8000, 9000])
    // Nor undone by hand, and money really given back is not let through beside one that is.
    expect((await made.olga.say('POST', DOOR, { action: 'decide', id: 'w2', approved: true })).status).toBe(200); const done = made.os.box.one('triOffset', 'w2')!, undone = edit('triOffset', done, { ...done, state: 'undone', steps: [...done.steps, { to: 'undone', by: 'olga', at: 2, why: 'By hand' }] })
    expect((await made.olga.put(undone)).status).not.toBe(200)
    const back = await made.olga.put(edit('payment', null, { id: 'out', dir: 'back', way: 'cash', for: 'part', amount: 500, currency: made.currency, order: 'oA', by: 'olga', at: Date.now(), why: 'Cash out' }), undone); expect(back.status).not.toBe(200)
    expect(made.os.box.one('payment', 'out')).toBeUndefined(); expect(made.owed()).toEqual([7500, 8500])
  }, 90_000)

  it('is not said to be done beside a paper that is not paid, or names what is not that supplier\'s', async () => {
    const made = await debts(), { box } = made.os, at = Date.now(), today = '2026-12-20'
    box.put('buy', { ...box.one('buy', 'bC')!, id: 'other', number: 'P-2', from: 'custA', who: 'Alpha Dealer' }); await box.settled(); await made.ann.say('POST', DOOR, { action: 'propose', id: 'w3', customerRow: 'custA', supplierRow: 'supC', cents: 500, currency: made.currency, why: 'Memo' })
    const was = box.one('triOffset', 'w3')!, pay = { id: 'pw', order: 'oA', dir: 'in', way: 'other', instead: 'three', for: 'part', amount: 500, currency: made.currency, on: today, by: 'olga', at } as Payment, line = { id: 'l1', words: 'P-1', count: 1, price: 500, buy: 'bC' }
    const paper = (more: Partial<Bill>): Bill => ({ id: 'bw', number: '', way: 'out', who: 'Gamma Maker', row: 'supC', currency: made.currency, tax: '0', state: 'paid', instead: 'three', sent: today, due: today, paid: today, lines: [line], yes: { by: 'olga', at }, by: 'olga', at, ...more })
    const done = (more: Partial<Bill>) => made.olga.put(edit('payment', null, pay), edit('bill', null, paper(more)), edit('triOffset', was, { ...was, state: 'done', settled: { payments: ['pw'], bill: 'bw' }, steps: [...was.steps, { to: 'done', by: 'olga', at }] }))
    for (const more of [{ state: 'sent', paid: undefined }, { lines: [{ ...line, buy: 'other' }] }, { lines: [{ ...line, buy: 'nowhere' }] }, { lines: [{ id: 'l1', words: 'Tea', count: 1, price: 500 }] }, { lines: [{ ...line, price: 250 }, { ...line, id: 'l2', price: 250 }] }] as Partial<Bill>[]) { expect((await done(more)).status, JSON.stringify(more)).not.toBe(200); expect(box.one('triOffset', 'w3')!.state).toBe('asks') }
    expect((await done({})).status, 'and as the door writes it, it stands').toBe(200); expect(box.one('triOffset', 'w3')!.state).toBe('done'); expect(made.owed()).toEqual([7500, 8500])
  }, 90_000)

  it('offers a seller only what they may see', async () => {
    const made = await debts(), all = await made.bob.say<{ owing: { row: string }[]; owed: { row: string }[] }>('GET', DOOR); expect(all.status).toBe(200)
    const seen = (await deskOf(made.os, made.bob)); expect(all.owed.length > 0).toBe(seen.box.all('buy').length > 0); expect(all.owing.length > 0).toBe(seen.box.all('order').length > 0); seen.shut()
  }, 90_000)
})
