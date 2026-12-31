// The kept book of names (masks/kept.ts) is held against reading everything before every answer, which has to give the same, and against how it was once
// (`masks-before/`, word for word), which may hide less and never more. Everybody here is made up, and a failure says how many texts differ and never which: a hidden name stands in no output.
import { afterAll, describe, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Kind } from '../workspace/src/base/model.ts'
import { accountsIn, hideAccounts, HIDDEN, SHUT } from '../workspace/src/masks/accounts.ts'
import { knownIn } from '../workspace/src/masks/book.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { keepBook, lend, type Disk } from '../workspace/src/masks/kept.ts'
import { Masks } from '../workspace/src/masks/mask.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { bookDisk } from '../workspace/src/server/names-disk.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { tidyWorlds, world, type Any, type Put, type World } from './big-world-kit.ts'
import * as oldAccounts from './masks-before/accounts.ts'
import * as oldBook from './masks-before/book.ts'
import * as oldMask from './masks-before/mask.ts'

afterAll(tidyWorlds)
const dice = (seed: number) => () => { seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff; return seed / 0x7fffffff }
const field = (id: string, name: string, type = 'text') => ({ id, name, type })
const TABLES = [
  { id: 'folk', name: 'Khách', fields: [field('name', 'Họ tên'), field('phone', 'Điện thoại', 'phone'), field('home', 'Địa chỉ'), field('tax', 'Mã số thuế'), field('stk', 'Số tài khoản'), field('note', 'Ghi chú', 'long')] },
  { id: 'split', name: 'Contacts', fields: [field('last', 'Họ'), field('ten', 'Tên'), field('mail', 'E-mail', 'email')] },
  { id: 'wares', name: 'Sản phẩm', sell: { price: 'price' }, fields: [field('name', 'Tên'), field('code', 'Mã vạch'), field('price', 'Giá', 'money')] },
] as unknown as Any[]
const NAMES = ['Nguyễn Thị Hoa', 'Nguyen Thi Hoa', 'NGUYỄN THỊ HOA', 'Trần Văn Bình', 'Tran Van Binh', 'Lê Hoa', 'Hoa', 'Phạm Quốc Đạt', 'Pham Quoc Dat', 'Đặng Thu Thảo', 'Rosa Weber', 'Grant', 'Vũ Lan', 'Lan', 'Cửa hàng Bình Minh', 'Bình Minh', 'Linen Weber', 'Mai Linen', 'Hồ Gỗ', 'Đỗ Ghế Sồi']
const WARES = ['Ghế Sồi', 'Linen Shirt', 'Bàn Gỗ Lan', 'Đèn Hoa', 'Nguyễn Thị Hoa', 'Rosa', 'Tủ Bình Minh', 'Lamp']
const HALVES = ['Nguyễn', 'Hoàng Kim', 'Trần', 'Yến', 'Quốc Đạt', 'Weber']
const PHONES = ['0912345678', '0987111222', '0903555019', '0912345679'], HOMES = ['12 Lê Lợi, Phường 3', '14 Harbour Street, Hamburg', '7 Ngõ 5 Trần Phú\nQuận 1', 'Hà Nội'], NUMBERS = ['0071001234567', '19034567890123', '811907980', '9520000000011', '20260107', '100200300']
const plain = (one: string) => one.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
const phoneWays = (one: string) => [one, `${one.slice(0, 4)} ${one.slice(4, 7)} ${one.slice(7)}`, `${one.slice(0, 4)}.${one.slice(4, 7)}.${one.slice(7)}`, `+84${one.slice(1)}`, `+84 ${one.slice(1, 4)} ${one.slice(4, 7)} ${one.slice(7)}`, `(+84) ${one.slice(1, 4)}.${one.slice(4)}`]
const nameWays = (one: string) => [one, plain(one), one.toUpperCase(), one.normalize('NFD'), one.split(' ')[0]!, one.split(' ').at(-1)!, one.replace(/ /g, '  '), one.replace(/ /g, ', ')]
const TEXTS = [
  ...[...NAMES, ...WARES].flatMap(nameWays).flatMap((one) => [one, `Đơn của ${one} giao chiều nay.`]), ...PHONES.flatMap(phoneWays).map((one) => `Gọi ${one} nhé`),
  ...HOMES.flatMap((one) => [one, plain(one)]).map((one) => `Giao đến ${one} trước 5 giờ`), ...NUMBERS.flatMap((one) => [`Mã ${one}`, `STK ${one} Vietcombank`, one.replace(/(\d{4})(?=\d)/g, '$1 '), `"code":"${one}"`]),
  ...HALVES.flatMap((one) => HALVES.map((other) => `${one} ${other} | ${one}, ${other}`)), 'Nothing of anybody stands here, 4 chairs at 1.200.000 VND on 2026-01-07.', 'https://shop.example/o/abcdefghijklmnopqrstuvwx https://shop.example/o/zyxwvutsrqponmlkjihgfedc',
]
const WAYS = [{}, { free: true }, { field: 'name' }, { field: 'place' }, { open: ['phone'] }, { open: ['name'], free: true }] as const
/** The same stand-ins on both sides. */
const talk = () => dice(7)

async function names(seed: number, many = 40) {
  const w = await world(seed, many), here = w.box as unknown as Box, held = { at: true }
  await w.save(...TABLES.map((one): Put => ['table', one.id, one]))
  const disk = bookDisk(w.big, () => held.at), book = keepBook({ box: here, disk })
  // One that is asked through the kept book, and one for the old way.
  const leaves = new Set<Parameters<Box['leaving']>[0]>(), box = { one: here.one, all: here.all, leaving: (tell: Parameters<Box['leaving']>[0]) => { leaves.add(tell); return () => leaves.delete(tell) } } as unknown as Box; lend(box, book)
  // As the server does it: on the disk first, and then it is said what stood there.
  const save = w.save; w.save = async (...puts) => { const had = puts.map(([of, id]) => here.one(of, id)); await save(...puts); for (const [n, [of, , next]] of puts.entries()) if (had[n]) for (const tell of leaves) tell(of, had[n], next as never) }
  return { w, book, box, held, disk, old: here }
}
type There = Awaited<ReturnType<typeof names>>
/** What is left to read, word by word. */
const readable = (text: string) => text.replace(/\[(?:NAME|PHONE|EMAIL|PLACE|NUMBER)_\w{4}(?:\.\d)?\]/g, ' ').match(/[\p{L}\p{M}]+|\p{N}+/gu) ?? []
/** Something can be read in the first that could not be in the second. */
const tellsMore = (now: string, was: string) => { const all = readable(was); let at = 0; return readable(now).some((word) => { while (at < all.length && all[at] !== word) at += 1; return at++ >= all.length }) }
/** How many texts are told otherwise than when everything is read anew, or tell more than they once did. Only that: no text leaves here. */
function differs({ box, old }: Pick<There, 'box' | 'old'>): number {
  const known = knownIn(box), fresh = knownIn(old), before = oldBook.knownIn(old), accounts = accountsIn(box), afresh = accountsIn(old), were = oldAccounts.accountsIn(old); let n = 0
  for (const how of WAYS) {
    const a = new Masks(talk()), b = new Masks(talk()), c = new oldMask.Masks(talk())
    for (const text of TEXTS) { const now = String(a.hide(text, known, how as never)); if (now !== String(b.hide(text, fresh, how as never)) || tellsMore(now, String(c.hide(text, before, how as never)))) n += 1 }
  }
  for (const text of TEXTS) { const now = hideAccounts(text, accounts), was = oldAccounts.hideAccounts(text, were); if (now !== hideAccounts(text, afresh) || tellsMore(now.replaceAll(HIDDEN, ' ').replaceAll(SHUT, ' '), was)) n += 1 }
  return n
}
const showsIn = (one: Pick<There, 'box'>, words: string, text = `Đơn của ${words} hôm nay`) => String(new Masks().hide(text, knownIn(one.box))).includes(words)
/** Any change to anything that may name somebody. */
function edits(w: World, seed: number) {
  const roll = dice(seed), pick = <T,>(from: readonly T[]) => from[Math.floor(roll() * from.length)]!, maybe = <T,>(one: () => T) => (roll() < 0.5 ? one() : undefined), clean = (one: Any) => JSON.parse(JSON.stringify(one)) as Any
  const phone = () => pick(phoneWays(pick(PHONES))), at = () => 1_780_000_000_000 + Math.floor(roll() * 1e9), line = [{ id: 'l', words: 'x', count: 1, price: 1000 }]
  const makes: [Kind, (id: string) => Any][] = [
    ['row', (id) => ({ id, table: 'folk', by: 'olga', at: at(), values: { name: pick(NAMES), phone: maybe(phone), home: maybe(() => pick(HOMES)), tax: maybe(() => pick(NUMBERS)), stk: maybe(() => pick(NUMBERS)), note: pick(NAMES) } })],
    ['row', (id) => ({ id, table: 'split', by: 'olga', at: at(), values: { last: pick(HALVES), ten: pick(HALVES) } })],
    ['row', (id) => ({ id, table: 'wares', by: 'olga', at: at(), values: { name: pick([...WARES, ...NAMES]), code: maybe(() => pick(NUMBERS)), price: 1000 } })],
    ['order', (id) => ({ id, number: pick([...NUMBERS, id]), who: pick(NAMES), lines: line, currency: 'VND', state: 'confirmed', steps: [], by: 'olga', at: at(), placed: maybe(() => ({ phone: phone(), to: pick(HOMES) })) })],
    ['bill', (id) => ({ id, way: pick(['in', 'out']), number: pick([...NUMBERS, id]), who: pick(NAMES), lines: line, tax: '0', currency: 'VND', sent: '2026-01-01', due: '2026-01-02', state: 'sent', by: 'olga', at: at(), iban: maybe(() => pick(NUMBERS)) })],
    ['person', (id) => ({ id, name: pick(NAMES), role: '', team: '', email: '', access: 'member', phone: maybe(phone) })],
    ['thread', (id) => ({ id, who: { name: pick(NAMES), phone: maybe(phone) } })],
    ['visit', (id) => ({ id, name: pick(NAMES) })],
    ['claim', (id) => ({ id, who: pick(NAMES), phone: maybe(phone) })],
    ['errand', (id) => ({ id, who: pick(NAMES), phone: maybe(phone), place: maybe(() => pick(HOMES)) })],
    ['buyer', (id) => ({ id, places: [{ who: pick(NAMES), phone: maybe(phone), place: maybe(() => pick(HOMES)) }] })],
    ['account', (id) => ({ id, number: pick(NUMBERS) })],
    ['entry', (id) => ({ id, iban: maybe(() => pick(NUMBERS)), words: `CK ${pick(NUMBERS)} ${pick(NAMES)}`, who: pick(NAMES) })],
    ['payee', (id) => ({ id, name: 'x', payto: { iban: pick(NUMBERS) } })],
    ['statement', (id) => ({ id, name: `Sao kê ${pick(NUMBERS)}` })],
    ['site', (id) => ({ id, on: roll() < 0.7, key: pick(['abcdefghijklmnopqrstuvwx', 'zyxwvutsrqponmlkjihgfedc']) })],
  ]
  const ids = new Map<Kind, string[]>(); let made = 0
  return (many: number): Put[] => {
    const out = new Map<string, Put>()
    while (out.size < many) {
      const [of, make] = pick(makes), mine = ids.get(of) ?? []; ids.set(of, mine)
      const what = roll(), id = mine.length && what < 0.6 ? pick(mine) : `z${Math.floor(roll() * 46_656).toString(36)}${made++}`
      if (mine.includes(id) && what < 0.2) { ids.set(of, mine.filter((one) => one !== id)); out.set(`${of}/${id}`, [of, id, null]); continue }
      if (!mine.includes(id)) mine.push(id)
      out.set(`${of}/${id}`, [of, id, clean(make(id))])
    }
    return [...out.values()]
  }
}
const folk = (id: string, name: string, more: object = {}): Put => ['row', id, { id, table: 'folk', by: 'olga', at: 1, values: { name, ...more } }]
const ware = (id: string, name: string, more: object = {}): Put => ['row', id, { id, table: 'wares', by: 'olga', at: 1, values: { name, price: 1, ...more } }]

describe('the same text as the old way', () => {
  it.each([1, 2, 3, 4])('over random changes, business %i', async (seed) => {
    const one = await names(seed), next = edits(one.w, seed * 31); let wrong = 0
    await one.w.save(...next(60)); await one.book.ready()
    for (let turn = 0; turn < 30; turn += 1) { await one.w.save(...next(1 + (turn % 7))); wrong += differs(one) }
    expect(wrong).toBe(0)
    // It was the kept book that spoke, and it was made once.
    expect(one.book.count).toEqual({ spoke: 60, made: 1, silent: 0, failed: 0 })
    await one.w.keep.close?.()
  }, 100_000)

  it('when a table is read in another way from now on', async () => {
    const one = await names(9), next = edits(one.w, 5), table = (n: number, more: object) => ({ ...TABLES[n]!, ...more }) as Any
    await one.w.save(...next(120)); await one.book.ready()
    let wrong = differs(one)
    for (const change of [
      ['table', 'folk', table(0, { sell: { price: 'price' } })], ['table', 'folk', TABLES[0]!], ['table', 'wares', table(2, { sell: undefined, fields: [field('name', 'Name'), field('code', 'Phone', 'phone')] })], ['table', 'wares', TABLES[2]!],
      ['table', 'folk', table(0, { fields: [field('name', 'Họ tên'), field('phone', 'Số tài khoản')] })], ['table', 'folk', null], ['table', 'folk', TABLES[0]!],
    ] as Put[]) { await one.w.save(change); wrong += differs(one) }
    expect(wrong).toBe(0); expect(one.book.count.silent).toBe(0)
    await one.w.keep.close?.()
  }, 60_000)

  it('a planted miss is caught', async () => {
    const one = await names(1), next = edits(one.w, 31)
    await one.w.save(...next(60)); await one.book.ready()
    const known = knownIn(one.box), shelf = (known as unknown as { shelf: { named: unknown } }).shelf, real = shelf.named
    shelf.named = () => undefined
    expect(differs(one)).toBeGreaterThan(0)
    shelf.named = real; expect(differs(one)).toBe(0)
    await one.w.keep.close?.()
  }, 60_000)
})

describe('it is the whole business', () => {
  it('a name a helper may not see is hidden in a note it may read', async () => {
    const one = await names(11), secret = 'Đinh Bảo Khuê'
    await one.w.save(['row', 'zhid', { id: 'zhid', table: 'people', by: 'olga', maker: 'olga', at: 1, values: { name: secret, phone: '0911222333', rep: 'olga' } }])
    await one.book.ready()
    const here = one.w.box, row = here.one('row', 'zhid')!
    const blind = ['bot-seller', 'bot-plain', 'own'].filter((who) => !sees(here, who, 'row', row) || !JSON.stringify(asSeen(here, who, 'row', row)).includes(secret))
    expect(blind.length).toBeGreaterThan(0)
    expect(showsIn(one, secret)).toBe(false)
    // And the door asks this box, whoever asks the door.
    const door = await openDoor({ box: one.box, keep: one.w.keep, model: undefined } as never)
    for (const who of blind) { const { told } = await door.agent(who, new Request('http://x/mcp', { method: 'POST', body: '{}' })); expect((await (await told(answer(`Ghi chú: ${secret} hẹn 5 giờ`))).text()).includes(secret)).toBe(false) }
    await one.w.keep.close?.()
  }, 60_000)

  it('account numbers for somebody who does not see all: only more is hidden', async () => {
    const one = await names(12), run = '100200300400'
    await one.w.save(['entry', 'e1', { id: 'e1', words: `CK ${run}` }], ['order', 'o-same', { id: 'o-same', number: run, who: 'x', lines: [], currency: 'VND', state: 'confirmed', steps: [], by: 'olga', at: 1 }])
    await one.book.ready()
    const theirs = { one: () => undefined, all: () => [] } as unknown as Box; lend(theirs, one.book, true)
    expect(accountsIn(one.box).numbers.has(run)).toBe(false); expect(accountsIn(theirs).numbers.has(run)).toBe(true)
    let less = 0; for (const each of accountsIn(one.box).numbers) if (!accountsIn(theirs).numbers.has(each)) less += 1
    expect(less).toBe(0)
    await one.w.keep.close?.()
  }, 60_000)
})
const answer = (text: string) => Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text }] } })

describe('no gap in time', () => {
  it('somebody written down while the list catches up, or while it is made, is hidden', async () => {
    const one = await names(21, 900), door = await openDoor({ box: one.box, keep: one.w.keep, model: undefined } as never), late = ['Đinh Bảo Khuê', 'Tạ Kim Ngân', 'Lý Gia Hân', 'Mạc Tú Uyên']
    // While it is made: it gives the turn back between pages, and there somebody is saved.
    let turns = 0, saved = 0; const saver = (async () => { for (const [n, name] of late.slice(0, 3).entries()) { for (let k = 0; k <= n; k += 1) { await new Promise((done) => setImmediate(done)); turns += 1 } await one.w.save(folk(`a${n}`, name)); saved += 1 } })()
    const { told } = await door.agent('bot', new Request('http://x/mcp', { method: 'POST', body: '{}' }))
    const [text] = await Promise.all([told(answer(late.slice(0, 3).join(' | '))).then((each) => each.text()), saver])
    // An answer is as of when it is told. All that was saved by then is in it, and the next one has every one of them.
    expect(saved).toBe(3); expect(turns).toBeGreaterThan(3); expect(text.length).toBeGreaterThan(0)
    const after = await (await told(answer(late.slice(0, 3).join(' | ')))).text()
    expect(late.slice(0, 3).filter((name) => after.includes(name)).length).toBe(0)
    // Exactly between "it is up to date" and the hiding.
    const real = one.book.ready; one.book.ready = async () => { await real(); await one.w.save(folk('a9', late[3]!)) }
    expect((await (await told(answer(late[3]!))).text()).includes(late[3]!)).toBe(false)
    one.book.ready = real
    await one.w.keep.close?.()
  }, 60_000)

  it('at every turn of making it, what was saved by the end is in it', async () => {
    let missed = 0
    for (let at = 0; at < 5; at += 1) {
      const one = await names(30 + at, 700), name = 'Đinh Bảo Khuê'; let page = 0, saved = false
      const real = one.disk.page
      // After the page in which the row would have stood was read already.
      Object.assign(one.disk, { page: (of: never, after: string, many: number) => { const out = real(of, after, many); if (page++ === at) void one.w.save(folk('0first', name)).then(() => { saved = true }); return out } })
      await one.book.ready(); await new Promise((done) => setTimeout(done, 5))
      expect(saved).toBe(true); if (showsIn(one, name)) missed += 1
      await one.w.keep.close?.()
    }
    expect(missed).toBe(0)
  }, 60_000)
})

describe('what lets words through', () => {
  it('a product renamed to a customer and back, a customer called like a product, a product taken away meanwhile', async () => {
    const one = await names(41); let wrong = 0
    await one.w.save(folk('c1', 'Mai Lụa', { phone: '0912345678' }), folk('c2', 'Lụa'), ware('g1', 'Lụa', { code: '9520000000011' }), ware('g2', 'Khăn Tay', { code: '0912345678' }))
    await one.book.ready(); wrong += differs(one)
    for (const name of ['Mai Lụa', 'Lụa', 'Mai', 'Khăn']) { await one.w.save(ware('g2', name, { code: '0912345678' })); wrong += differs(one) }
    await one.w.save(ware('g2', 'Khăn Tay')); wrong += differs(one)
    expect(wrong).toBe(0)
    // Taken away between the reading and the hiding: its words let nobody through any more.
    const door = await openDoor({ box: one.box, keep: one.w.keep, model: undefined } as never), { told } = await door.agent('bot', new Request('http://x/mcp', { method: 'POST', body: '{}' }))
    const real = one.book.ready; one.book.ready = async () => { await real(); await one.w.save(['row', 'g1', null], ['row', 'g2', null]) }
    const text = await (await told(answer('Lụa gọi 9520000000011, Mai Lụa gọi 0912345678'))).text(); one.book.ready = real
    const goods = knownIn(one.box).some((each) => each.goods.has('lua')), free = knownIn(one.box).some((each) => each.free.has('9520000000011') || each.free.has('0912345678'))
    expect({ goods, free, name: text.includes('Mai Lụa'), phone: text.includes('0912345678') }).toEqual({ goods: false, free: false, name: false, phone: false })
    expect(differs(one)).toBe(0)
    await one.w.keep.close?.()
  }, 60_000)

  it('said by two and taken from one, it stays; taken from both, it is gone', async () => {
    const one = await names(42), has = () => { const all = knownIn(one.box); return [all.some((each) => each.goods.has('khan')), all.some((each) => each.phones.has('912345678')), !showsIn(one, 'Mai Lụa')] }
    await one.w.save(ware('g1', 'Khăn'), ware('g2', 'Khăn'), folk('c1', 'Mai Lụa', { phone: '0912345678' }), folk('c2', 'Mai Lụa', { phone: '+84 912 345 678' })); await one.book.ready()
    expect(has()).toEqual([true, true, true])
    await one.w.save(['row', 'g1', null], ['row', 'c1', null]); expect(has()).toEqual([true, true, true]); expect(differs(one)).toBe(0)
    await one.w.save(['row', 'g2', null], ['row', 'c2', null]); expect(has().slice(0, 2)).toEqual([false, false]); expect(differs(one)).toBe(0)
    await one.w.keep.close?.()
  }, 60_000)
})

describe('whenever it is not certain, everything is read the old way', () => {
  const NEW = 'Đinh Bảo Khuê'
  /** The book says nothing, and whoever asks is told right all the same. */
  const old = (one: There) => { const { silent } = one.book.count, wrong = differs(one); return { silent: one.book.count.silent > silent, wrong } }
  it('right after a start, and while somebody writes', async () => {
    const one = await names(51); await one.w.save(folk('c1', NEW))
    expect(one.book.count.made).toBe(0); expect(old(one)).toEqual({ silent: true, wrong: 0 }); expect(showsIn(one, NEW)).toBe(false)
    await one.book.ready(); expect(one.book.count.made).toBe(1)
    one.held.at = false; expect(old(one)).toEqual({ silent: true, wrong: 0 })
    one.held.at = true; const { silent } = one.book.count; expect(differs(one)).toBe(0); expect(one.book.count.silent).toBe(silent)
    await one.w.keep.close?.()
  }, 60_000)

  it('when another process wrote in the file, as an import does', async () => {
    const one = await names(52); await one.book.ready()
    const other = sqliteKeep(one.w.folder), item = { id: 'cx', table: 'folk', by: 'olga', at: 1, values: { name: NEW } }
    await other.write([{ n: one.w.big.logN() + 1, id: 'other1', of: 'row', item: 'cx', by: 'olga', at: 1, patch: {}, was: null, whole: item, one: item }] as never); await other.close?.()
    expect(old(one)).toEqual({ silent: true, wrong: 0 }); expect(showsIn(one, NEW)).toBe(false)
    await one.book.ready(); expect(one.book.count.made).toBe(2); expect(differs(one)).toBe(0)
    await one.w.keep.close?.()
  }, 60_000)

  const TROUBLE: [string, (one: There) => Partial<Disk>][] = [
    ['the log has a gap', ({ disk }) => ({ since: (n, most) => disk.since(n, most)?.slice(1) })],
    ['the log was trimmed', () => ({ since: () => [] })],
    ['the log goes back, as after a restore', () => ({ last: () => 1 })],
    ['somebody was erased', ({ disk }) => ({ since: (n, most) => disk.since(n, most)?.map((each) => ({ ...each, of: 'erased' })) })],
    ['it is too far behind', () => ({ since: () => undefined })],
    ['the file was opened anew', () => ({ hand: () => 'another' })],
    ['the change log cannot be read', () => ({ since: () => { throw new Error('made up') } })],
    ['a record cannot be read', () => ({ one: () => { throw new Error('made up') } })],
    ['the disk does not answer', () => ({ last: () => { throw new Error('made up') } })],
    ['nobody can say whether it is settled', () => ({ settled: () => { throw new Error('made up') } })],
  ]
  it.each(TROUBLE)('when %s', async (_, trouble) => {
    const one = await names(53); await one.book.ready(); const was = { ...one.disk }
    await one.w.save(folk('c0', 'Lê Hoa'), folk('c1', NEW)); Object.assign(one.disk, trouble({ ...one, disk: was as Disk }))
    expect(old(one)).toEqual({ silent: true, wrong: 0 }); expect(showsIn(one, NEW)).toBe(false)
    // And it is made anew as soon as it can be.
    Object.assign(one.disk, was); await one.book.ready(); const { silent } = one.book.count
    expect(differs(one)).toBe(0); expect(one.book.count.silent).toBe(silent)
    await one.w.keep.close?.()
  }, 60_000)

  it('when making it throws; and when the old way fails too, nothing is told', async () => {
    const one = await names(54); await one.w.save(folk('c1', NEW)); Object.assign(one.disk, { page: () => { throw new Error('made up') } })
    const door = await openDoor({ box: one.box, keep: one.w.keep, model: undefined } as never), { told } = await door.agent('bot', new Request('http://x/mcp', { method: 'POST', body: '{}' }))
    expect((await (await told(answer(NEW))).text()).includes(NEW)).toBe(false); expect(one.book.count).toMatchObject({ made: 0, spoke: 0 })
    Object.assign(one.box, { all: () => { throw new Error('made up') } })
    let sent: unknown; try { sent = await told(answer(NEW)) } catch { sent = 'nothing' }
    expect(sent === 'nothing').toBe(true)
    await one.w.keep.close?.()
  }, 60_000)
})
