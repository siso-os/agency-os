// The people who work here: what somebody really may do has to be what the server does, thing by thing, for everybody in a whole made-up business.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import type { Course, Day, Deed, Doc, Kind, Kinds, Learned, Lot, Order, Person, Pitch, Role, RolePart, Row, Shift, Stay, Table } from '../workspace/src/base/model.ts'
import { askAnew, wentUp, yesPitch } from '../workspace/src/marketing/acts.ts'
import { heldBy } from '../workspace/src/marketing/price.ts'
import { look } from '../workspace/src/people/seen.ts'
import { standOf } from '../workspace/src/people/stay.ts'
import { bringIn } from '../workspace/src/people/ways-in.ts'
import { dayFor, finish as finishWork, heapOf, jot, loadOf, moveTo, workOf } from '../workspace/src/mine/work.ts'
import { readLine } from '../workspace/src/mine/read.ts'
import { heldNext, longAfter, nextDay, sayAfter } from '../workspace/src/fields/comes.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { dayAfter } from '../workspace/src/calendar/times.ts'
import { clocksOf } from '../workspace/src/calendar/clocks.ts'
import { fromWall, wall } from '../workspace/src/calendar/clock.ts'
import { goodAt } from '../workspace/src/till/goods.ts'
import { earnedOf, within } from '../workspace/src/profit/earned.ts'
import { placeOf, saysPlace, sellersFor, sellersIn, spanAt, spanBefore, SPANS, type Sold } from '../workspace/src/profit/sellers.ts'
import { write } from '../workspace/src/docs/write.ts'
import { takeAnswers } from '../workspace/src/ways/acts.ts'
import { answerTo, placeFrom, rank } from '../workspace/src/ways/answer.ts'
import { farOf, onIt, soundCourse } from '../workspace/src/ways/course.ts'
import { finish, readPart } from '../workspace/src/ways/learn.ts'
import { IN_APP } from '../workspace/src/ways/ready-app.ts'
import { GUIDES, readyIn } from '../workspace/src/ways/ready.ts'
import { idleRoles, lastSigns, rightsOf, secondLooks, turned } from '../workspace/src/roles/really.ts'
import { limitsOf, stopped } from '../workspace/src/roles/rights.ts'
import { FULL, OWNLY, READ } from '../workspace/src/roles/things.ts'
import { isGone } from '../workspace/src/yes/gate.ts'
import { answerMany } from '../workspace/src/yes/many.ts'
import type { Item } from '../workspace/src/yes/queue.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'
import { countMonth } from '../workspace/src/pay/run.ts'
import { hoursFrom, nobody, putRight } from '../workspace/src/time/right.ts'

const NOW = Date.parse('2026-03-16T10:00Z')
const ROLE = (id: string, part: Partial<Role> = {}): Role => ({ id, name: id, icon: 'Boxes', order: 1, opens: [], parts: {}, tables: {}, by: 'nora', at: 1, ...part })
const start = await shop({ now: NOW, orders: 300 }), box = new Box(memorySource(), start); box.whole = true
const who = (id: string, roles?: string[]) => { const { roles: _roles, ...one } = box.one('person', id)!; box.put('person', { ...one, ...(roles ? { roles } : {}) }); return box.one('person', id)! }
const right = (person: Person, id: string) => rightsOf(box, person).find((one) => one.id === id)!

describe('what somebody really may do', () => {
  // A part is asked by the kind that stands for it, without what is private or shared by name.
  const KIND: Partial<Record<RolePart, Kind>> = { orders: 'order', customers: 'thread', bills: 'bill', wages: 'payrun', numbers: 'panel', boards: 'board', marketing: 'pitch', outside: 'offer', checks: 'case' }
  it('is what the server lets them see and do, for everybody and every mix of roles', () => {
    for (const one of [ROLE('t-mine', { parts: { orders: OWNLY, customers: OWNLY, bills: OWNLY }, rest: { ...READ, money: 'hidden' } }), ROLE('t-books', { parts: { bills: FULL, wages: FULL, orders: READ } }), ROLE('t-none')]) box.put('role', one)
    const mixes = [undefined, ['t-mine'], ['t-books'], ['t-none'], ['t-mine', 't-books'], ['r-counter'], ['r-books', 'r-counter'], ['r-store']]
    let asked = 0
    for (const id of ['lena', 'mai', 'owen']) for (const roles of mixes) {
      const person = who(id, roles), limits = limitsOf(box, person), see = (of: Kind, item: Kinds[Kind]) => sees(box, id, of, item as never)
      for (const one of rightsOf(box, person)) {
        const of = one.of === 'part' ? KIND[one.part] : one.of === 'table' ? 'row' : undefined
        if (!of) continue
        const all = box.all(of).filter((item) => one.of !== 'table' || (item as Kinds['row']).table === one.table).slice(0, 60)
        if (!all.length) continue
        const seen = all.filter((item) => see(of, item)), said = `${id} ${roles} ${one.id}`
        asked += 1
        if (one.sees === 'all') expect(seen.length, said).toBe(all.length)
        else if (one.sees === 'none') expect(seen.length, said).toBe(0)
        if (one.of === 'part' && limits.length && one.sees === 'all') for (const act of ['add', 'change', 'drop'] as const) {
          const item = all[0]!, no = stopped(box, person, limits, of, act === 'add' ? null : item, act === 'drop' ? null : { ...item, zz: 1 } as never, see)
          expect(!no, `${said} ${act}`).toBe(one[act])
        }
      }
    }
    expect(asked).toBeGreaterThan(100)
    who('lena'); who('mai'); who('owen', ['r-books', 'r-counter'])
  })
  it('names the role that gives it, and an owner has all of it from none', () => {
    const owen = who('owen', ['r-books', 'r-counter'])
    expect(right(owen, 'part bills')).toMatchObject({ sees: 'all', change: true, from: ['r-books'] })
    expect(right(owen, 'part customers')).toMatchObject({ sees: 'all', from: ['r-counter'] })
    expect(rightsOf(box, box.one('person', 'nora')!).every((one) => one.sees === 'all' && !one.from.length)).toBe(true)
    expect(right(who('lena'), 'part bills').sees).toBe('own')
  })
  it('says what a change gives and takes, before it is made', () => {
    const lena = who('lena', ['r-counter']), ids = (all: { id: string }[]) => all.map((one) => one.id)
    const up = turned(box, lena, ['r-counter', 'r-books']); expect(ids(up.gains)).toEqual(expect.arrayContaining(['part bills', 'part wages', 'also bank'])); expect(up.loses).toEqual([])
    const down = turned(box, lena, ['r-store']); expect(ids(down.loses)).toContain('part customers')
    const free = turned(box, lena, []); expect(ids(free.gains)).toContain('also builds')
    expect(turned(box, lena, ['r-counter'])).toEqual({ gains: [], loses: [] })
    expect(box.one('person', 'lena')!.roles).toEqual(['r-counter']); who('lena')
  })
  it('counts a column that is no longer hidden as gained, and one that is hidden now as lost', () => {
    const table = box.all('table')[0]!, field = table.fields[1]!.id, lot = (more: object): Record<string, Lot> => ({ [table.id]: { ...READ, ...more } })
    box.put('role', ROLE('t-a', { tables: lot({ columns: { [field]: 'hidden' } }) })); box.put('role', ROLE('t-b', { tables: lot({}) }))
    const kofi = who('kofi', ['t-a']), up = turned(box, kofi, ['t-b'])
    expect(up.gains.map((one) => one.id)).toContain(`table ${table.id}`)
    const back = turned(box, { ...kofi, roles: ['t-b'] }, ['t-a']); expect(back.loses.map((one) => one.id)).toContain(`table ${table.id}`); expect(back.gains).toEqual([]); who('kofi')
  })
})
describe('logins worth a second look', () => {
  const day = 86_400_000
  it('finds the role that adds nothing, the one that opens money, and whoever sells and keeps the books', () => {
    const looks = new Map(secondLooks(box, NOW, lastSigns(box)).map((one) => [one.person.id, one.looks]))
    expect(idleRoles(box, box.one('person', 'rosa')!)).toEqual(['r-pack'])
    expect(looks.get('rosa')).toContainEqual({ why: 'extra', roles: ['r-pack'] })
    expect(looks.get('owen')!.map((one) => one.why)).toEqual(expect.arrayContaining(['money', 'both']))
    expect(looks.has('nora')).toBe(false)
  })
  it('asks about somebody nobody heard of for two months, and not about somebody new', () => {
    const last = new Map(box.all('person').map((one) => [one.id, NOW - 5 * day])); last.set('kofi', NOW - 70 * day)
    expect(secondLooks(box, NOW, last).filter((one) => one.looks.some((each) => each.why === 'quiet')).map((one) => one.person.id)).toEqual(['kofi'])
    last.delete('nell'); expect(secondLooks(box, NOW, last).find((one) => one.person.id === 'nell')?.looks.some((each) => each.why === 'quiet') ?? false).toBe(false)
  })
})
describe('sales by seller', () => {
  const { facts } = earnedOf(box), days = facts.map((one) => one.day).sort(), all = { from: days[0]!, until: days.at(-1)! }
  it('has rows that come to the total to the last cent, in every span', () => {
    for (const is of SPANS) for (const back of [0, 1, 3]) {
      const span = spanAt(is, '2026-03-16', back), { rows, total } = sellersIn(facts, span), add = (key: 'net' | 'off' | 'back' | 'blind' | 'earned') => rows.reduce((n, one) => n + (one[key] ?? 0), 0)
      for (const key of ['net', 'off', 'back', 'blind', 'earned'] as const) expect(add(key), `${is} ${back} ${key}`).toBe(total[key] ?? 0)
      expect(total.net).toBe(within(facts, span.from, span.until).reduce((n, one) => n + one.net, 0))
    }
    expect(sellersIn(facts, all).rows.length).toBeGreaterThan(2)
    expect(sellersIn(facts, all).total.off).toBeGreaterThan(0)
  })
  const order = (id: string, part: Partial<Order>): Order => ({ id, number: id, who: 'Guest', lines: [{ id: 'l', words: 'Chair', count: 2, price: 10_000, tax: '0' }], currency: box.one('house', 'house')!.currency, state: 'over', steps: [{ id: 's', to: 'over', by: 'lena', at: NOW }], by: 'lena', at: NOW, ...part })
  const only = (orders: Order[]) => new Box(memorySource(), { house: start.house, person: start.person, order: orders })
  it('counts only what is finished, says what was given off without tax, and takes back what came back', () => {
    const own = only([order('a', { off: { percent: '10' } }), order('b', { state: 'open' as Order['state'] }), order('c', { by: 'duc', whose: 'tomas' }), order('d', { taxIn: true, lines: [{ id: 'l', words: 'Lamp', count: 2, price: 11_000, tax: '10', off: { cents: 2_200 } }], back: [{ id: 'k', by: 'lena', at: NOW, lines: [{ line: 'l', count: 1 }] }] })])
    const { rows, total } = sellersIn(earnedOf(own).facts, spanAt('day', '2026-03-16')), lena = rows.find((one) => one.id === 'lena')!
    expect(lena).toMatchObject({ net: 18_000 + 9_000, off: 2_000 + 1_000, back: 9_000, sales: 2 }); expect(rows.find((one) => one.id === 'tomas')).toMatchObject({ net: 20_000, off: 0 }); expect(rows.some((one) => one.id === 'duc')).toBe(false)
    expect(total.net).toBe(47_000); expect(lena.share).toBeCloseTo(57.4, 1)
  })
  it('counts a line nobody knows the cost of apart', () => { const some = facts.slice(0, 1).map((one) => ({ ...one, blind: true as const, cost: undefined })); expect(sellersIn(some, all).total).toMatchObject({ blind: some[0]!.net, earned: 0 }) })
  it('says a place without a name, the same for the same sum', () => { const rows = [['a', 5], ['b', 9], ['c', 5], ['d', 0]].map(([id, net]) => ({ id, net, off: 0, back: 0, sales: 1, blind: 0 }) as Sold); expect(placeOf(rows, 'b')).toEqual({ at: 1, of: 3 }); expect(placeOf(rows, 'c')).toEqual({ at: 2, of: 3 }); expect(placeOf(rows, 'd')).toBeUndefined() })
  it('shows somebody who sells nothing at first, then their own alone; a lead their people; the owner all', () => {
    const see = (id: string) => sellersFor(box, box.one('person', id)), house = box.one('house', 'house')!
    expect(see('nora')).toBe('all'); expect(see('owen')).toBe('all'); expect(see('lena')).toEqual(new Set()); expect([...(see('idris') as Set<string>)]).toEqual(expect.arrayContaining(['idris', 'lena', 'tomas']))
    box.put('house', { ...house, sellers: 'own' }); expect(see('lena')).toEqual(new Set(['lena'])); expect(saysPlace(box, box.one('person', 'lena'))).toBe(false)
    box.put('house', { ...house, sellers: 'place' }); expect(saysPlace(box, box.one('person', 'lena'))).toBe(true)
    // Whoever sees only their own orders would always be the first of one.
    box.put('role', ROLE('t-few', { parts: { orders: OWNLY } })); expect(saysPlace(box, who('lena', ['t-few']))).toBe(false); who('lena'); box.put('house', house)
  })
  it('measures a week that runs against as much of the one before', () => { expect(spanBefore('week', '2026-03-18')).toEqual({ from: '2026-03-09', until: '2026-03-11' }); expect(spanBefore('month', '2026-03-31')).toEqual({ from: '2026-02-01', until: '2026-02-28' }); expect(spanBefore('week', '2026-03-18', 1)).toEqual({ from: '2026-03-02', until: '2026-03-08' }) })
})

describe('a day put right', () => {
  const at = (day: string, time: string) => hoursFrom(day, time, '23:59')!.start, DAY = '2026-03-12'
  const START: Shift = { id: 'sr', who: 'lena', start: at(DAY, '09:00'), end: at(DAY, '22:40'), rest: 30 }
  const says = { words: 'put it right', on: 'lena 2026-03-09' }
  const fresh = (me: string, one: Shift | undefined = START) => { const on = new Box(memorySource(), { ...start, week: [], shift: one ? [one] : [] }); on.whole = true; on.me = me; return on }
  it('keeps what stood before beside what holds, and tells whoever worked it', () => {
    const on = fresh('idris'), hours = { ...hoursFrom(DAY, '09:00', '18:30')!, rest: 30 }
    expect(putRight(on, { id: 'f1', who: 'lena', shift: START, hours, why: ' forgot the clock ', ...says }, NOW)).toBeUndefined()
    const one = on.one('shift', 'sr')!
    expect(one).toMatchObject({ ...hours, fixes: [{ by: 'idris', why: 'forgot the clock', was: { start: START.start, end: START.end, rest: 30 } }] })
    expect(on.one('notice', 'f1 told')).toMatchObject({ to: 'lena', on: { of: 'week', id: 'lena 2026-03-09' } })
    expect(putRight(on, { id: 'f2', who: 'lena', shift: one, why: 'was ill', ...says }, NOW)).toBeUndefined()
    expect([nobody(on.one('shift', 'sr')!), on.one('shift', 'sr')!.fixes!.map((fix) => fix.was!.end)]).toEqual([true, [START.end, hours.end]])
  })
  it('keeps an explicit zero break so contracted pause is not deducted from pay', () => {
    const plain: Shift = { id: 's0', who: 'lena', start: at(DAY, '09:00'), end: at(DAY, '17:00') }
    const on = new Box(memorySource(), { ...start, week: [], shift: [plain], terms: [{ id: 't1', who: 'lena', from: '2026-01-01', is: 'hour', cents: 1000, pause: { over: 360, takes: 30 }, by: 'nora', at: 1 }] })
    on.whole = true; on.me = 'idris'
    expect(putRight(on, { id: 'f0', who: 'lena', shift: plain, hours: { ...hoursFrom(DAY, '09:00', '17:00')!, rest: 0 }, why: 'worked through lunch', ...says }, NOW)).toBeUndefined()
    expect(on.one('shift', 's0')?.rest).toBe(0)
    const payLine = countMonth(on, '2026-03', [], NOW).lines.find((one) => one.who === 'lena')
    expect(payLine?.parts.find((one) => one.is === 'hours')).toMatchObject({ n: 800, cents: 8000 })
  })
  it('says no to oneself, to whoever leads nobody, without a reason, to what is still to come and to hours already worked', () => {
    const hours = hoursFrom(DAY, '10:00', '18:00')!, some = { id: 'f', who: 'lena', shift: START, hours, why: 'x', ...says }
    expect(putRight(fresh('lena'), some, NOW)).toBe('may'); expect(putRight(fresh('kofi'), some, NOW)).toBe('may'); expect(putRight(fresh('idris'), { ...some, why: ' ' }, NOW)).toBe('why')
    expect(putRight(fresh('idris'), { ...some, hours: START }, NOW)).toBe('same'); expect(putRight(fresh('idris'), { ...some, hours: hoursFrom('2026-03-20', '10:00', '18:00')! }, NOW)).toBe('soon')
    expect(putRight(fresh('idris'), { id: 'f', who: 'lena', hours, why: 'x', ...says }, NOW)).toEqual({ clash: START })
    expect([hoursFrom(DAY, '09:00', '08:45'), (hoursFrom(DAY, '22:00', '06:00')!.end! - hoursFrom(DAY, '22:00', '06:00')!.start) / 3_600_000]).toEqual([undefined, 8])
  })
  it('the server keeps to it: a silent change, a lost one, and one of their own are refused', () => {
    const on = fresh('idris'), fix = { id: 'f', by: 'idris', at: NOW, why: 'x', was: { start: START.start, end: START.end!, rest: 30 } }, less = { ...START, end: START.end! - 1000 }
    const no = (id: string, was: Shift | null, now: Shift | null) => judge(on, id, { of: 'shift', was, now })
    expect(no('idris', START, { ...less, fixes: [fix] })).toBe(true); expect(no('idris', null, { ...START, fixes: [{ ...fix, was: null }] })).toBe(true)
    for (const [was, now, says] of [[START, less, 'unpicked'], [START, null, 'fixes'], [null, START, 'unpicked'], [START, { ...less, fixes: [{ ...fix, was: { start: 1 } }] }, 'fixes'], [START, { ...less, fixes: [{ ...fix, by: 'nora' }] }, 'fixes'], [{ ...START, fixes: [fix] }, { ...less, fixes: [] }, 'fixes']] as const) expect(no('idris', was as Shift | null, now as Shift | null), JSON.stringify(now)).toBe(says)
    expect(no('lena', { ...START, fixes: [fix] }, { ...less, fixes: [fix] })).toBe('righted'); expect(no('lena', START, { ...START, fixes: [fix] })).toBe('righted'); expect(no('lena', { ...START, fixes: [fix] }, { ...START, fixes: [fix], note: 'thanks' })).toBe(true)
  })
})

describe('asking how something is done', () => {
  const pages = (lang: 'en' | 'vi') => [...IN_APP, ...GUIDES].map((one, n): Doc => { const { title, text, shows, asked } = readyIn(one, lang); return { id: one.id, parent: null, order: n, title, body: write(text), way: '', by: 'nora', at: 1, made: 1, ...(shows ? { shows } : {}), ...(asked ? { asked } : {}) } })
  const en = pages('en'), vi = pages('vi'), found = (docs: Doc[], asked: string) => answerTo(docs, asked)?.doc.id
  it('finds the page that is meant, however it is asked', () => {
    const ASKED: Record<string, string> = { 'How do I refund a customer?': 'app-return', 'a customer wants his money back': 'app-return', 'somebody forgot to stop the clock': 'app-right', 'how can I fix the hours of somebody': 'app-right', 'I want to take a holiday': 'app-off', 'how do I ask for days off?': 'app-off', 'days off': 'app-off', 'where do I add a new product': 'app-product', 'order from supplier': 'app-buy', 'the stock is wrong, what do I do': 'app-count', 'stocktake': 'app-count', 'how do we close up?': 'close', 'I am ill': 'sick', 'invite a colleague': 'app-invite', 'send invoice': 'app-invoice', 'supplier bill': 'app-bill', 'plan a shift': 'app-shift', 'packing parcels': 'pack', 'unhappy customer': 'unhappy' }
    expect(Object.entries(ASKED).filter(([asked, id]) => found(en, asked) !== id).map(([asked]) => [asked, rank(en, asked).slice(0, 2).map((one) => `${one.doc.id} ${one.sure.toFixed(2)}`)])).toEqual([])
    const HOI: Record<string, string> = { 'làm sao để hoàn tiền cho khách?': 'app-return', 'hoan tien cho khach': 'app-return', 'nhân viên quên dừng đồng hồ': 'app-right', 'xin nghỉ phép thế nào?': 'app-off', 'tôi muốn thêm sản phẩm mới': 'app-product', 'kiểm kho': 'app-count', 'mời nhân viên mới': 'app-invite', 'lên đơn': 'app-order', 'xếp ca': 'app-shift', 'đóng cửa': 'close', 'nhập hàng từ nhà cung cấp': 'app-buy' }
    expect(Object.entries(HOI).filter(([asked, id]) => found(vi, asked) !== id).map(([asked]) => [asked, rank(vi, asked).slice(0, 2).map((one) => `${one.doc.id} ${one.sure.toFixed(2)}`)])).toEqual([])
  })
  it('says nothing where no answer is clearly ahead', () => {
    for (const asked of ['', '???', 'how do I', 'what is late?', 'the weather in spring', 'order', 'customer', 'who looks after customers?', 'new', 'Lena Frost', 'oak table', 'what did we sell yesterday']) expect([asked, found(en, asked)]).toEqual([asked, undefined])
    // Two pages say it: what the house does then, and where it is pressed.
    for (const asked of ['khách trả lại hàng thì làm gì', 'khách', 'hàng', 'đơn', 'hôm nay thời tiết thế nào', 'doanh thu hôm qua']) expect([asked, found(vi, asked)]).toEqual([asked, undefined])
  })
  it('leaves out drafts, pages in the bin and pages that are no guide', () => { const one = en.find((each) => each.id === 'app-count')!, is = (more: Partial<Doc>) => found([...en.filter((each) => each !== one), { ...one, ...more }], 'stocktake'); expect([is({}), is({ bin: 1 }), is({ only: ['nora'] }), is({ way: undefined })]).toEqual(['app-count', undefined, undefined, undefined]) })
  it('is added in one press, in a page of its own, once, and nobody has to read it', () => {
    const on = new Box(memorySource(), { ...start, doc: [], notice: [] }), all = IN_APP.map((one) => ({ ...readyIn(one, 'en'), icon: one.icon })); on.whole = true; on.me = 'nora'
    expect([takeAnswers(on, all, 'This app'), takeAnswers(on, all, 'This app')]).toEqual([IN_APP.length, 0]); const [book] = on.all('doc').filter((one) => !one.parent)
    expect([on.all('doc').filter((one) => one.parent === book!.id).length, on.all('doc').some((one) => one.must), on.all('notice').length, found(on.all('doc'), 'stocktake') !== undefined]).toEqual([IN_APP.length, false, 0, true])
    on.patch('doc', on.all('doc').find((one) => one.parent)!.id, { bin: 5 }); expect(takeAnswers(on, all, 'This app')).toBe(0)
  })
  it('takes an address of this app in any form, and none that leads out', () => { expect(['orders', '#/time/off', 'https://shop.example/#/orders/after', '/stock/', 'https://else.example/x', 'javascript:alert(1)', ''].map(placeFrom)).toEqual(['orders', 'time/off', 'orders/after', 'stock', undefined, undefined, undefined]) })
})

describe('several answers in one go', () => {
  const asks = (id: string, name: string, more: Partial<Deed> = {}): Deed => ({ id, by: 'bram', at: NOW, tool: 'edit', told: name, state: 'asks', gates: ['g'], needs: 1, changes: [{ id: `${id} c`, of: 'row', item: id, was: { id, table: 'customers', order: 1, by: 'bram', at: 1, made: 1, values: { name } } as never, now: { id, table: 'customers', order: 1, by: 'bram', at: 1, made: 1, values: { name: `${name} two` } } as never, by: 'bram', at: NOW }], ...more }) as Deed
  const open = (deeds: Deed[], without: string[] = []) => { const on = new Box(memorySource(), { ...start, gate: [{ id: 'g', on: 'row', table: 'customers', who: 'owner', by: 'nora', at: 1 } as never], deed: deeds, notice: [], row: deeds.filter((one) => !without.includes(one.id)).map((one) => one.changes[0]!.was as never) }); on.whole = true; on.me = 'nora'; return on }
  const item = (deed: Deed): Item => ({ id: deed.id, at: NOW, title: deed.told, words: deed.told, href: '', of: 'yes', long: false, deed }) as Item, with_ = { asked: () => true, gone: 'It is gone.' }
  it('each has its own answer and its own reason, and whoever asked reads it', async () => {
    const all = [asks('a', 'Ash'), asks('b', 'Birch')], on = open(all), fates = await answerMany(on, [{ item: item(all[0]!), say: 'yes', why: 'Go on' }, { item: item(all[1]!), say: 'no', why: 'Too early' }], with_)
    expect([...fates.values()]).toEqual([{ is: 'went' }, { is: 'went' }]); expect(all.map((one) => on.one('deed', one.id)!).map((one) => [one.state, one.said!.words])).toEqual([['done', 'Go on'], ['no', 'Too early']]); expect([on.one('row', 'a')!.values.name, on.one('row', 'b')!.values.name]).toEqual(['Ash two', 'Birch'])
    expect(on.all('notice').filter((one) => one.to === 'bram').map((one) => /Go on|Too early/.exec(one.words)?.[0]).sort()).toEqual(['Go on', 'Too early'])
  })
  it('one that somebody answered first is said, with who and what, and their answer stands', async () => {
    const all = [asks('a', 'Ash'), asks('b', 'Birch')], on = open(all), old = all.map(item)
    on.patch('deed', 'a', { state: 'no', said: { by: 'idris', at: NOW } })
    const fates = await answerMany(on, old.map((one) => ({ item: one, say: 'yes' as const })), with_); expect([...fates.values()]).toEqual([{ is: 'before', by: 'idris', yes: false }, { is: 'went' }]); expect(on.one('deed', 'a')!.said!.by).toBe('idris'); expect(on.one('row', 'a')!.values.name).toBe('Ash')
    expect([...(await answerMany(on, [{ item: { ...old[1]!, deed: undefined }, say: 'yes' }], { ...with_, asked: () => false })).values()]).toEqual([{ is: 'before' }])
  })
  it('one whose thing is gone is only closed, here and by the server; one that was changed waits for a look', async () => {
    const all = [asks('a', 'Ash'), asks('b', 'Birch')], on = open(all, ['a']); on.patch('row', 'b', { values: { name: 'Beech' } })
    expect([isGone(on, all[0]!), isGone(on, all[1]!)]).toEqual([true, false])
    const back = { of: 'deed' as const, was: all[0]! }; expect(judge(on, 'nora', { ...back, now: { ...all[0]!, state: 'done', said: { by: 'nora', at: NOW } } })).toBe('nothing'); expect(judge(on, 'nora', { ...back, now: { ...all[0]!, state: 'no', said: { by: 'nora', at: NOW } } })).toBe(true)
    expect([...(await answerMany(on, all.map((one) => ({ item: item(one), say: 'yes' as const })), with_)).values()]).toEqual([{ is: 'closed' }, { is: 'moved' }]); expect([on.one('deed', 'a')!.state, on.one('deed', 'a')!.said!.words, on.one('deed', 'b')!.state]).toEqual(['no', 'It is gone.', 'asks'])
  })
})

describe('who wrote a post does not wave it through', () => {
  const item = box.all('pitch').find((one) => one.good && one.price)!.good!, price = goodAt(box, item)!.price!
  const post = (more: Partial<Pitch> = {}): Pitch => ({ id: 'p', words: 'New in, {price}.', good: item, state: 'asks', to: [{ outlet: 'page-page', state: 'waits' }], by: 'nora', at: 1, ...more })
  const open = (me: string, one: Pitch, posts?: { second?: true; typed?: 'warn' }) => { const on = new Box(memorySource(), { ...start, pitch: [one], house: [{ ...start.house![0]!, ...(posts ? { posts } : {}) }] }); on.whole = true; on.me = me; return on }
  const dearer = (on: Box) => { const row = on.one('row', item)!, field = on.one('table', row.table)!.sell!.price; on.patch('row', item, { values: { ...row.values, [field]: Number(row.values[field]) + 5 } }) }
  it('an owner says yes to their own only where the house does not want somebody else', () => {
    const free = open('nora', post()); expect(yesPitch(free, 'p')).toBeUndefined(); expect(free.one('pitch', 'p')).toMatchObject({ state: 'yes', price: { cents: price } })
    const two = open('nora', post(), { second: true }), was = two.one('pitch', 'p')!; expect(yesPitch(two, 'p')).toBe('own'); expect(two.one('pitch', 'p')).toBe(was)
    const said = { ...was, state: 'yes' as const, said: { by: 'nora', at: 2 }, price: { cents: price, currency: two.one('house', 'house')!.currency } }; expect([judge(two, 'nora', { of: 'pitch', was, now: said }), judge(free, 'nora', { of: 'pitch', was, now: said })]).toEqual(['own', true])
  })
  it('a yes carries the price of this minute, or there is neither a yes nor a post', () => {
    const on = open('nora', post({ by: 'suki' })), was = on.one('pitch', 'p')!, yes = (cents?: number) => judge(on, 'nora', { of: 'pitch', was, now: { ...was, state: 'yes', said: { by: 'nora', at: 2 }, ...(cents === undefined ? {} : { price: { cents, currency: on.one('house', 'house')!.currency } }) } })
    expect([yes(price), yes(price - 1), yes()]).toEqual([true, 'price', 'price'])
  })
  it('a price that has changed holds it: it cannot go out until the new one is agreed to', () => {
    const on = open('nora', post({ by: 'suki' })); yesPitch(on, 'p'); expect(heldBy(on, on.one('pitch', 'p')!)).toBeUndefined(); dearer(on); const was = on.one('pitch', 'p')!
    expect(heldBy(on, was)).toMatchObject({ was: { cents: price }, now: { cents: price + 500 } }); expect(wentUp(on, 'p', 'page-page')).toBe('price'); expect(on.one('pitch', 'p')).toBe(was)
    expect(judge(on, 'nora', { of: 'pitch', was, now: { ...was, to: [{ outlet: 'page-page', state: 'out', at: 3, by: 'nora' }] } })).toBe('price')
    expect(askAnew(on, 'p')).toBeUndefined(); expect(on.one('pitch', 'p')).toMatchObject({ state: 'asks' }); yesPitch(on, 'p'); expect(on.one('pitch', 'p')!.price!.cents).toBe(price + 500); expect(wentUp(on, 'p', 'page-page')).toBeUndefined(); expect(on.one('pitch', 'p')!.to[0]!.state).toBe('out')
    dearer(on); expect(heldBy(on, on.one('pitch', 'p')!)).toBeUndefined()
  })
  it('a price typed by hand is refused, or only warned about, as the house wants', () => {
    const typed = post({ words: 'Only $49 this week.', by: 'suki' }), hard = open('nora', typed), soft = open('nora', typed, { typed: 'warn' }), next = { ...typed, state: 'yes' as const, said: { by: 'nora', at: 2 } }
    expect([yesPitch(hard, 'p'), yesPitch(soft, 'p')]).toEqual(['lacks', undefined]); expect([judge(hard, 'nora', { of: 'pitch', was: typed, now: next }), judge(open('nora', typed, { typed: 'warn' }), 'nora', { of: 'pitch', was: typed, now: next })]).toEqual(['typed', true])
  })
})

describe('a short course', () => {
  const page = (id: string, part: Partial<Doc> = {}): Doc => ({ id, parent: null, order: 1, title: id, body: write(`Page ${id}`), by: 'nora', at: 1, made: 1, ...part })
  const course: Course = { parts: ['c-one', 'c-two'], asks: [{ id: 'q', words: 'Which?', options: ['No', 'Yes'], right: 1, part: 'c-two' }] }
  const open = () => { const own = new Box(memorySource(), start); own.whole = true; for (const one of [page('c-one'), page('c-two'), page('c', { way: '', pen: ['nora'], course })]) own.put('doc', one); return own }
  const say = (own: Box, me: string, was: Stay | null, now: Stay | null) => judge(own, me, { of: 'stay', was, now })
  it('is read page by page, and finished only with every answer right', () => {
    const own = open(); own.me = 'finn'; const doc = own.one('doc', 'c')!
    expect(farOf(own, 'finn', doc)).toMatchObject({ n: 0, of: 3, is: 'new' })
    readPart(own, doc, 'c-one'); expect(farOf(own, 'finn', doc)).toMatchObject({ n: 1, is: 'on', next: { id: 'c-two' } })
    expect(finish(own, doc, { q: 1 })).toEqual([]); expect(farOf(own, 'finn', doc).is).toBe('on')
    readPart(own, doc, 'c-two'); expect(finish(own, doc, { q: 0 }).map((one) => one.id)).toEqual(['q']); expect(farOf(own, 'finn', doc).is).toBe('on')
    finish(own, doc, { q: 1 }); expect(farOf(own, 'finn', doc)).toMatchObject({ is: 'done', n: 3, of: 3 })
  })
  it('is written by nobody but themselves, and never finished without the pages and the answers, by the server too', () => {
    const own = open(), bare: Stay = { id: 'owen', steps: [], trail: [], went: { c: { read: { 'c-one': 5 } } }, by: 'owen', at: 5 }
    expect(say(own, 'owen', null, bare)).toBe(true); expect(say(own, 'nora', null, { ...bare, by: 'nora' })).toBe('name')
    expect(say(own, 'owen', null, { ...bare, first: '2026-01-01' })).not.toBe(true); own.put('stay', bare)
    const all = { 'c-one': 5, 'c-two': 6 }, to = (went: Learned): Stay => ({ ...bare, went: { c: went } })
    expect(say(own, 'owen', bare, to({ read: { 'c-one': 5 }, picks: { q: 1 }, done: 7 }))).toBe('learn')
    expect(say(own, 'owen', bare, to({ read: all, picks: { q: 0 }, done: 7 }))).toBe('learn')
    expect(say(own, 'owen', bare, to({ read: { ...all, elsewhere: 1 } }))).toBe('stepped')
    expect(say(own, 'nora', bare, to({ read: all }))).toBe('name')
    const over = to({ read: all, picks: { q: 1 }, done: 7 }); expect(say(own, 'owen', bare, over)).toBe(true); expect(say(own, 'owen', over, bare)).toBe('fixed')
    // Who sees it: themselves and those above them.
    expect(sees(own, 'owen', 'stay', bare)).toBe(true); expect(sees(own, 'nora', 'stay', bare)).toBe(true); expect(sees(own, 'finn', 'stay', bare)).toBe(false)
  })
  it('stands before the first shift for whoever has a role that asks for it, and is ticked by itself', () => {
    const own = open(); own.me = 'nora'; own.put('role', ROLE('t-learn', { course: 'c' }))
    const { id } = bringIn(own, { name: 'New One', roles: ['t-learn'], boss: 'nora' }); look(own); const steps = own.one('stay', id)!.steps, shift = steps.find((one) => one.sees === 'shift')!
    expect(steps.findIndex((one) => one.course === 'c')).toBe(steps.indexOf(shift) - 1); expect(shift.after).toContain('course c')
    look(own); expect(own.one('stay', id)!.steps).toHaveLength(steps.length)
    own.patch('stay', id, { trail: [{ id: 'x', step: 'link', did: 'done', by: 'nora', at: 2 }, { id: 'y', step: 'in', did: 'done', by: 'nora', at: 3 }] })
    own.me = id; const doc = own.one('doc', 'c')!; readPart(own, doc, 'c-one'); readPart(own, doc, 'c-two'); finish(own, doc, { q: 1 }); look(own)
    expect(standOf(own.one('stay', id)!).find((one) => one.step.course === 'c')).toMatchObject({ is: 'done', done: { did: 'saw' } })
    // Opened again, they go through it anew. A role that asks for it no more takes only what is not done yet.
    own.patch('stay', id, { trail: [...own.one('stay', id)!.trail, { id: 'z', step: 'course c', did: 'again', by: 'nora', at: Date.now() + 1, why: 'It has changed' }] }); expect(farOf(own, id, doc).is).toBe('new')
    own.patch('role', 't-learn', { course: undefined }); look(own); expect(own.one('stay', id)!.steps.some((one) => one.course)).toBe(true)
    const other = bringIn(own, { name: 'Another', roles: [] }); own.patch('role', 't-learn', { course: 'c' }); own.patch('person', other.id, { roles: ['t-learn'] }); look(own); expect(own.one('stay', other.id)!.steps.some((one) => one.course)).toBe(true)
    own.patch('person', other.id, { roles: [] }); look(own); expect(own.one('stay', other.id)!.steps.some((one) => one.course)).toBe(false); expect(own.one('stay', other.id)!.steps.find((one) => one.sees === 'shift')!.after).not.toContain('course c')
  })
  it('a page that is gone or not for them is not asked of them, and half a question is not put out', () => {
    const own = open(), doc = own.one('doc', 'c')!; own.patch('doc', 'c-two', { only: ['nora'] }); expect(farOf(own, 'owen', doc)).toMatchObject({ of: 2 }); own.patch('doc', 'c-one', { bin: 5 }); expect(farOf(own, 'owen', doc)).toMatchObject({ of: 1 })
    expect(soundCourse(course)).toBe(true); expect(soundCourse({ ...course, asks: [{ ...course.asks[0]!, options: ['One', ' '] }] })).toBe(false); expect(soundCourse({ ...course, asks: [{ ...course.asks[0]!, right: 2 }] })).toBe(false)
    expect(judge(own, 'nora', { of: 'doc', was: doc, now: { ...doc, course: { parts: ['c-one', 'c-one'], asks: [] } } })).toBe('fixed')
  })
  it('has something to show in the shop: one who begins, one half way, one who finished', () => {
    const doc = box.one('doc', 'way-counter')!, all = onIt(box, doc); expect(Object.fromEntries(all.map((one) => [one.person.id, one.far.is]))).toMatchObject({ nell: 'on', duc: 'on', lena: 'done' }); expect(box.one('stay', 'nell')!.steps.some((one) => one.course === doc.id)).toBe(true)
  })
})

describe('work that comes back', () => {
  const today = dayKey(Date.now()), day = (n: number) => dayAfter(today, n)
  const table: Table = { id: 'todo', name: 'Tasks', icon: 'ListTodo', one: 'task', order: 1, by: 'me', at: 1, use: 'tasks', fields: [{ id: 'name', name: 'Task', type: 'text' }, { id: 'is', name: 'Status', type: 'choice', options: [{ id: 'open', label: 'Open', tone: 'neutral' }, { id: 'done', label: 'Done', tone: 'ok' }] }, { id: 'who', name: 'Who', type: 'person' }, { id: 'due', name: 'Due', type: 'date', due: true }], views: [] }
  const make = (part: Partial<Row>, due?: string) => { const own = new Box(memorySource(), bare({ name: 'Test' })); own.put('table', table); own.put('row', { id: 'one', table: 'todo', order: 1, by: 'me', at: 1, made: 1, values: { name: 'Filter', is: 'open', who: [own.me], ...(due ? { due } : {}) }, ...part }); return own }
  const mine = (own: Box) => workOf(own, own.me).find((one) => one.title === 'Filter')!
  it('so long after it was done: counted from the day it is finished, and only ever one of it', () => {
    const own = make({ again: { repeat: { every: 'day', step: 10 }, start: day(-45), after: true } }, day(-45)); expect(mine(own).late).toBe(true); finishWork(own, mine(own))
    const open = own.all('row').filter((one) => one.values.is === 'open'); expect(open).toHaveLength(1); expect(open[0]).toMatchObject({ values: { due: day(10) }, again: { after: true } }); expect(own.one('row', 'one')!.again).toBeUndefined()
    // By the calendar it stays on its days, and what was missed is left out as well.
    expect(nextDay({ repeat: { every: 'week' }, start: '2026-01-05' }, '2026-01-05', '2026-02-03')).toBe('2026-02-09'); expect(nextDay({ repeat: { every: 'week' }, start: '2026-01-05', after: true }, '2026-01-05', '2026-02-03')).toBe('2026-02-10')
    expect(longAfter({ every: 'month' }, '2026-01-31')).toBe('2026-02-28'); expect(sayAfter({ every: 'month', step: 12 }, 'en')).toBe('a year after it is done'); expect(sayAfter({ every: 'week', step: 2 }, 'vi')).toBe('2 tuần sau khi xong')
  })
  it('the day it cannot be begun before stands apart from the day it is wanted by', () => {
    const own = make({ notBefore: day(9) }, day(16)); expect(heapOf(mine(own), today)).toBe('later'); expect(mine(own)).toMatchObject({ due: day(16), from: day(9), late: false })
    own.patch('row', 'one', { notBefore: day(-1) }); expect(mine(own).from).toBeUndefined(); expect(heapOf(mine(own), today)).toBe(heapOf({ ...mine(own), due: day(16) }, today))
    // Without a day of its own it is there from that day on, and is never late.
    const free = make({ notBefore: day(-3) }); expect(heapOf(mine(free), today)).toBe('today'); expect(mine(free).late).toBe(false); expect(heapOf(mine(make({ notBefore: day(40) })), today)).toBe('later')
    expect(loadOf(make({ notBefore: day(8) }, day(-1)), own.one('person', own.me)!).tasks).toBe(0)
    expect(judge(own, own.me, { of: 'row', was: own.one('row', 'one')!, now: { ...own.one('row', 'one')!, notBefore: 'soon' } })).toBe('fixed')
  })
  it('moved by hand it goes where it was put, and is never wanted before it can be begun', () => {
    const own = make({ notBefore: day(9) }, day(16)); moveTo(own, mine(own), day(12)); expect(own.one('row', 'one')).toMatchObject({ notBefore: day(12), values: { due: day(16) } }); moveTo(own, mine(own), day(20)); expect(own.one('row', 'one')).toMatchObject({ notBefore: day(20), values: { due: day(20) } })
    moveTo(own, mine(own), dayFor('today', today)); expect(heapOf(mine(own), today)).toBe('today'); expect(own.one('row', 'one')!.notBefore).toBeUndefined()
  })
  it('the next one waits as many days ahead as this one did', () => {
    expect(heldNext('2026-03-01', '2026-03-08', '2026-04-08')).toBe('2026-04-01'); expect(heldNext('2026-03-09', '2026-03-08', '2026-04-08')).toBeUndefined()
    const own = make({ again: { repeat: { every: 'month' }, start: day(0), after: true }, notBefore: day(-4) }, day(0)); finishWork(own, mine(own)); const next = own.all('row').find((one) => one.values.is === 'open')!; expect(next.notBefore).toBe(dayAfter(String(next.values.due), -4))
  })
  it('is read out of one line, in both languages', () => {
    const now = { day: '2026-03-16', minute: 600 }
    expect(readLine('Change the filter 3 months after it is done', now)).toMatchObject({ title: 'Change the filter', again: { every: 'month', step: 3 }, after: true, day: '2026-03-16' }); expect(readLine("Water the plants again 4 days after it's done", now)).toMatchObject({ title: 'Water the plants', again: { every: 'day', step: 4 }, after: true })
    expect(readLine('Thay lõi lọc 3 tháng sau khi xong', now)).toMatchObject({ title: 'Thay lõi lọc', again: { every: 'month', step: 3 }, after: true }); expect(readLine('Every week call Mai', now).after).toBeUndefined()
    expect(readLine('Ask for prices 27 march not before friday', now)).toMatchObject({ title: 'Ask for prices', day: '2026-03-27', notBefore: '2026-03-20' }); expect(readLine('Xin bảng giá không trước 20/3', now)).toMatchObject({ title: 'Xin bảng giá', notBefore: '2026-03-20' }); expect(readLine('Not before my coffee', now)).toMatchObject({ title: 'Not before my coffee' })
    const own = make({}); const row = jot(own, readLine('Call the bank not before tomorrow', { day: today, minute: 0 }))!; expect(own.one('row', row.id)).toMatchObject({ notBefore: day(1) })
  })
})

describe('two clocks', () => {
  const LONDON = 'Europe/London', at = (said: string, zone = LONDON) => fromWall(Date.parse(`${said}Z`), zone), ours = (when: number) => wall(when, LONDON), shows = (shown: number) => new Date(shown).toISOString().slice(0, 16)
  const own = new Box(memorySource(), bare({ name: 'Test' })); own.patch('house', 'house', { zone: LONDON })
  for (const [id, zone] of [['kai', 'Asia/Ho_Chi_Minh'], ['noa', 'America/New_York'], ['ivo', 'Europe/Lisbon'], ['bea', undefined]] as const) own.put('person', { id, name: id, role: '', team: '', email: '', access: 'member', presence: 'here', ...(zone ? { zone } : {}) })
  const call = (from: string, people: string[], more: Partial<Day> = {}): Day => { const start = at(from); return { id: 'c', title: 'Call', start, end: start + 3_600_000, people, tone: 'info', by: 'me', ...more } }
  it('says theirs beside ours, one line to a clock, and when it is night there', () => {
    const all = clocksOf(own, call('2026-02-10T16:30', ['kai', 'noa', 'ivo', 'bea']), ours); expect(all.map((one) => [one.who, shows(one.from), one.night, one.days])).toEqual([[['kai'], '2026-02-10T23:30', true, 0], [['noa'], '2026-02-10T11:30', false, 0]])
    // Into the night counts as night, the next day is said, and a whole day has no hour.
    expect(clocksOf(own, call('2026-02-10T14:30', ['kai']), ours)[0]).toMatchObject({ night: true }); expect(clocksOf(own, call('2026-02-10T14:00', ['kai']), ours)[0]).toMatchObject({ night: false }); expect(clocksOf(own, call('2026-02-10T18:00', ['kai']), ours)[0]).toMatchObject({ days: 1 }); expect(clocksOf(own, call('2026-02-10T04:00', ['noa']), ours)[0]).toMatchObject({ days: -1, night: true })
    expect(clocksOf(own, call('2026-02-10T00:00', ['kai'], { all: true }), ours)).toEqual([]); expect(clocksOf(own, call('2026-02-10T10:00', ['ivo', 'bea']), ours)).toEqual([])
  })
  it('an hour on the wall there is the right moment on both sides of a clock change', () => {
    for (const [zone, day, before, after] of [['America/New_York', '2026-03-08', 5, 4], [LONDON, '2026-03-29', 0, -1], ['America/New_York', '2026-11-01', 4, 5], [LONDON, '2026-10-25', -1, 0]] as const) for (const [hour, off] of [['00:30', before], ['09:00', after]] as const) { const when = at(`${day}T${hour}`, zone); expect(when, `${zone} ${day} ${hour}`).toBe(Date.parse(`${day}T${hour}Z`) + off * 3_600_000); expect(shows(wall(when, zone))).toBe(`${day}T${hour}`) }
    // The hour that is left out comes an hour later, and one that comes twice is the first of the two.
    expect(shows(wall(at('2026-03-08T02:30', 'America/New_York'), 'America/New_York'))).toBe('2026-03-08T03:30'); expect(at('2026-11-01T01:30', 'America/New_York')).toBe(Date.parse('2026-11-01T05:30Z'))
  })
  it('a call every week says from which day on it is another hour there', () => {
    const [noa] = clocksOf(own, call('2026-02-10T14:00', ['noa'], { repeat: { every: 'week' } }), ours); expect(shows(noa!.from)).toBe('2026-02-10T09:00'); expect(noa!.later).toMatchObject({ day: '2026-03-10' }); expect(shows(noa!.later!.from)).toBe('2026-03-10T10:00')
    const [kai] = clocksOf(own, call('2026-02-10T09:00', ['kai'], { repeat: { every: 'week' } }), ours); expect(shows(kai!.from)).toBe('2026-02-10T16:00'); expect(kai!.later).toMatchObject({ day: '2026-03-31', night: false })
  })
})
