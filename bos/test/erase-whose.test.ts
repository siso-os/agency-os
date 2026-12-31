// origin: siso build. Whose a thing is when somebody is erased (server/forget.ts): what is theirs goes, what is somebody else's stays, and nobody sees more
// afterwards than before. Every case runs on the real server with a made-up shop.
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, JournalEntry } from '../workspace/src/base/model.ts'
import { collection } from '../workspace/src/deliver/collection.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'
import { sharesOf } from '../workspace/src/pay/run.ts'
import { HISTORY } from '../workspace/src/server/erase-links.ts'
import { Box } from '../workspace/src/base/box.ts'
import { statementSheet } from '../workspace/src/debts/statement.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { sheetOf } from '../workspace/src/books/sheet.ts'
import { join as joinPages } from '../workspace/src/customers/join.ts'
import { owedOf } from '../workspace/src/order-rules/pay.ts'
import { expectedIn } from '../workspace/src/till/drawer.ts'
import { salesOf } from '../workspace/src/order-rules/sales.ts'
import { bookOf, readableBook } from '../workspace/src/order-rules/book.ts'
import { itemsOf } from '../workspace/src/stock/shelf.ts'
import { costNow } from '../workspace/src/stock/goods.ts'
import { sumOf as purchase } from '../workspace/src/buying/sums.ts'

// The copy is the real one. What stands in here happens after it was made and before the backup is said to be there.
const meanwhile: (() => Promise<unknown>)[] = []
vi.mock('../workspace/src/server/gentle-copy.ts', async (real) => { const { gentleCopy } = await real<typeof import('../workspace/src/server/gentle-copy.ts')>(); return { gentleCopy: async (from: string, to: string) => { await gentleCopy(from, to); await meanwhile.shift()?.() } } })

const place = mkdtempSync(join(tmpdir(), 'erase-whose-')), NAME = 'Zenobia Quill', PHONE = '0912 345 678', MAIL = 'zenobia@quill.test', T = Date.now() - 1e7
afterAll(() => { rmSync(place, { recursive: true, force: true }) })
type Any = Record<string, any>
const order = (id: string, more: object = {}) => ({ id, number: id.toUpperCase(), who: 'A buyer', by: 'olga', state: 'confirmed', at: T, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Fan', count: 1, price: 1000 }], ...more })
const bill = (id: string, more: object = {}) => ({ ...order(id), way: 'out', state: 'sent', due: 1, ...more })
const person = (id: string, n: string, p: string, e = '', more: object = {}) => ({ id, table: 'people', by: 'olga', at: 1, made: 1, body: [], values: { n, p, e, ...more } })
const file = (id: string, of: string) => ({ id, name: 'scan.txt', folder: null, type: 'text/plain', by: 'olga', at: T, size: 4, of })
let shops = 0
async function shop(props: Any, table: object = {}, gated = false, secondOwner = gated) {
  const folder = join(place, `s${shops += 1}`), keep = sqliteKeep(folder), start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }) as Any
  const fields = [['n', 'Name', 'text'], ['p', 'Phone', 'phone'], ['e', 'Email', 'email'], ['addr', 'Address', 'text'], ['seller', 'Seller', 'person']].map(([id, name, type]) => ({ id, name, type }))
  const held: Any = { ...start, table: [...(start.table ?? []), { id: 'people', name: 'Customers', one: 'Customer', icon: 'Table2', order: 1, by: 'olga', at: 1, views: [], fields, ...table }],
    room: [...(start.room ?? []), { id: 'hall', name: 'Hall', kind: 'room', people: ['olga'], order: 9 }],
    role: [{ id: 'seller', name: 'Seller', by: 'olga', at: 1, opens: ['orders', 'money'], parts: { orders: { sees: 'own', add: true }, bills: { sees: 'own', add: true } }, tables: { people: { sees: 'own' } } }],
    person: [...start.person, ...['ann', 'bea'].map((id) => ({ ...start.person[0], id, name: id, access: 'member', roles: ['seller'] }))],
    row: [person('them', NAME, PHONE, MAIL), person('other', 'Brisa Flint', '0987 111 222', 'brisa@flint.test')], ...props }
  if (secondOwner) { held.person[1].access = 'owner'; delete held.person[1].roles }
  if (gated) held.gate = [{ id: 'g', on: 'row', table: 'people', does: 'gone', who: 'owner', two: true, by: 'olga', at: T }]
  if (props.buy) {
    fields.push({ id: 'terms', name: 'Days to pay', type: 'number' })
    held.table.push({ ...held.table.at(-1), id: 'goods', name: 'Goods', stock: { field: 'balance', cost: 'unitcost', moves: [] },
      fields: [{ id: 'n', name: 'Product', type: 'text' }, { id: 'balance', name: 'Balance', type: 'number' }, { id: 'unitcost', name: 'Cost', type: 'number' }] })
  }
  let n = 0; await keep.write(Object.entries(held).flatMap(([of, all]) => (all as Any[]).map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'olga', at: 1, was: null, now, whole: now }))) as unknown as Written[])
  const os = await serve({ keep, first: () => ({}) as Held, who: (one) => one.headers.get('x-user') ?? 'olga' }); await keep.big!.ready()
  const ask = async (path: string, body?: object, who = 'olga') => { const answer = await os.fetch(new Request(`http://erase.test/api${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', origin: 'http://erase.test', 'x-user': who }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: answer.status, said: await answer.json() as Any } }
  return { keep, folder, ask, os, close: () => os.close(), held: async () => (await keep.all()).held as unknown as Record<string, Any[]>,
    save: (of: string, item: string, was: object | null, now: object | null) => ask('/changes', { changes: [{ id: `e${n += 1}`, of, item, was, now, by: 'olga', at: T + n }] }),
    /** As the window does it: it shows whom it is about, and says that again with the yes. */
    erase: async (whom: object = { of: 'row', id: 'them' }) => { const seen = (await ask(`/forget?${new URLSearchParams(whom as Record<string, string>)}`)).said; return ask('/forget', { ...whom, papers: seen.papers.length + seen.more, is: seen.is }) } }
}
const message = (id: string, words: string) => ({ id, room: 'hall', by: 'olga', at: T, words, marks: {} })
const ADDR = '728 Elm Quay', P = '0912345678', B = 'Brisa Flint', stamp = { by: 'olga', at: T }, currency = 'VND'
const rowA = () => person('them', NAME, P, MAIL, { addr: ADDR })
const rowB = () => person('other', B, '0987111222', 'brisa@flint.test')
const thread = (id = 'chat1', more = {}) => ({ id, wire: 'whatsapp', who: { name: NAME, phone: P }, row: 'them', state: 'open', at: T, made: T, read: {}, ...more })
function common(): Any {
  const paid = (id: string, order: string, amount: number, way = 'cash', dir = 'in') =>
    ({ id, order, amount, way, dir, for: 'part', currency, ...stamp, ...(dir === 'back' ? { why: NAME } : {}) })
  const sold = (id: string, more = {}) => order(id, { row: 'them', who: NAME, state: 'over',
    lines: [{ id: 'l', words: 'Fan', price: 1001, count: 1, stock: 'goods001', tax: '0' }], ...more })
  return {
    row: [rowA(), rowB(), { ...person('goods001', 'Fan', ''), table: 'goods', values: { n: 'Fan', balance: 8, unitcost: 337 } }],
    order: [sold('part01', { supplierBuys: ['buy001'], place: ADDR, note: [NAME, P, MAIL].join(' ') }), sold('split01'),
      sold('refund01', { back: [{ id: 'return01', ...stamp, lines: [{ line: 'l', count: 1 }], why: NAME }] }),
      sold('swap01'), sold('otherSale', { row: 'other', who: B })],
    payment: [paid('p01', 'part01', 201), paid('p02', 'split01', 451), paid('p03', 'split01', 550, 'card'),
      paid('p04', 'refund01', 1001), paid('p05', 'refund01', 1001, 'cash', 'back'), paid('p06', 'swap01', 301, 'other'),
      paid('p07', 'swap01', 700), paid('otherPay', 'otherSale', 600, 'transfer')],
    tradeIn: [{ id: 'tr01', order: 'swap01', row: 'them', who: NAME, kindName: 'Fan', description: 'Old fan for ' + NAME,
      cents: 301, currency, pickupAddress: ADDR, state: 'received', receivedBy: 'olga', receivedAt: T, ...stamp }],
    buy: [{ id: 'buy001', number: 'PO-01', who: 'Factory Three', order: 'part01', day: '2026-11-25', state: 'in',
      lines: [{ id: 'bl', stock: 'goods001', words: 'Fan', count: 1, price: 337 }], currency, steps: [], ...stamp }],
  }
}
const boxOf = (h: Any) => { const b = new Box({ read: async () => ({}), write: async () => {} }, h); b.me = 'olga'; return b }
function totals(h: Any) {
  const b = boxOf(h), sales = salesOf(b), debt = owedOf(b, currency, '2026-12-28'), stock = b.one('table', 'goods')!, pays = b.all('payment')
  const cash = Object.fromEntries(bookOf(pays, currency).balances)
  expect(Object.fromEntries(readableBook(pays, currency).balances)).toEqual(cash)
  return {
    cash, shares: sharesOf(b).map(x => [x.id, x.seller, x.cents]), drawer: b.all('drawer').map(x => [x.id, expectedIn(b, x)]),
    debt: [debt.total, debt.late, debt.soon, debt.who], byDebt: debt.pieces.map(x => [x.key, x.id, x.owes, x.due]),
    sales: sales.map(({ id, pot }) => [id, pot.worth, pot.paid, pot.owes, pot.spare]),
    stock: itemsOf(b, stock).map(x => [x.row.id, x.level, costNow(b, stock, x.row)! * x.level!]),
    purchases: b.all('buy').map(x => [x.id, purchase(x).all, x.order]), trade: b.all('tradeIn').map(x => [x.id, x.cents, x.state]),
  }
}
for (const unassigned of [false, true]) it(`a former seller does not get the orders and bills of a customer back when they are erased (${unassigned ? 'free ones are for all' : 'free ones are for nobody'})`, async () => {
  const it = await shop({ row: [person('them', NAME, PHONE, MAIL, { seller: ['bea'] })], order: [order('handed', { row: 'them', who: NAME, whose: 'ann' }), order('mine', { by: 'ann' })], bill: [bill('owed', { row: 'them', who: NAME, by: 'ann' }), bill('own', { by: 'ann' })] }, { assignment: { field: 'seller', unassigned } })
  const sees = async (who: string, kind: string) => (await it.ask(`/k/${kind}?limit=20`, undefined, who)).said.rows.map((one: Any) => one.id).sort()
  expect([await sees('ann', 'order'), await sees('ann', 'bill')]).toEqual([['mine'], ['own']])
  expect((await it.erase()).status).toBe(200)
  expect([await sees('ann', 'order'), await sees('ann', 'bill')]).toEqual([['mine'], ['own']])
  expect([await sees('olga', 'order'), await sees('olga', 'bill')]).toEqual([['handed', 'mine'], ['owed', 'own']])
  // Who sold it stays for whoever pays them, and nobody opens it again by hand.
  const handed = (await it.held()).order!.find((one) => one.id === 'handed')!; expect(handed.whose).toBe('ann')
  expect((await it.save('order', 'handed', {}, { unled: true })).said).toHaveProperty('why')
  await it.close()
})

it('a file that only hangs on their page, their talk or their order goes, and one that stands somewhere else stays', async () => {
  const it = await shop({ thread: [{ id: 'talk', way: 'whatsapp', who: { name: NAME, phone: PHONE }, row: 'them', state: 'open', at: T }], order: [order('theirs', { row: 'them', who: NAME }), order('others', { row: 'other' })],
    file: [file('f-page', 'row/them'), file('f-said', 'thread/talk'), file('f-sold', 'order/theirs'), file('f-shared', 'row/them'), file('f-else', 'order/others'), file('f-brisa', 'row/other')],
    message: [{ id: 'm', room: 'hall', by: 'olga', at: T, words: 'Look', files: [{ id: 'f-shared', name: 'scan.txt' }], marks: {} }] })
  for (const id of ['f-page', 'f-said', 'f-sold', 'f-shared', 'f-else', 'f-brisa']) await it.keep.putFile(id, { bytes: new Uint8Array(4), type: 'text/plain', by: 'olga' })
  expect((await it.erase()).said).toMatchObject({ files: 3 })
  expect((await it.held()).file!.map((one) => one.id).sort()).toEqual(['f-brisa', 'f-else', 'f-shared'])
  const left = []; for (const id of ['f-page', 'f-said', 'f-sold', 'f-shared', 'f-else', 'f-brisa']) if (await it.keep.file(id)) left.push(id)
  expect(left).toEqual(['f-shared', 'f-else', 'f-brisa']); await it.close()
})

it('a backup that began before an erase and ends after it is made again', async () => {
  const it = await shop({}), copy = async (name: string) => { const path = join(it.folder, name); await it.keep.backup(path); expect(existsSync(`${path}-journal`)).toBe(false); const base = new DatabaseSync(path, { readOnly: true }); try { return Number(base.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'row' AND id = 'them' AND json_extract(value, '$.values.p') IS NOT NULL").get()!.n) } finally { base.close() } }
  expect(await copy('before.db')).toBe(1)
  // Something else that was saved meanwhile is no reason to begin again.
  let made = 0; meanwhile.push(async () => { made += 1; expect((await it.save('message', 'm', null, { id: 'm', room: 'hall', by: 'olga', at: T, words: 'Hello', marks: {} })).status).toBe(200) }, async () => { made += 1 })
  expect(await copy('saved.db')).toBe(1); expect(made).toBe(1); meanwhile.length = 0
  meanwhile.push(async () => { expect((await it.erase()).status).toBe(200) }); expect(await copy('during.db')).toBe(0); expect(await copy('after.db')).toBe(0); await it.close()
})
it("a trade-in and a price allowed once: the customer's own lose who it was, everybody else's stay as they are", async () => {
  const both = (id: string, row: string, who: string) => ({ tradeIn: { id: `t-${id}`, order: `o-${id}`, row, who, pickupAddress: '12 Elm Row', kindName: 'Fan', state: 'received', by: 'olga', at: T }, priceException: { id: `p-${id}`, seller: 'ann', row, who, tier: 'gold', items: [], reason: 'Old friend', state: 'used', order: `o-${id}`, by: 'olga', at: T } })
  const mine = both('1', 'them', NAME), hers = both('2', 'other', 'Brisa Flint'), it = await shop({ order: [order('o-1', { row: 'them', who: NAME }), order('o-2', { row: 'other', who: 'Brisa Flint' })], tradeIn: [mine.tradeIn, hers.tradeIn], priceException: [mine.priceException, hers.priceException] })
  expect((await it.erase()).status).toBe(200); const { tradeIn, priceException } = await it.held()
  expect(tradeIn!.find((one) => one.id === 't-2')).toEqual(hers.tradeIn); expect(priceException!.find((one) => one.id === 'p-2')).toEqual(hers.priceException)
  expect(tradeIn!.find((one) => one.id === 't-1')).toMatchObject({ who: 'Erased customer', kindName: 'Fan' }); expect(JSON.stringify([tradeIn, priceException].map((all) => all![0]))).not.toMatch(/Zenobia|Elm Row/); await it.close()
})
it('a lower price that is still asked for goes with the order it was asked on', async () => {
  const asked = (id: string, order: string) => ({ id, seller: 'ann', tier: 'S-1', items: ['i1'], forOrder: order, asked: [{ line: 'l1', words: 'Fan', count: 1, price: 900, net: 900 }], reason: `${NAME} takes it today`, state: 'pending', by: 'ann', at: T })
  const it = await shop({ order: [order('o-1', { row: 'them', who: NAME }), order('o-2', { row: 'other', who: 'Brisa Flint' })], priceException: [asked('p-1', 'o-1'), asked('p-2', 'o-2')] })
  expect((await it.erase()).status).toBe(200); const { priceException } = await it.held(), one = (id: string) => priceException!.find((each) => each.id === id)!
  expect(JSON.stringify(one('p-1'))).not.toContain('Zenobia'); expect(one('p-1')).toMatchObject({ forOrder: 'o-1', asked: [{ words: 'Fan', net: 900 }] }); expect(one('p-2')).toEqual(asked('p-2', 'o-2')); await it.close()
})

it('transfer keeps the new receipt and cleans only the old side of the move', async () => {
  const a = await shop({ order: [order('move', { row: 'them', who: NAME, state: 'draft' })],
    remark: [{ id: 'old', on: { of: 'order', id: 'move' }, words: NAME, ...stamp }] })
  const next = { row: 'other', who: B, note: 'For Brisa only' }
  expect((await a.save('order', 'move', { row: 'them', who: NAME }, next)).status).toBe(200)
  const url = 'http://erase.test/api/files/receipt'
  expect((await a.os.fetch(new Request(url, { method: 'PUT', headers: { origin: 'http://erase.test', 'content-type': 'text/plain' }, body: 'scan' }))).status).toBe(200)
  expect((await a.save('file', 'receipt', null, file('receipt', 'order/move'))).status).toBe(200)
  const preview = (await a.ask('/forget?of=row&id=them')).said
  expect(preview.historyOnly).toBe(2)
  expect(preview.list).not.toContain('order/move')
  expect((await a.erase()).status).toBe(200)
  expect((await a.held()).order![0]).toMatchObject(next)
  expect(await (await a.os.fetch(new Request(url))).text()).toBe('scan')
  const history = JSON.stringify(await a.keep.about('order', 'move', 20))
  expect(history).not.toContain(NAME); expect(history).toContain(B)
  expect((await a.held()).remark![0]!.words).toBe(NAME)
  expect(JSON.stringify(await a.keep.about('remark', 'old', 20))).not.toContain(NAME)
  await a.close()
})

const approve = async (a: Awaited<ReturnType<typeof shop>>) => {
  const h = await a.held(), row = h.row!.find(r => r.id === 'them')!, deed = h.deed![0]!
  return a.ask('/changes', { changes: [row, deed].map((was, i) => ({ of: i ? 'deed' : 'row', item: was.id, id: 'approve' + i, was,
    now: i ? { ...deed, state: 'done', said: { by: 'ann', at: Date.now() } } : null, at: Date.now(), by: 'ann' })) }, 'ann')
}
it('second approval rolls back with a failed erase', async () => {
  const a = await shop({ thread: [thread()] }, {}, true)
  expect((await a.erase()).status).toBe(202)
  const before = await a.held()
  await a.keep.beside(run => run("CREATE TRIGGER stop BEFORE INSERT ON log WHEN new.kind='erased' BEGIN SELECT RAISE(ABORT,'stop'); END"))
  await approve(a).catch(() => undefined)
  expect(await a.held()).toMatchObject(before)
  await a.keep.beside(run => run('DROP TRIGGER stop'))
  expect((await approve(a)).status).toBe(200)
  expect((await a.held()).deed![0]).toMatchObject({ state: 'done' })
  expect(JSON.stringify(await a.keep.since(0, 500))).not.toContain(NAME)
  expect((await a.keep.checkLog()).ok).toBe(true); await a.close()
})

it('drawer, separate credits, terms, delivery, sales and stock balance', async () => {
  const h = common(), id = 'pay-' + P
  h.row[0].values.terms = 30; h.payment[0].id = id; h.payment.at(-1).amount = 1301
  h.order[0].placed = { pay: 'delivery', buyerFee: 101, phone: P, email: MAIL, to: ADDR }
  h.order[1].placed = { way: 'van', phone: P, pay: 'card', lang: 'en', thread: 'shopChat' }
  h.order[1].heard = 'radio'
  h.row[0].came = { first: { source: 'flyer' } }
  h.share = [{ id: 'cut', from: '2020-01-01', bps: 1000, allSources: true, sales: 50, owners: [{ source: 'radio', who: 'ann' }, { source: 'flyer', who: 'bea' }], ...stamp }]
  h.drawer = [{ id: 'd', float: 100, moves: [], closed: { outside: [id], count: 301 } }]
  const a = await shop(h), before = totals(await a.held())
  expect(before.shares.map(s => s[1])).toEqual(expect.arrayContaining(['ann', 'bea']))
  expect(before.drawer[0]![1]).toBe(301)
  for (const id of ['other', 'them']) {
    expect((await a.erase({ of: 'row', id })).status).toBe(200)
    const after = await a.held()
    expect(totals(after)).toEqual(before)
    const rows = (await a.ask('/k/row?limit=20')).said.rows
    expect(totals({ ...after, row: rows })).toEqual(before)
    expect(boxOf({ ...after, row: rows }).all('row').some(one => one.id === id)).toBe(false)
    expect(collection(after.order!.find(o => o.id === 'part01') as never, 800)).toEqual({ cod: 800, buyerFee: 101 })
  }
  await a.close()
})

it('an old preview cannot approve a changed identity', async () => {
  const a = await shop({}), { is } = (await a.ask('/forget?of=row&id=them')).said
  expect((await a.save('row', 'them', { values: { n: NAME } }, { values: { n: 'Someone Else' } })).status).toBe(200)
  expect((await a.ask('/forget', { of: 'row', id: 'them', papers: 0, is })).status).toBe(409); await a.close()
})

it('a chat id equal to a different row id gives no rights over that invoice', async () => {
  const a = await shop({ thread: [thread('other')], bill: [bill('b', { row: 'other', who: B, email: MAIL })] })
  const before = await a.held(); expect((await a.erase()).status).toBe(200)
  expect((await a.held()).bill).toEqual(before.bill); await a.close()
})

it('old parts expire and a SKU cannot retain a scan', async () => {
  const a = await shop({ file: [file('scan2468', 'row/them')], message: [message('m', 'SKU-scan2468-large')] })
  await a.keep.putFile('scan2468', { bytes: new Uint8Array(4), type: 'text/plain', by: 'olga' })
  const { parts } = (await a.ask('/boot?parts')).said
  expect((await a.erase()).status).toBe(200)
  expect((await a.ask('/parts?key=' + encodeURIComponent(parts.key ?? parts))).status).not.toBe(200)
  expect(await a.keep.file('scan2468')).toBeNull(); await a.close()
})

it('reminder destinations and openers go while keys and suppression stay', async () => {
  const a = await shop({ bill: [bill('b', { row: 'them', chase: { sent: [{ to: MAIL, step: 'late', way: 'email', at: T }] } })],
    reach: [{ id: 'them', log: [{ opener: NAME }] }], optout: [{ id: 'stop', row: 'them', name: NAME, keys: ['email:' + MAIL], reason: 'personal note' }] })
  expect((await a.erase()).status).toBe(200)
  const h = await a.held()
  expect(h.optout![0]!.keys).toEqual(['email:' + MAIL])
  expect(h.bill![0]!.chase.sent[0]).toMatchObject({ step: 'late', at: T })
  expect(JSON.stringify([h.bill, h.reach, h.optout![0]!.reason])).not.toMatch(/zenobia|personal note/i)
  expect(JSON.stringify(await a.keep.about('bill', 'b', 50))).not.toContain(MAIL); await a.close()
})

it('per-item log reads use the item index', async () => {
  const a = await shop({})
  const plan = await a.keep.beside(run => [...run('EXPLAIN QUERY PLAN ' + HISTORY, 'order', 'one', 100)])
  expect(plan.map(x => x.detail).join()).toMatch(/SEARCH log USING INDEX log_item/)
  await a.close()
})

it('mentions wait for a choice and only that field goes from the message and log', async () => {
  const a = await shop({ message: Array.from({ length: 53 }, (_, n) => message('m' + n, NAME)) })
  const seen = (await a.ask('/forget?of=row&id=them')).said
  expect(seen.maybe).toBe(53); expect(seen.mentions).toHaveLength(50)
  const field = seen.mentions[0], request = { of: 'row', id: 'them', is: seen.is, papers: 0 }
  expect((await a.ask('/forget', { ...request, field: { ...field, field: 'by' } })).status).toBe(409)
  expect((await a.ask('/forget', { ...request, field })).status).toBe(200)
  expect(JSON.stringify(await a.keep.about('message', field.id, 5))).not.toContain(NAME)
  expect((await a.held()).message!.filter(m => m.words === NAME)).toHaveLength(52)
  expect((await a.erase()).status).toBe(200)
  expect((await a.held()).message!.filter(m => m.words === NAME)).toHaveLength(52)
  await a.close()
})

it('a new linked chat invalidates a second owner approval', async () => {
  const a = await shop({ thread: [thread('chat', { row: 'other' })] }, {}, true)
  expect((await a.erase()).status).toBe(202)
  expect((await a.save('thread', 'chat', { row: 'other' }, { row: 'them' })).status).toBe(200)
  expect((await approve(a)).status).toBe(409)
  expect((await a.held()).deed![0]!.state).toBe('asks'); await a.close()
})

it('only the surviving page becomes a shell and cannot be edited or found', async () => {
  const merged = { ...rowB(), bin: T, joined: { to: 'them', by: 'olga', at: T, moved: [] } }
  const receipt = { id: 'receipt', tool: 'step', state: 'done', ...stamp, changes: [{ of: 'row', item: merged.id, was: rowB(), now: merged }] }
  const a = await shop({ row: [rowA(), merged], deed: [receipt] })
  expect((await a.ask('/forget?of=row&id=them')).said.list).toContain('deed/receipt')
  expect((await a.erase()).status).toBe(200)
  const h = await a.held()
  expect(h.deed![0]).toMatchObject({ id: 'receipt', state: 'done' })
  expect(JSON.stringify(h.deed)).not.toContain(B)
  expect(h.row).toEqual([expect.objectContaining({ id: 'them', values: { n: 'Erased customer' } })])
  expect((await a.ask('/find?q=Erased')).said.hits).toEqual([])
  expect((await a.save('row', 'them', {}, { values: { n: NAME } })).status).not.toBe(200)
  await a.close()
})

it('only an exclusive destination loses its queued messages', async () => {
  const a = await shop({ bill: [bill('other-bill', { row: 'other', email: MAIL.toUpperCase() })] })
  await a.keep.beside(run => {
    for (const [way, dest] of [['email', MAIL], ['sms', '+84912345678'], ['sms', '+441134960123'], ['telegram', '84912345678']] as const) {
      run("INSERT INTO out (id,once,way,dest,kind,about,body,by,alone,at,until,state) VALUES (?,?,?,?,'news','','{}','olga',0,0,0,'wait')", dest, dest, way, dest)
    }
  })
  expect((await a.erase()).status).toBe(200)
  expect(await a.keep.beside(run => [...run('SELECT dest FROM out ORDER BY dest')].map(r => r.dest))).toEqual(['+441134960123', '84912345678', MAIL])
  await a.close()
})

it('the old parent of a deleted file still identifies the bytes to remove', async () => {
  const scan = file('deleted', 'row/them'), a = await shop({ file: [scan] })
  await a.keep.putFile(scan.id, { bytes: new Uint8Array(4), type: 'text/plain', by: 'olga' })
  expect((await a.save('file', scan.id, scan, null)).status).toBe(200)
  expect(await a.keep.file(scan.id)).toBeTruthy()
  expect((await a.erase()).status).toBe(200)
  expect(await a.keep.file(scan.id)).toBeNull()
  await a.close()
})

it('a copy that finishes while approval is being prepared waits and is replaced', async () => {
  const a = await shop({}), path = join(a.folder, 'copy.db'), release = a.keep.holdCopies!()
  let complete!: () => void, published = false
  const finished = new Promise<void>(resolve => { complete = resolve })
  meanwhile.push(async () => { complete() })
  const copy = a.keep.backup(path).then(() => { published = true })
  await finished
  await new Promise(resolve => setImmediate(resolve))
  try {
    expect(published).toBe(false)
    expect((await a.erase()).status).toBe(200)
  } finally { release() }
  await copy
  const db = new DatabaseSync(path, { readOnly: true })
  try { expect(db.prepare("SELECT value FROM items WHERE kind='row' AND id='them'").get()!.value).not.toContain(NAME) }
  finally { db.close(); await a.close() }
})

it.each(['two web buyers', 'web and counter buyers with the same name'])('%s keep their own balances', async scenario => {
  const web = scenario === 'two web buyers', day = '2026-12-28'
  const a = await shop({
    thread: (web ? ['first', 'second'] : ['second']).map(id => thread(id, { row: undefined, wire: 'web' })),
    order: [order('owed', { state: 'over', who: web ? B : NAME, ...(web ? { thread: 'first' } : {}) }),
      order('ahead', { state: 'over', who: NAME, placed: { thread: 'second' }, lines: [{ id: 'l', words: 'Fan', count: 1, price: 500 }] })],
    payment: [{ id: 'paid', order: 'ahead', amount: 900, over: true, way: 'transfer', dir: 'in', for: 'part', currency, ...stamp }],
  })
  const check = async () => {
    const box = boxOf(await a.held()), owed = owedOf(box, currency, day)
    expect(owed.total).toBe(1000)
    expect(owed.customers.map(c => [c.key, c.owes])).toEqual([[web ? 'thread/first' : '~zenobia quill', 1000]])
    const debt = debtors(box, day)
    expect(debt.map(c => [c.to, c.owes])).toEqual([[owed.customers[0]!.key, 1000]])
    const statement = JSON.stringify(statementSheet(box, debt[0]!.id))
    expect(statement).toContain('OWED')
    expect(statement).not.toContain('AHEAD')
    const entries: JournalEntry[] = ['owed', 'ahead'].map((id, i) => ({ paper: 'sale/' + id, day, lines: [['customers', i ? -400 : 1000]] }))
    expect(sheetOf(box, entries, day).lines.map(l => [l.id, l.cents])).toEqual([['owed', 1000], ['ahead', 400]])
  }
  try {
    await check()
    for (const id of web ? ['first', 'second'] : ['second']) {
      expect((await a.erase({ of: 'thread', id })).status).toBe(200)
      await check()
    }
  } finally { await a.close() }
})

it.each(['them', 'other'])('removing %s cancels a pending merge without touching the other customer', async id => {
  const a = await shop({
    buyer: [{ id: 'them', code: 'AAA', ...stamp, people: [{ id: 'second', name: 'Orla Vetch', phone: '0933444555', yes: 1 }], places: [] },
      { id: 'other', code: 'BBB', ...stamp, people: [], places: [] }],
    order: [order('first', { row: 'them', who: NAME, state: 'over' }), order('second', { row: 'other', who: B, state: 'over' })],
  }, {}, false, true)
  try {
    const box = boxOf(await a.held())
    expect(joinPages(box, box.one('table', 'people')!, box.one('row', 'other')!, box.one('row', 'them')!)).toBe(true)
    const ask = await a.ask('/changes', { changes: box.changes })
    expect(ask.status).toBe(202)
    const before = await a.held(), deed = before.deed!.find(d => d.id === ask.said.asked.deed)!
    const living = (h: typeof before) => JSON.stringify([h.row!.filter(x => x.id !== id), h.buyer!.filter(x => x.id !== id), h.order!.filter(x => x.row !== id)])
    expect((await a.ask('/forget?of=row&id=' + id)).said.list).toContain('deed/' + deed.id)
    expect((await a.erase({ of: 'row', id })).status).toBe(200)
    expect((await a.held()).deed?.find(d => d.id === deed.id)).toBeUndefined()
    expect(JSON.stringify(await a.keep.about('deed', deed.id, 20))).not.toContain('Orla Vetch')
    expect(await a.keep.beside(run => [...run('SELECT body FROM approval_proposal WHERE subject=?', deed.id)].some(x => String(x.body).includes('Orla Vetch')))).toBe(false)
    const at = Date.now(), by = 'ann'
    const changes = [...deed.changes, { of: 'deed', item: deed.id, was: deed, now: { ...deed, state: 'done', said: { by, at } } }]
    expect((await a.ask('/changes', { changes: changes.map((c, i) => ({ ...c, by, at, id: 'late' + i })) }, by)).status).toBeGreaterThanOrEqual(400)
    expect(living(await a.held())).toBe(living(before))
    expect((await a.keep.checkLog()).ok).toBe(true)
  } finally { await a.close() }
})

it('linked addresses and contacts find mentions and count private ones without revealing them', async () => {
  const words = [ADDR, 'Orla Vetch', '0933444555', 'orla@home.test', '52 Birch Lane', '0944555666', '0955666777', 'desk@home.test', '51 Sand Place', 'older@home.test']
  const a = await shop({ row: [rowA()], buyer: [{ id: 'them', ...stamp, people: [{ name: words[1], phone: words[2], email: words[3] }], places: [{ place: words[4] }] }],
    thread: [thread('chat', { who: { name: NAME, phone: words[5] } })],
    order: [order('web', { row: 'them', to: { phone: words[6] }, placed: { email: words[7] } }), order('other', { row: 'other', who: B })],
    fleetTrip: [{ id: 'route', stops: [{ order: 'web', place: words[8] }, { order: 'other', place: 'Elsewhere' }] }],
    bill: [bill('receipt', { row: 'them', buyerFixes: [{ was: { email: words[9] } }] })],
    room: [{ id: 'hall', name: 'Hall', kind: 'room', people: ['olga'] }, { id: 'private', kind: 'room', people: ['ann'], closed: true }],
    message: [...words.map((word, i) => message('m' + i, 'Ask about ' + word)), message('else', 'Elsewhere'), { ...message('secret', NAME), room: 'private', by: 'ann' }] })
  try {
    const pv = (await a.ask('/forget?of=row&id=them')).said
    expect(pv.mentions.map((x: Any) => x.id)).toEqual(words.map((_, i) => 'm' + i))
    expect(pv.hiddenMentions).toBe(1)
    expect(JSON.stringify(pv)).not.toMatch(/secret|private/)
    const field = pv.mentions[1]
    expect((await a.ask('/forget', { of: 'row', id: 'them', is: pv.is, papers: 0, field })).status).toBe(200)
    expect((await a.held()).message!.find(m => m.id === field.id)!.words).toBe('')
    const before = await a.held()
    expect((await a.erase()).status).toBe(200)
    expect((await a.held()).message).toEqual(before.message)
  } finally { await a.close() }
})

it('a cover, logo or poster keeps shared bytes', async () => {
  const ids = ['cover1', 'logo1', 'poster1'], bytes = new Uint8Array([1, 2, 3, 4])
  const a = await shop({ file: ids.map(id => file(id, 'row/them')), doc: [{ id: 'page', cover: 'kept:cover1', ...stamp, body: [] }],
    stores: [{ id: 'site', logo: 'kept:logo1', ...stamp }], clip: [{ id: 'film', versions: [{ poster: 'poster1' }], ...stamp }] })
  try {
    for (const id of ids) await a.keep.putFile(id, { bytes, type: 'image/png', by: 'olga' })
    expect((await a.erase()).status).toBe(200)
    for (const id of ids) expect((await a.keep.file(id))?.bytes, id).toEqual(bytes)
  } finally { await a.close() }
})

it('an onboarding checklist round goes with its customer while other customers and daily rounds stay', async () => {
  const step = { id: 's1', words: 'Welcome call', ask: 'words' as const }
  const round = (id: string, note: string, on?: { of: 'row'; id: string }) => ({ id, list: 'onboarding', day: '2026-12-30', steps: [step], answers: { s1: { value: note, by: 'olga', at: T } }, at: T, ...(on ? { on } : {}) })
  const a = await shop({
    round: [
      round('onboarding.from-them', `Call ${NAME} at ${PHONE}`, { of: 'row', id: 'them' }),
      round('onboarding.from-other', `Call ${B}`, { of: 'row', id: 'other' }),
      round('opening.2026-12-30', 'Shop opened on time'),
    ],
  })
  try {
    expect((await a.erase()).status).toBe(200)
    const rounds = (await a.held()).round ?? []
    expect(rounds.map((one) => one.id).sort()).toEqual(['onboarding.from-other', 'opening.2026-12-30'])
    expect(JSON.stringify(rounds)).not.toContain(NAME)
  } finally { await a.close() }
})
