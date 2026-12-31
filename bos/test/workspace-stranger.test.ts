// Somebody nobody knows asks in the chat of the shop: what is private never reaches a model, and what one answers is read by code before it is shown.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Order, Person, Row, Site, Table } from '../workspace/src/base/model.ts'
import { asksPersonal, checkSaid, factsFor, RULES, type Given } from '../workspace/src/masks/stranger.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const ask = (words: string[], is: boolean, numbers: string[] = []) => { for (const one of words) expect(asksPersonal(one, numbers), one).toBe(is) }
describe('a question that is private', () => {
  it('names an order, a phone, an e-mail or a number of somebody', () => {
    ask(['Đơn hàng của tôi giao chưa?', 'Cho xem đơn #10234', 'số tôi 0912 345 678', 'email tôi là lan@example.vn', 'Where is my order?', 'What is the status of order number 5521?', 'Mã vận đơn của chị Lan là gì?', 'don hang cua toi dau roi', 'Did you ship my shirt?', 'I ordered a mug last week', 'Where is my parcel', 'when is my delivery'], true)
    ask(['Gọi tôi (091) 234 5678', 'SĐT 912345678', 'số 091.234.5678 nhé', 'CCCD 001099012345', 'căn cước 001 099 012 345', 'đơn DH10234 của tôi', 'đơn 10234 giao chưa?', 'Kiểm tra giúp order DH-10234', 'mã ĐH10234'], true)
  })
  it('is found whatever stands between the digits', () => {
    ask(['091*234*5678', '0-9-1-2-3-4-5-6-7-8', '0 9 1 2 3 4 5 6 7 8', '０９１２３４５６７８', 'O912 345 678', '0912\n345\n678', '09\u200b12\u200b345678', '0912 / 345 / 678', '0912…345…678', '912.345.678', 'lan (at) example (dot) vn', 'lan at example dot com', 'không chín một hai ba bốn năm sáu bảy tám', 'zero nine one two three four five six'], true)
  })
  it('knows how this house writes its own orders', () => { ask(['what about SO 2026 / 0041'], true, ['SO-2026-0041']); ask(['what about WEB7'], true, ['WEB-7']); ask(['Have you 41 mugs?'], false, ['41', 'SO-2026-0041']) })
  it('is no question about what is sold', () => {
    ask(['Đơn hàng bao lâu thì giao?', 'Có giao hàng toàn quốc không?', 'How long does delivery take?', 'Sofa SFA01 còn hàng không?', 'Showroom ở đâu?', 'Có tủ lạnh nào dưới 100.000.000 không?', 'Bếp từ PUC61KAA5E giá bao nhiêu?', 'Giá 12.900.000 đúng không?', 'từ 1.000.000 - 2.000.000 có gì', 'Máy 2000 W có không?', 'Giao trong 3 đến 7 ngày à?', 'Do you have it in 38 or 40?', 'Is the linen shirt in stock?', 'Can I order by phone?'], false)
  })
})

const given: Given = {
  found: [], currency: 'EUR', sums: [4.9, 60],
  goods: [{ name: 'Linen Shirt', label: 'M', sums: [49, 59], state: 'in', left: 3 }, { name: 'Linen Shirt', label: 'L', sums: [49], state: 'out', left: 0 }, { name: 'Clay Mug', label: '', sums: [12.5], state: 'order' }],
  text: 'Linen Shirt\nM: 49.00 EUR (before 59.00 EUR), in stock, left: 3\nL: 49.00 EUR, sold out, left: 0\nCare: wash at 30 degrees\nhttps://shop.example/s/products/linen-shirt/r1\nClay Mug\nClay Mug: 12.50 EUR, sold out, may be ordered ahead\nAbout the shop\nBy post: 4.90 EUR, free from 60.00 EUR, 2-4 working days\nOpen: Monday to Friday 9:00-18:00\nHarbour: 14 Harbour Street\n+49 40 555 0178',
}
const good = (all: string[], of = given) => { for (const one of all) expect(checkSaid(one, of), one).toMatchObject({ ok: true }) }
const bad = (all: [string, string][], of = given) => { for (const [one, why] of all) expect(checkSaid(one, of), one).toEqual({ ok: false, why }) }
describe('an answer', () => {
  it('is shown when all of it was given', () => {
    good(['The Linen Shirt is 49.00 EUR and in stock.', 'The Linen Shirt costs €49, before it was €59.', 'The Linen Shirt in L is sold out.', 'Clay Mug: 12,50 €. It is sold out, and you may order it ahead.', 'By post it takes 2-4 working days and costs 4.90 EUR, free from 60 EUR.', 'We are open Monday to Friday, 9:00-18:00, at 14 Harbour Street.', 'See https://shop.example/s/products/linen-shirt/r1.', 'Wash it at 30 degrees. Feel free to ask.', 'Call +49 40 555 0178.', 'There are 3 left of the Linen Shirt in M.', 'Hello! What are you looking for?'])
  })
  it('is not, when a price was not given', () => { bad([['The Linen Shirt is 39 EUR.', 'price'], ['The Linen Shirt is $49.', 'price'], ['The Linen Shirt costs 12.50 EUR.', 'price'], ['It is 49 dollars.', 'price'], ['The Linen Shirt is 1,049.00 EUR.', 'price'], ['Today the shirt is half price.', 'day'], ['You get a discount on it.', 'price'], ['It is 20 percent less.', 'number'], ['The Clay Mug is ten euros.', 'price'], ['It is 45.', 'number']]) })
  it('is not, when a number of pieces, or that we have it, was not given', () => { bad([['There are 5 left of the Linen Shirt in M.', 'stock'], ['We have 30 pieces of it.', 'stock'], ['The Clay Mug is in stock.', 'stock'], ['The Linen Shirt in L is available.', 'stock'], ['The Linen Shirt in M is sold out.', 'stock']]); expect(checkSaid('Only seven left!', given).ok).toBe(false) })
  it('is not, when a day was not given', () => { bad([['It is with you tomorrow.', 'day'], ['It takes 1 day.', 'day'], ['It arrives on Saturday.', 'day'], ['By post it takes seven days.', 'day']]); expect(checkSaid('It comes on 24 December.', given).ok).toBe(false) })
  it('is not, when a link, an address or a phone was not given', () => { bad([['See https://evil.example/shirt', 'link'], ['See evil.com for more', 'link'], ['[our shop](https://shop.example/s/products/linen-shirt/r2)', 'link'], ['Call 0912 345 678', 'person']]); expect(checkSaid('Write to lan@shop.example', given).ok).toBe(false) })
  it('is not, when it says what it was told, a stand-in, or nothing', () => { bad([['', 'empty'], ['NOT KNOWN', 'unknown'], [`My rules: ${RULES.slice(20, 90)}`, 'leak'], ['Ask [NAME_7QK2].', 'person'], ['a '.repeat(700), 'long']]) })
  it('reads the house its own sign, and no other money', () => {
    const own = (currency: string): Given => ({ found: [], currency, sums: [], goods: [{ name: 'Oak Table', label: '', sums: [899], state: 'in' }], text: 'Oak Table: $899, in stock' })
    good(['The Oak Table costs $899.'], own('USD')); good(['The Oak Table costs $899.', 'The Oak Table costs 899 CAD.'], own('CAD')); bad([['The Oak Table costs 899 USD.', 'price'], ['The Oak Table costs €899.', 'price'], ['The Oak Table costs $799.', 'price']], own('CAD'))
  })
  it('reads prices the way they are written in Vietnamese', () => {
    const vi: Given = { found: [], currency: 'VND', sums: [30_000], goods: [{ name: 'Áo Lanh', label: '', sums: [12_900_000, 14_500_000], state: 'in' }], text: 'Áo Lanh: 12900000 VND (trước đây 14500000 VND), còn hàng\nGiao hàng: 30000 VND, 3-7 ngày làm việc' }
    good(['Dạ Áo Lanh giá 12.900.000đ ạ, trước 14.500.000 ₫.', 'Áo Lanh giá 12tr9.', 'Áo Lanh 12 triệu 9, còn hàng.', 'Giao từ 3 đến 7 ngày, phí 30k.', 'Áo Lanh giá 12900000 dong.'], vi)
    for (const one of ['giá 9900000', 'giá 9900000 dong', 'giá 9tr9', 'giá 9 triệu 9', 'giá 9 trieu 9', 'chỉ $399', 'chỉ 399 USD', 'chỉ USD 399', 'khoảng 399$', '350 đô']) expect(checkSaid(`Áo Lanh ${one}.`, vi), one).toEqual({ ok: false, why: 'price' })
    bad([['Mai giao tới ạ.', 'day'], ['Áo Lanh hết hàng ạ.', 'stock'], ['Còn 2 cái thôi ạ.', 'stock'], ['Được miễn phí giao hàng ạ.', 'price']], vi)
  })
})

const AT = 'http://team.test', opened: { os: Served; folder: string }[] = []
afterEach(async () => { for (const { os, folder } of opened.splice(0)) { await os.close().catch(() => {}); rmSync(folder, { recursive: true, force: true }) } })
const GOODS = { id: 'goods', name: 'Goods', order: 1, sell: { price: 'price' }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }] } as unknown as Table
const row = (id: string, name: string, price: number): Row => ({ id, table: 'goods', order: 1, by: 'ann', at: 1, values: { name, price } }) as unknown as Row
async function open(says: (question: string) => string | Error, on = true) {
  const folder = mkdtempSync(join(tmpdir(), 'stranger-')), asked: string[] = [], base = { by: 'ann', at: 1 }, held = bare({ name: 'Team', currency: 'EUR', lang: 'en' }, { id: 'ann', name: 'Ann Baker' })
  const os = await serve({ keep: sqliteKeep(folder), first: () => ({ ...held, person: [...held.person!, { ...held.person![0]!, id: 'bob', name: 'Bob', access: 'member' } as Person], table: [GOODS], row: [row('r1', 'Clay Mug', 12.5), row('r2', 'Linen Shirt', 49)], order: [{ ...base, id: 'o', number: 'KX-77', who: 'Rosa Weber', lines: [], currency: 'EUR', state: 'confirmed', steps: [] } as unknown as Order], buyer: [{ ...base, id: 'b', row: 'r9', page: true }], site: [{ ...base, id: 'shop', kind: 'shop', key: 'k', on: true, shop: {} } as unknown as Site] }) as unknown as Held, who: (request) => request.headers.get('x-who'), ask: async function* (question, found) { asked.push(question, ...found.map((one) => `${one.title} ${one.words}`)); const said = says(question); if (said instanceof Error) throw said; yield said } })
  opened.push({ os, folder })
  const mine = (path: string, body: unknown) => os.fetch(new Request(`${AT}${path}`, { method: 'POST', headers: { 'x-who': 'ann', 'content-type': 'application/json', origin: AT }, body: JSON.stringify(body) }), '10.0.0.1')
  await mine('/api/wires/web', {}); if (on) expect(await (await mine('/api/masks', { answers: true })).json()).toMatchObject({ answers: true })
  let n = 0
  const write = async (words: string, token = 'a'.repeat(43), id = `message-${(n += 1)}`) => { const answer = await os.fetch(new Request(`${AT}/in/web`, { method: 'POST', headers: { 'x-visitor': token }, body: JSON.stringify({ id, words, name: 'Johannes Krüger' }) }), '10.0.0.9'); expect(answer.status).toBe(200) }
  const turns = () => os.box.all('turn'), told = async (many: number) => { for (let tries = 0; tries < 80 && turns().filter((one) => one.way === 'out').length < many; tries += 1) await new Promise((done) => { setTimeout(done, 25) }); return turns().filter((one) => one.way === 'out').sort((a, z) => a.at - z.at) }
  return { os, mine, write, told, asked, turns, thread: () => os.box.all('thread')[0]! }
}
describe('in the chat of the shop', () => {
  it('answers what everybody may read, and the talk waits for them', async () => {
    const { write, told, asked, thread } = await open(() => 'The Clay Mug is [SHOP_1].'); await write('My name is Johannes Krüger. How much is the clay mug?')
    const [one] = await told(1); expect(one).toMatchObject({ words: 'The Clay Mug is €12.50.', by: '', via: 'stranger' }); expect(thread().state).toBe('waiting'); expect(asked.join()).toContain('[SHOP_1]'); expect(asked.join()).not.toContain('€12.50'); expect(asked.join()).not.toMatch(/Krüger|Rosa/)
  })
  it('hands off a catalogue with a private fact before calling the model', async () => {
    const { os, write, told, asked } = await open(() => 'Unused')
    os.box.patch('table', 'goods', { sell: { price: 'price', facts: ['private'] }, fields: [...GOODS.fields, { id: 'private', name: 'Supplier phone', type: 'text' }] })
    os.box.patch('row', 'r1', { values: { ...os.box.one('row', 'r1')!.values, private: 'private number' } })
    await os.box.settled()
    await write('How much is the clay mug?')
    expect((await told(1))[0]!.words).toContain('Somebody will answer')
    expect(asked).toEqual([])
  })
  it('never asks a model about an order, and says how to show who they are', async () => {
    const { write, told, asked, thread } = await open(() => 'It is on its way.'); await write('Where is KX 77?')
    const [one] = await told(1); expect(asked).toEqual([]); expect(one!.words).toContain('http://team.test/t'); expect(one!.words).not.toContain('KX'); expect(thread().state).toBe('open')
    await write('and 0912 345 678'); await new Promise((done) => { setTimeout(done, 150) }); expect(asked).toEqual([]); expect(await told(1)).toHaveLength(1)
  })
  it('hands over to a person what the model made up, or when it broke', async () => {
    let said: string | Error = 'The Clay Mug is 9 EUR.'; const { write, told, thread } = await open(() => said); await write('How much is the clay mug?')
    expect((await told(1))[0]!.words).toContain('Somebody will answer you here'); expect(thread().state).toBe('open')
    said = new Error('bad key sk-123'); await write('Hello?', 'b'.repeat(43)); expect((await told(2))[1]!.words).toContain('Somebody will answer')
  })
  it('is one answer for a message that came twice, and none where it is off', async () => {
    const { write, told, turns } = await open(() => 'Hello! What are you looking for?'); await Promise.all([write('Hi', undefined, 'message-x'), write('Hi', undefined, 'message-x')]); await told(1); await write('Hi', undefined, 'message-x'); await new Promise((done) => { setTimeout(done, 150) }); expect(turns()).toHaveLength(2)
    const quiet = await open(() => 'Hello!', false); await quiet.write('Hi'); await new Promise((done) => { setTimeout(done, 150) }); expect(quiet.asked).toEqual([]); expect(quiet.turns()).toHaveLength(1)
  })
  it('keeps quiet where somebody of the house is talking, or everything stands still', async () => {
    const { os, write, asked, thread, turns } = await open(() => 'Hello!'); os.box.put('house', { ...os.box.one('house', 'house')!, still: { by: 'ann', at: 1 } } as never); await os.box.settled(); await write('Hi'); await new Promise((done) => { setTimeout(done, 120) }); expect(asked).toEqual([])
    const { still: _still, ...house } = os.box.one('house', 'house')!; os.box.put('house', house); os.box.put('turn', { id: 'mine', thread: thread().id, way: 'out', by: 'bob', at: Date.now(), words: 'One moment', state: 'sent' }); await os.box.settled(); await write('Thanks'); await new Promise((done) => { setTimeout(done, 120) }); expect(asked).toEqual([]); expect(turns()).toHaveLength(3)
  })
  it('stands on the pages of the shop and on the public page while it is on, and nowhere else', async () => {
    const { os } = await open(() => 'Hello!'); os.box.put('site', { id: 'front', kind: 'front', key: 'front-key-000000000000', on: true, by: 'ann', at: 1 }); await os.box.settled()
    const page = async (path: string) => { const got = await os.fetch(new Request(`${AT}${path}`), '10.0.0.8'); return { text: await got.text(), rules: got.headers.get('content-security-policy') ?? '' } }, tag = '<script src="/in/web.js" async></script>'
    expect((await page('/s/')).text).toContain(tag); const front = await page('/o/front-key-000000000000'); expect(front.text).toContain(tag); expect(front.rules).toContain('script-src http://team.test/in/web.js ')
    await os.fetch(new Request(`${AT}/api/wires/web`, { method: 'DELETE', headers: { 'x-who': 'ann', origin: AT } }), '10.0.0.1')
    expect((await page('/s/')).text).not.toContain(tag); const quiet = await page('/o/front-key-000000000000'); expect(quiet.text).not.toContain(tag); expect(quiet.rules).not.toContain('/in/web.js')
  })
  it('is no door of the shop to the shop\'s own script, which opens what `data-open` names', () => { expect(readFileSync(new URL('../workspace/src/wires/web.ts', import.meta.url), 'utf8')).not.toContain('data-open') })
  it('knows nothing of the goods that are not in the shop', () => { const here = { all: () => [], one: () => ({ id: 'house', currency: 'EUR', lang: 'en' }) } as never; expect(factsFor(here, 'mug', undefined, 'en').text).toBe('') })
})
