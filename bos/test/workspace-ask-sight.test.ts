// Ask, and whoever sees only part of the business. A part told as the whole is a wrong answer said with certainty: so everybody is told what the owner is told,
// word for word, or their own part by that name, or that it is not open to them. Held for every ready role, and for somebody without one.
import { beforeAll, describe, expect, it } from 'vitest'
import { offersOn, Talk, type Turn } from '../workspace/src/ask/talk.ts'
import { partOf } from '../workspace/src/ask/sight.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { isOwner } from '../workspace/src/base/line.ts'
import { KINDS, type House } from '../workspace/src/base/model.ts'
import { sum } from '../workspace/src/base/money-say.ts'
import { sellerOf } from '../workspace/src/order-rules/api.ts'
import { openTo, pagesOf } from '../workspace/src/roles/pages.ts'
import { draftOf, READY, type ReadyId } from '../workspace/src/roles/ready.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { ownMoney, takingsOf } from '../workspace/src/today/board.ts'

const TEN = { sales: 'How much did we sell this month?', owes: 'Who owes us money right now?', late: 'What is late or blocked today?', low: 'What is running low?', shift: 'Who is on today?', waiting: "Which customers haven't heard back?", needs: 'What needs my yes?', margin: 'What was our profit last month?', weowe: 'What do we owe?', togo: 'Which orders still go out?' } as const
const MORE = { best: 'What is our best seller?', buyer: 'Who is our best customer?', cash: 'How much money do we have?', customers: 'How many customers do we have?', products: 'How many products do we have?', off: 'Who is off today?', today: 'How are we doing today?' } as const
const VI = { sales: 'Tháng này bán được bao nhiêu?', owes: 'Ai đang nợ mình tiền?', late: 'Việc gì đang trễ?', low: 'Hàng nào sắp hết?', shift: 'Hôm nay ai đi làm?', waiting: 'Khách nào đang chờ trả lời?', margin: 'Tháng trước lãi bao nhiêu?', weowe: 'Mình đang nợ ai?', togo: 'Đơn nào chưa giao?', best: 'Món nào bán chạy nhất?', cash: 'Còn bao nhiêu tiền?' } as const
const NAME = 'lena'
let whole: Box
/** The business as the server hands it to one person: their rows, and of each what they may see. Then the question, as they put it. */
function seat(id: string): Box { const held = Object.fromEntries(KINDS.map((of) => [of, (whole.all(of) as never[]).filter((one) => sees(whole as never, id, of, one)).map((one) => asSeen(whole as never, id, of, one))])), box = new Box(memorySource(), held as never); box.me = id; return box }
const seats = new Map<string, Box>()
const as = (role: ReadyId | 'owner' | 'none' | 'orders', lang: House['lang'] = 'en'): Box => {
  const key = `${role}/${lang}`, had = seats.get(key); if (had) return had
  whole.quietly(() => { whole.patch('house', 'house', { lang }); whole.patch('person', NAME, { roles: role === 'owner' || role === 'none' ? [] : [`x-${role}`] } as never) })
  const box = seat(role === 'owner' ? 'nora' : NAME); seats.set(key, box); return box
}
async function ask(box: Box, words: string): Promise<Turn> { const me = box.one('person', box.me)!, talk = new Talk(box); await talk.ask(words, { modules: openTo(pagesOf(box, me), modulesFor(box.one('house', 'house')!.lang)), near: { found: [], rows: new Set() } }); return talk.turns.at(-1)! }
const parts = (say: string) => say.split(/\n|(?<=[.:?])\s+(?=[\p{Lu}*\d])/u).map((one) => one.trim()).filter(Boolean)
const orders = (turn: Turn) => (turn.parts ?? []).flatMap((one) => (one.is === 'rows' ? one.rows.filter((row) => row.href.startsWith('#/orders/')).map((row) => row.id) : []))

beforeAll(async () => {
  whole = await Box.open(memorySource(), () => shop({})); modulesFor('en'); await bringAsks()
  whole.quietly(() => { for (const role of READY) whole.put('role', { ...draftOf(whole, role, false), id: `x-${role}`, order: 9, by: 'nora', at: 1 } as never)
    // One that somebody made by hand: every order, and nothing of what is on the shelves.
    whole.put('role', { id: 'x-orders', name: 'Orders', icon: 'User', opens: ['orders', 'stock', 'customers'], parts: { orders: { sees: 'all' } }, tables: {}, order: 9, by: 'nora', at: 1 } as never) })
}, 60_000)

/** Every answer to one person, held against the owner's. */
async function hold(box: Box, role: string) {
  const owner = as('owner')
  for (const [id, words] of Object.entries({ ...TEN, ...MORE })) {
    const [his, mine] = [await ask(owner, words), await ask(box, words)], at = `${role}, ${words} ${mine.say}`
    expect(['done', 'shut'], at).toContain(mine.state); if (mine.state === 'shut') { expect(mine.say, at).toBe(''); expect(mine.parts, at).toBeUndefined(); continue }
    if (mine.say.startsWith('Your own ')) { expect(mine.say, at).toMatch(/sees all of them\.$/); continue }
    // What waits for them, and what they have to do, is about them. A count of the tills is for owners, and it says so.
    if (id === 'needs') continue
    if (id === 'late') { expect(orders(mine), at).toEqual(orders(his)); continue }
    expect(parts(his.say), at).toEqual(expect.arrayContaining(parts(mine.say).filter((one) => !/ (is|are) yours\.$/.test(one))))
  }
}
describe('what anybody is told is what the owner is told, or it says whose it is, or that it is not open to them', () => {
  it.each([...READY, 'none'] as const)('%s', async (role) => { await hold(as(role), role) })
  it('and everybody who works in the shop, with the roles they have there', async () => {
    const kinds = new Map(whole.all('person').filter((one) => !one.agent && !one.left && one.id !== NAME && !isOwner(one)).map((one) => [(one.roles ?? []).join(), one.id])); expect(kinds.size).toBeGreaterThan(2)
    for (const [roles, id] of kinds) await hold(seat(id), `${id} (${roles})`)
  })
  it('our money and its halves, bank and cash, to the cent for whoever keeps the books, who is given the closed tills with them', async () => { const split = async (box: Box) => { const [one] = (await ask(box, MORE.cash)).parts ?? []; return one?.is === 'figure' && !!one.split }; for (const role of ['accounts', 'manager'] as const) { expect(await split(as(role)), role).toBe(true); expect((await ask(as(role), MORE.cash)).say, role).toBe((await ask(as('owner'), MORE.cash)).say) } })
})

describe('a seller, who sees their own orders', () => {
  it('hears that these are theirs before any figure, on every question about orders, and who sees them all', async () => {
    const box = as('sales')
    expect(box.all('order').length).toBeGreaterThan(0); expect(box.all('order').length).toBeLessThan(whole.all('order').length)
    for (const words of [TEN.sales, TEN.late, TEN.togo, MORE.best, MORE.buyer, MORE.today]) { const { say, state } = await ask(box, words); expect(state).toBe('done'); expect(say, words).toMatch(/^Your own orders: /); expect(say, words).toMatch(/\n\S+ sees all of them\.$/) }
    expect((await ask(box, TEN.waiting)).say).toMatch(/^Your own customers: /)
    for (const words of [TEN.owes, TEN.low, TEN.shift, TEN.margin, TEN.weowe, MORE.cash]) expect((await ask(box, words)).state, words).toBe('shut')
  })
  it('the sum is of their own orders, and the figures under it say so too', async () => {
    const box = as('sales'), currency = ownMoney(box), now = Date.now(), mine = takingsOf(box.all('order'), currency, now, 'month').sold, all = takingsOf(whole.all('order'), currency, now, 'month').sold, turn = await ask(box, TEN.sales)
    expect(mine.cents).toBeLessThanOrEqual(all.cents); if (mine.many) expect(turn.say).toContain(sum(mine.cents, currency)); if (all.many) expect(turn.say).not.toContain(sum(all.cents, currency))
    for (const one of turn.parts ?? []) if (one.is !== 'act' && one.label) expect(one.label).toMatch(/ · your own orders$/)
  })
  it('a list of theirs that is cut leads to the rest of theirs, and an owner is told how many more', async () => {
    for (const box of [as('sales'), as('owner')]) for (const words of [TEN.togo, TEN.late, TEN.weowe, TEN.owes]) { const turn = await ask(box, words); for (const one of turn.parts ?? []) if (one.is === 'rows' && one.rest) { const n = Number(one.rest.label.replace(/\D/g, '')); expect(n).toBeGreaterThan(1); expect(one.rest.href).toMatch(/^#\//) } }
  })
  it('an order of somebody else is not said to be missing, and what a colleague sold is not theirs to hear', async () => {
    const box = as('sales'), other = whole.all('order').find((one) => /\d{3}/.test(one.number) && !box.one('order', one.id))!, own = box.all('order').find((one) => /\d{3}/.test(one.number))!
    const said = (await ask(box, `Where is order ${other.number}?`)).say; expect(said).toContain('is not among your own orders'); expect(said).not.toContain('There is no order')
    expect((await ask(box, `Where is order ${own.number}?`)).say).toMatch(new RegExp(`^(\\S.*|Order) ${own.number} is`))
    expect(await ask(box, 'How much did Idris sell this month?')).toMatchObject({ state: 'shut', say: '', shut: { why: 'part' } })
  })
  it('asked what they sold themselves, it is all of it', async () => {
    const box = as('sales'), currency = ownMoney(box), sold = takingsOf(whole.all('order').filter((one) => sellerOf(one) === NAME), currency, Date.now(), 'month').sold, said = (await ask(box, 'How much did I sell this month?')).say
    expect(said).toMatch(sold.many ? /^You sold for / : /^Nothing is down as sold by you /); if (sold.many) expect(said).toContain(sum(sold.cents, currency))
  })
  it('every question offered first carries a page they can open, which its picture stands for', () => { const box = as('sales'), me = box.one('person', box.me)!, modules = openTo(pagesOf(box, me), modulesFor('en')), all = offersOn(box, 'home', modules); expect(all.length).toBeGreaterThan(0); expect(all.length).toBeLessThanOrEqual(5); for (const one of all) expect(modules.map((each) => each.id)).toContain(one.place) })
  it('what is offered on a page is called theirs', () => { const box = as('sales'), me = box.one('person', box.me)!; for (const one of offersOn(box, 'home', openTo(pagesOf(box, me), modulesFor('en')))) if (one.line && one.id !== 'needs') expect(one.line).toMatch(/^Yours: /) })
})

describe('the warehouse, which sees every order and not what they come to', () => {
  it('is told how many, and no sum of them, in an answer or in an offer', async () => {
    const box = as('warehouse'), me = box.one('person', box.me)!, own = await ask(as('owner'), 'How many orders did we get this week?'), said = await ask(box, 'How many orders did we get this week?')
    const many = /(\d+) orders?/.exec(own.say)?.[0]; expect(said.state).toBe('done'); if (many) expect(said.say).toContain(many); expect(said.say).not.toMatch(/[$€£₫]/)
    for (const words of [TEN.sales, MORE.today, MORE.best, MORE.buyer]) expect(await ask(box, words), words).toMatchObject({ state: 'shut', shut: { why: 'part' } })
    for (const place of ['home', 'orders', 'rota']) for (const one of offersOn(box, place, openTo(pagesOf(box, me), modulesFor('en')))) expect(`${one.words} ${one.line ?? ''}`).not.toMatch(/[$€£₫]/)
  })
  it('hears where an order is, and nothing about its money', async () => { const box = as('warehouse'); for (const one of box.all('order').filter((each) => each.state === 'over' && /\d{3}/.test(each.number)).slice(0, 5)) expect((await ask(box, `Where is order ${one.number}?`)).say).not.toMatch(/paid/) })
})

describe('somebody without a role, as most are in a small business', () => {
  it('is never told that nobody is owed, or that the cash book is empty: they were not given those rows', async () => { const box = as('none'); for (const words of [TEN.weowe, TEN.owes, TEN.margin, MORE.cash]) expect(await ask(box, words), words).toMatchObject({ state: 'shut', say: '', shut: { why: 'part' } }) })
})

describe('the same in Vietnamese', () => {
  it('for a seller and for the warehouse', async () => {
    const seller = as('sales', 'vi'), store = as('warehouse', 'vi')
    for (const id of ['sales', 'late', 'togo', 'best'] as const) expect((await ask(seller, VI[id])).say, VI[id]).toMatch(/^Đơn của riêng bạn: [\s\S]*xem được tất cả\.$/)
    expect((await ask(seller, VI.waiting)).say).toMatch(/^Khách của riêng bạn: /)
    for (const box of [seller, store]) for (const id of ['owes', 'weowe', 'margin', 'cash'] as const) expect((await ask(box, VI[id])).state, VI[id]).toBe('shut')
    for (const id of ['sales', 'best'] as const) expect(await ask(store, VI[id]), VI[id]).toMatchObject({ state: 'shut', shut: { why: 'part' } })
    expect((await ask(seller, 'Tháng này tôi bán được bao nhiêu?')).say).toMatch(/bạn (bán được|bán\.)/)
  })
})

describe('a role made by hand, with every order and no shelf', () => {
  it('is not told that nothing waits for goods, that nothing is kept count of, or that there are no products', async () => {
    const box = as('orders'), late = await ask(box, TEN.late); expect(late.state).toBe('done'); expect(late.say).not.toMatch(/waits for goods/); expect(late.say).toMatch(/late|past the day/)
    for (const words of [TEN.low, MORE.products, MORE.customers]) expect(await ask(box, words), words).toMatchObject({ state: 'shut', say: '', shut: { why: 'part' } })
  })
})

describe('the number of an order', () => {
  it('is known as the till wrote it, and with its own letter', async () => { const box = as('owner'); for (const like of [/^\d-\d{3,}$/, /^[A-Z]+\d{3,}$/]) { const one = box.all('order').find((each) => like.test(each.number)); if (one) expect((await ask(box, `Where is order ${one.number}?`)).say).toContain(`${one.number} is`) } })
})

describe('the rule by itself', () => {
  it('an owner sees it all; what somebody did themselves is theirs in full, and what another did is closed', () => {
    const box = as('sales'), me = box.one('person', box.me)!, orders = { kinds: ['order'], own: ['Your own orders', 'Đơn của riêng bạn'] } as const
    expect(partOf(as('owner'), as('owner').one('person', 'nora')!, { kinds: ['order', 'bill'], takings: true, costs: true, book: true })).toBeUndefined()
    expect([partOf(box, me, orders)?.is, partOf(box, me, orders, me.id), partOf(box, me, orders, 'idris')?.is, partOf(box, me, { kinds: ['order'] })?.is]).toEqual(['own', undefined, 'closed', 'closed'])
  })
})
