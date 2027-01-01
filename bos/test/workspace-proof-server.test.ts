// The same money asked for twice at the same moment, through every door there is, on the real server: it moves once. And several payments in one go: all of them, or none.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { book, bringIn, waiting } from '../workspace/src/bank/books.ts'
import { whole } from '../workspace/src/bank/sheet.ts'
import { Box } from '../workspace/src/base/box.ts'
import { Twice, newId, type Bill, type Change, type Held, type Kind, type Kinds, type Order, type Payment, type Person, type Source } from '../workspace/src/base/model.ts'
import { writeDown } from '../workspace/src/cash/acts.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { pay } from '../workspace/src/order-rules/acts.ts'
import { payParts } from '../workspace/src/proof/parts.ts'
import { oneMore } from '../workspace/src/proof/twice.ts'
import { move } from '../workspace/src/profit/moves.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { moveCash, sell } from '../workspace/src/till/acts.ts'
import { inDays } from '../workspace/src/money/sums.ts'

const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const base = { by: 'ann', at: 1 }, PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const bill = (id: string, cents: number, more: Partial<Bill> = {}): Bill => ({ ...base, id, way: 'in', number: id, who: 'Rosa Weber', lines: [{ id: 'l', words: 'Work', count: 1, price: cents }], tax: '0', currency: 'EUR', sent: '2026-03-01', due: '2026-03-15', state: 'sent', ...more })
const order = (id: string, cents: number): Order => ({ ...base, id, number: id, who: 'Rosa Weber', lines: [{ id: 'l', words: 'A chair', count: 1, price: cents, tax: '0' }], currency: 'EUR', state: 'confirmed', steps: [{ id: 's', to: 'confirmed', ...base }] })
async function open(more: Partial<Held> = {}) {
  const data = mkdtempSync(join(tmpdir(), 'os-proof-')); folders.push(data)
  const os = await serve({ hands, keep: sqliteKeep(data), first: (): Held => {
    const held = bare({ name: 'Team', currency: 'EUR', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
    return { ...held, house: held.house!.map((one) => ({ ...one, payto: 'cash' as const })), person: [...held.person!, PERSON('zoe', { access: 'owner' }), PERSON('bot', { agent: true, boss: 'ann', may: { money: 'alone' } as never })], account: [{ ...base, id: 'main', name: 'Current', currency: 'EUR' }], bill: [bill('INV-1', 5000), bill('INV-2', 9000)], order: [order('O-1', 6000)], drawer: [{ ...base, id: 'till', till: 'Till 1', currency: 'EUR', float: 10000, moves: [] }], ...more } as Held
  } }); opened.push(os)
  return os
}
interface Window { box: Box; post: (changes: Change[]) => Promise<{ status: number; why?: string; again?: { of: string; id: string } }> }
/** One window of somebody's browser. Two of them are two that know nothing of each other. */
async function windowOf(os: Served, who = 'ann'): Promise<Window> {
  const link = (await os.link(who)).split('/').at(-1), door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1'), cookie = door.headers.get('set-cookie')!.split(';')[0]!
  const post: Window['post'] = async (changes) => { const said = await os.fetch(new Request(`${AT}/api/changes`, { method: 'POST', headers: { cookie, origin: AT }, body: JSON.stringify({ changes }) }), '10.0.0.1'); return { ...(await said.json() as object), status: said.status } }
  const { held } = await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie } }), '10.0.0.1')).json() as { held: Held }
  const box = new Box({ rules: true, read: async () => held, write: async (changes: Change[]) => { const said = await post(changes); if (said.again) throw new Twice(said.why ?? '', said.again as never); if (said.status !== 200) throw new Error(`${said.status} ${said.why ?? ''}`) } } as Source, held)
  box.me = who; return { box, post }
}
const edit = <K extends Kind>(of: K, now: Kinds[K], was: Kinds[K] | null = null): Change => ({ id: newId(), of, item: now.id, was, now, by: 'ann', at: Date.now() })
const paid = (part: Partial<Payment> = {}): Payment => ({ id: newId(), dir: 'in', way: 'transfer', for: 'part', amount: 2000, currency: 'EUR', bill: 'INV-1', by: 'ann', at: Date.now(), ...part })
const agentOf = async (os: Served) => {
  const link = (await os.link('ann')).split('/').at(-1), door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1'), cookie = door.headers.get('set-cookie')!.split(';')[0]!
  const { key } = await (await os.fetch(new Request(`${AT}/api/keys`, { method: 'POST', headers: { cookie, origin: AT }, body: JSON.stringify({ agent: 'bot', name: 'x' }) }), '10.0.0.1')).json() as { key: string }
  return async (name: string, given: object) => { const said = await (await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }) }), '10.0.0.2')).json() as { result: { content: { text: string }[]; isError?: boolean } }; return { wrong: !!said.result.isError, text: said.result.content[0]!.text } }
}
/** Two windows open, one after the other: a new link ends the one before it. */
const twoOf = async (os: Served, who?: string): Promise<Window[]> => [await windowOf(os, who), await windowOf(os, who)]
const both = <T>(run: () => Promise<T>) => Promise.all([run(), run()])

describe('asked twice at the same moment', () => {
  it('a page: the same request is the same answer, whether the edit or only the payment is the same', async () => {
    const os = await open(), { post } = await windowOf(os), one = paid(), step = [edit('payment', one)]
    expect((await both(() => post(step))).map((said) => said.status)).toEqual([200, 200])
    expect((await both(() => post([edit('payment', one)]))).map((said) => said.status)).toEqual([200, 200])
    expect(os.box.all('payment')).toHaveLength(1)
  })
  it('a page: the same key with something else in it is refused, and what is there stays', async () => {
    const os = await open(), { post } = await windowOf(os), one = paid(), [change] = [edit('payment', one)]
    await post([change!])
    for (const other of [{ ...change!, now: { ...one, amount: 1999 } }, edit('payment', { ...one, amount: 1999 }), edit('payment', { ...one, way: 'cash' }), edit('payment', { ...one, bill: 'INV-2' })]) expect((await post([other as Change])).status).toBe(409)
    expect(os.box.all('payment')).toMatchObject([{ amount: 2000, bill: 'INV-1', way: 'transfer' }])
  })
  it('two pages: without the same key the second is asked whether it is another one, and is told which one stands there', async () => {
    const os = await open(), [one, two] = await twoOf(os), some = [paid(), paid()], said = await Promise.all([one!.post([edit('payment', some[0]!)]), two!.post([edit('payment', some[1]!)])])
    expect(said.map((each) => each.status).sort()).toEqual([200, 409]); expect(os.box.all('payment')).toHaveLength(1)
    const no = said.find((each) => each.status === 409)!; expect(no.again).toEqual({ of: 'payment', id: os.box.all('payment')[0]!.id }); expect(no.why).toContain('Rosa Weber')
    const late = [edit('payment', some.find((each) => !os.box.one('payment', each.id))!)], more = oneMore(os.box, late)
    expect((await both(() => one!.post(more))).map((each) => each.status)).toEqual([200, 200]); expect(os.box.all('payment')).toHaveLength(2)
  })
  it('confirming "it is another one" works when an order or bill is created together with its payment', async () => {
    const os = await open(), { post } = await windowOf(os)
    const o1 = order('O-PAIR-1', 3500), p1 = paid({ order: o1.id, bill: undefined, amount: 3500 })
    expect((await post([edit('order', o1), edit('payment', p1)])).status).toBe(200)
    const o2 = order('O-PAIR-2', 3500), p2 = paid({ order: o2.id, bill: undefined, amount: 3500 }), step2 = [edit('order', o2), edit('payment', p2)]
    const dup = await post(step2)
    expect(dup.status).toBe(409); expect(dup.again).toEqual({ of: 'payment', id: p1.id })
    const confirmed = oneMore(os.box, step2)
    expect((await post(confirmed)).status).toBe(200)
    expect(os.box.one('order', o2.id)).toBeDefined()
    expect(os.box.one('payment', p2.id)?.again).toBe(p1.id)
    // Same when a bill and its payment are created together in one step.
    const b1 = bill('B-PAIR-1', 4200), bp1 = paid({ bill: b1.id, amount: 4200 })
    expect((await post([edit('bill', b1), edit('payment', bp1)])).status).toBe(200)
    const b2 = bill('B-PAIR-2', 4200), bp2 = paid({ bill: b2.id, amount: 4200 }), bStep2 = [edit('bill', b2), edit('payment', bp2)]
    const bDup = await post(bStep2)
    expect(bDup.status).toBe(409); expect(bDup.again).toEqual({ of: 'payment', id: bp1.id })
    expect((await post(oneMore(os.box, bStep2))).status).toBe(200)
    expect(os.box.one('bill', b2.id)).toBeDefined()
    expect(os.box.one('payment', bp2.id)?.again).toBe(bp1.id)
  })
  it('the button of a page, pressed in two windows: one payment, and the other window takes its own back', async () => {
    const os = await open(), windows = await twoOf(os); for (const { box } of windows) pay(box, { bill: 'INV-1', way: 'card', amount: 5000 })
    const said = await Promise.all(windows.map(({ box }) => box.settled())); expect(said.map((one) => one.state).sort()).toEqual(['refused', 'saved'])
    expect(said.find((one) => one.state === 'refused')).toMatchObject({ again: { first: { of: 'payment' } } }); expect(os.box.all('payment')).toHaveLength(1); expect(os.box.one('bill', 'INV-1')!.state).toBe('paid')
    expect(windows.map(({ box }) => box.all('payment').length).sort()).toEqual([0, 1])
  })
  it('a till that was offline: the sale it kept arrives twice and is there once', async () => {
    const os = await open(), { box, post } = await windowOf(os), basket = { id: newId(), lines: [{ id: 'l', words: 'Soap', count: 1, price: 450, tax: '0' }], who: 'Rosa Weber' }
    let step: Change[] = []; box.heed((one) => { step = one }, true)
    expect(typeof sell(box, basket, [{ way: 'cash', amount: 450 }], box.one('drawer', 'till')!)).toBe('object')
    expect((await both(() => post(step))).map((said) => said.status)).toEqual([200, 200]); await box.settled()
    expect(os.box.all('payment')).toHaveLength(1); expect(os.box.all('order').filter((one) => one.id === basket.id)).toHaveLength(1)
    const other = step.map((one) => (one.of === 'payment' ? { ...one, now: { ...(one.now as Payment), amount: 400 } } : one))
    expect((await post(other)).status).toBe(409); expect(os.box.all('payment')[0]!.amount).toBe(450)
  })
  it('the drawer, the cash book and money between places: two windows, one move', async () => {
    const os = await open(), windows = await twoOf(os), today = inDays(0)
    for (const { box } of windows) moveCash(box, 'till', 'out', 700, 'Milk'); await Promise.all(windows.map(({ box }) => box.settled())); expect(os.box.one('drawer', 'till')!.moves).toHaveLength(1)
    for (const { box } of windows) writeDown(box, { dir: 'out', cents: 1200, where: 'cash', day: today, heap: 'Office', words: 'Paper' }); await Promise.all(windows.map(({ box }) => box.settled())); expect(os.box.all('bill').filter((one) => one.heap === 'Office')).toHaveLength(1)
    for (const { box } of windows) move(box, { from: 'cash', to: 'main', cents: 3000, day: today }, today); await Promise.all(windows.map(({ box }) => box.settled())); expect(os.box.all('transfer')).toHaveLength(1)
  })
  it('an agent: the same name for the same thing answers twice and does it once; for something else it is refused; without a name it is asked', async () => {
    const os = await open(), call = await agentOf(os), given = { way: 'we_were_sent', who: 'Paint shop', state: 'sent', lines: [{ words: 'Paint', price: 80 }] }, count = () => os.box.all('bill').filter((one) => one.who === 'Paint shop').length
    const said = await both(() => call('bill', { ...given, once: 'paint-1' })); expect(said.map((one) => one.wrong), said.map((one) => one.text).join('\n')).toEqual([false, false]); expect(count()).toBe(1)
    const other = await call('bill', { ...given, lines: [{ words: 'Paint', price: 90 }], once: 'paint-1' }); expect(other.wrong).toBe(true); expect(count()).toBe(1)
    const nameless = await call('bill', given); expect(nameless.wrong).toBe(true); expect(nameless.text).toMatch(/\[NAME_\w{4}\]/); expect(nameless.text).not.toContain('Paint shop'); expect(count()).toBe(1)
    expect((await call('bill', { ...given, once: 'paint-2' })).wrong).toBe(false); expect(count()).toBe(2)
  })
  it('a line of the bank: the file brought in twice and the line booked in two windows is one payment', async () => {
    const os = await open(), { box } = await windowOf(os), lines = { format: 'csv' as const, currency: 'EUR', left: [], lines: [{ on: '2026-03-10', cents: 5000, words: 'ROSA WEBER INV-1' }] }
    bringIn(box, box.one('account', 'main')!, whole(lines), 'a.csv'); await box.settled()
    const windows = await twoOf(os, 'zoe'); expect(bringIn(windows[0]!.box, os.box.one('account', 'main')!, whole(lines), 'b.csv').fresh).toHaveLength(0)
    for (const { box: mine } of windows) { const [asked] = waiting(mine); expect(book(mine, asked!.entry, asked!.guesses[0]!.acts)).toBeUndefined() }
    await Promise.all(windows.map((one) => one.box.settled())); expect(os.box.all('entry')).toHaveLength(1); expect(os.box.all('payment')).toMatchObject([{ amount: 5000, key: `bank/${os.box.all('entry')[0]!.id}` }])
  })
  it('more than is owed is refused unless whoever takes it says that they know', async () => {
    const os = await open(), { post } = await windowOf(os); await post([edit('payment', paid({ amount: 4000 }))])
    expect((await post([edit('payment', paid({ amount: 3000 }))])).status).toBe(403); expect((await post([edit('payment', paid({ amount: 3000, over: true }))])).status).toBe(200)
  })
})

describe('paid in parts', () => {
  const parts = () => [{ id: newId(), way: 'transfer' as const, amount: 3000, on: '2026-03-05' }, { id: newId(), way: 'card' as const, amount: 4000, on: '2026-03-06' }, { id: newId(), way: 'cash' as const, amount: 2000, on: '2026-03-06' }]
  it('sent twice at the same moment they are there once, each with its way and day, and the invoice is paid', async () => {
    const os = await open(), windows = await twoOf(os), some = parts(); for (const { box } of windows) expect(payParts(box, { bill: 'INV-2', parts: some, owes: 9000 })).toHaveLength(3)
    expect((await Promise.all(windows.map(({ box }) => box.settled()))).map((one) => one.state)).toEqual(['saved', 'saved'])
    // By id: the server's list has no order of writing.
    expect(os.box.all('payment')).toHaveLength(3); expect(some.map(({ id }) => os.box.one('payment', id))).toMatchObject(some.map(({ way, amount, on }) => ({ way, amount, on }))); expect(os.box.one('bill', 'INV-2')).toMatchObject({ state: 'paid', paid: '2026-03-06' })
  })
  it('two windows with parts of their own: one of them is asked again, and nothing of it is written', async () => {
    const os = await open(), windows = await twoOf(os); for (const { box } of windows) payParts(box, { bill: 'INV-2', parts: parts(), owes: 9000 })
    expect((await Promise.all(windows.map(({ box }) => box.settled()))).map((one) => one.state).sort()).toEqual(['refused', 'saved']); expect(os.box.all('payment')).toHaveLength(3)
  })
  it('one wrong part and none is written: not on the page, and not when the page is left out', async () => {
    const os = await open(), { box, post } = await windowOf(os), [one, two] = parts(), later = { id: newId(), way: 'card' as const, amount: 9000, on: '2026-03-06' }
    expect(payParts(box, { bill: 'INV-2', parts: [one!, two!, later], owes: 9000 })).toEqual({ at: 2, stop: 'over' }); expect(payParts(box, { bill: 'INV-2', parts: [one!, { ...two!, on: '2099-01-01' }], owes: 9000 })).toEqual({ at: 1, stop: 'day' }); expect(payParts(box, { bill: 'INV-2', parts: [one!, { ...two!, amount: 0 }], owes: 9000 })).toEqual({ at: 1, stop: 'amount' })
    const raw = [one!, two!, later].map(({ id, way, amount, on }) => edit('payment', paid({ id, way, amount, on, bill: 'INV-2' })))
    expect((await both(() => post(raw))).map((said) => said.status)).toEqual([403, 403]); expect(os.box.all('payment')).toHaveLength(0)
  })
  it('an invoice is not called paid while its payments come to less', async () => {
    const os = await open(), { post } = await windowOf(os); await post([edit('payment', paid({ bill: 'INV-2', amount: 1000 }))]); const was = os.box.one('bill', 'INV-2')!
    expect((await post([edit('bill', { ...was, state: 'paid', paid: '2026-03-06' }, was)])).status).toBe(403)
  })
})
