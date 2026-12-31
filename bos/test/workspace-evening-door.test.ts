// An evening live on a real server: two people take in the same page at once, two reach for the last piece, the unpaid goes back by itself, and the page a buyer pays at.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { Taken, type Change, type Evening, type Held, type Person, type Row, type Table, type TakenNumber } from '../workspace/src/base/model.ts'
import { linesIn } from '../workspace/src/evening/read.ts'
import { lapse, longer, settle, take } from '../workspace/src/evening/take.ts'
import { setHeat } from '../workspace/src/customers/heat.ts'
import { bring, pay } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { goodAt } from '../workspace/src/till/goods.ts'

const AT = 'http://shop.test', MIN = 60_000
const GOODS = { id: 'goods', name: 'Goods', order: 1, fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 'p', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'c', name: 'Count', type: 'number' }], sell: { price: 'p' }, stock: { field: 'c' }, by: 'me', at: 0 } as unknown as Table
const row = (id: string, name: string, count: number): Row => ({ id, table: 'goods', order: 1, values: { n: name, p: 10, c: count }, by: 'me', at: 0 }) as unknown as Row, person = (id: string): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'owner', at: 0 }) as unknown as Person
const EVENING: Evening = { id: 'e', name: 'Friday', state: 'on', minutes: 30, most: 10, said: [], by: 'ann', at: 1, shows: [{ id: 's1', code: 'A1', good: 'lamp' }, { id: 's2', code: 'A2', good: 'vase', price: 700 }] }

describe('an evening on the server', () => {
  let os: Served, folder = ''
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-live-')); const start = bare({ name: 'House', currency: 'EUR' }); os = await serve({ keep: sqliteKeep(folder), first: () => ({ ...start, person: [person('ann'), person('bob')], house: start.house!.map((one) => ({ ...one, me: 'ann' })), table: [GOODS], row: [row('lamp', 'Lamp', 1), row('vase', 'Vase <i>', 9)], evening: [EVENING], site: [{ id: 'shop', kind: 'shop', key: 's'.repeat(24), on: true, by: 'ann', at: 1, shop: { bank: 'Harbour Bank 1234' } }] }) as unknown as Held }) })
  afterEach(async () => { await os.close().catch(() => {}); rmSync(folder, { recursive: true, force: true }) })
  async function seat(who: string): Promise<Box> {
    const link = (await os.link(who)).split('/').at(-1), door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1'), cookie = door.headers.get('set-cookie')!.split(';')[0]!, { held } = await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie } }), '10.0.0.1')).json() as { held: Held }
    const box = new Box({ read: async () => held, write: async (changes: Change[]) => { const said = await os.fetch(new Request(`${AT}/api/changes`, { method: 'POST', headers: { cookie, origin: AT }, body: JSON.stringify({ changes }) }), '10.0.0.1'); if (said.status !== 200) { const no = (await said.json()) as { why?: string; taken?: TakenNumber[] }; throw no.taken ? new Taken(no.why ?? '', no.taken) : new Error(`${said.status} ${no.why ?? ''}`) } } } as never, held); box.me = who; return box
  }
  const says = async (box: Box) => { const said = await box.settled(); return said.state === 'refused' ? said.why : said.state === 'saved' ? 'yes' : said.state }, page = async (key: string) => { const got = await os.fetch(new Request(`${AT}/p/${key}`), '10.0.0.9'); return { status: got.status, text: await got.text() } }

  it('keeps one of two who take in the same page at once, and all of that one', async () => {
    const ann = await seat('ann'), bob = await seat('bob'), said = linesIn('Lan: A2 x2').comes; take(ann, 'e', said); take(bob, 'e', said)
    const got = [await says(ann), await says(bob)]; expect(got.filter((one) => one === 'yes')).toHaveLength(1); // whichever of the two arrives first
    expect(os.box.all('order')).toHaveLength(1); expect(os.box.one('evening', 'e')!.said).toHaveLength(1); expect(goodAt(os.box, 'vase')!.left).toBe(7)
  })
  it('keeps what both of them take in when it is not the same', async () => { const ann = await seat('ann'), bob = await seat('bob'); take(ann, 'e', linesIn('Lan: A2').comes); take(bob, 'e', linesIn('Minh: A2 x2').comes); expect([await says(ann), await says(bob)]).toEqual(['yes', 'yes']); expect(os.box.one('evening', 'e')!.said).toHaveLength(2); expect(goodAt(os.box, 'vase')!.left).toBe(6) })
  it('makes one order when two take in the same buyer at once', async () => { const ann = await seat('ann'), bob = await seat('bob'); take(ann, 'e', linesIn('Lan: A2').comes); take(bob, 'e', linesIn('Lan: A2 x2').comes); expect([await says(ann), await says(bob)]).toEqual(['yes', expect.stringMatching(/changed/)]); expect(os.box.all('order')).toHaveLength(1); const again = await seat('bob'); take(again, 'e', linesIn('Lan: A2 x2').comes); expect(await says(again)).toBe('yes'); expect(os.box.all('order').map((one) => one.lines[0]!.count)).toEqual([3]) })
  it('takes everything a buyer can write', async () => {
    const ann = await seat('ann'), does = async (text: string) => { take(ann, 'e', linesIn(text).comes); return says(ann) }, order = () => os.box.all('order')[0]!
    for (const text of ['Lan: A2 x2', 'Lan: A1', 'Lan: 0912 000 111', 'Lan: A2', 'Lan: cancel A1', 'Lan: A2 x40', 'Lan: A2?']) expect([text, await does(text)]).toEqual([text, 'yes'])
    expect(order()).toMatchObject({ state: 'confirmed', note: '0912 000 111', lines: [{ id: 's2', count: 3, price: 1000, off: { cents: 900 } }] }); expect([goodAt(os.box, 'vase')!.left, goodAt(os.box, 'lamp')!.left]).toEqual([6, 1])
    longer(ann, order().id, 10); expect(await says(ann)).toBe('yes'); settle(ann, 'e', os.box.one('evening', 'e')!.said.at(-1)!.id, { show: 's1', n: 1 }); expect(await says(ann)).toBe('yes'); expect(order().lines).toHaveLength(2)
    expect(await does('Lan: cancel A1 and A2')).toBe('yes'); expect(order().state).toBe('cancelled'); expect([goodAt(os.box, 'vase')!.left, goodAt(os.box, 'lamp')!.left]).toEqual([9, 1])
  })
  it('lets a person say how an order found us, how near somebody is, and which advert it was', async () => {
    const ann = await seat('ann'), one = newOrder(ann, { who: 'Kim', lines: [newLine({ words: 'Lamp', price: 1000, stock: 'vase' })] }); ann.put('order', one); bring(ann, one.id, 'confirmed'); bring(ann, one.id, 'over'); expect(await says(ann)).toBe('yes')
    ann.patch('order', one.id, { heard: 'friend' }); expect(await says(ann)).toBe('yes'); expect(os.box.one('order', one.id)!.heard).toBe('friend')
    const asked = newOrder(ann, { who: 'Bo', lines: [], quote: { step: 'new', until: '2030-01-01', at: 1 } }); ann.put('order', asked); setHeat(ann, [asked.id], 'warm'); expect(await says(ann)).toBe('yes'); ann.patch('order', asked.id, { quote: { ...ann.one('order', asked.id)!.quote!, likes: ['vase'], advert: 'x' } }); expect(await says(ann)).toBe('yes'); expect(os.box.one('order', asked.id)!.quote).toMatchObject({ heat: 'warm', likes: ['vase'], advert: 'x' })
    ann.patch('house', 'house', { found: { till: false, chat: true } }); expect(await says(ann)).toBe('yes'); ann.put('route', { id: 'r', code: 'abcdefg', name: 'Window', to: '/s/', for: 'window', by: 'ann', at: 1 }); expect(await says(ann)).toBe('yes')
  })
  it('gives the last piece to one of two', async () => { const ann = await seat('ann'), bob = await seat('bob'); take(ann, 'e', linesIn('Lan: A1').comes); take(bob, 'e', linesIn('Minh: A1').comes); expect([await says(ann), await says(bob)]).toEqual(['yes', expect.stringMatching(/not that much/)]); expect(os.box.all('order').filter((one) => one.state === 'confirmed')).toHaveLength(1) })
  it('shows the buyer what is theirs, thanks once it is paid, and asks for nothing once it is off', async () => {
    const ann = await seat('ann'); take(ann, 'e', linesIn('Lan: A2 x2\nMinh: A2').comes); await ann.settled(); const by = (who: string) => os.box.all('order').find((one) => one.who === who)!, lan = by('Lan'), minh = by('Minh')
    const open = await page(lan.web!.key); expect(open.status).toBe(200); expect(open.text).toContain('Harbour Bank 1234'); expect(open.text).toContain('Vase &lt;i&gt;'); expect(open.text).toContain('14.00'); expect(open.text).not.toContain('Minh')
    pay(ann, { order: lan.id, way: 'transfer', amount: 1400 }); await ann.settled(); expect((await page(lan.web!.key)).text).not.toContain('Harbour Bank')
    expect(lapse(os.box, Date.now() + 31 * MIN)).toBe(1); const off = await page(minh.web!.key); expect(off.status).toBe(200); expect(off.text).toContain('This order is off'); expect(off.text).not.toContain('Harbour Bank'); expect((await page('x'.repeat(24))).status).toBe(404)
  })
})
