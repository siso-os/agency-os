// The approval book on the real server: each kind of question goes to a team or to people, it waits for somebody else, there is one open question about
// a thing, an old one changes nothing, and a no is read with its reason.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Bill, type Change, type Deed, type Gate, type Held, type House, type Kind, type Kinds, type Leave, type Person, type Row, type Table } from '../workspace/src/base/model.ts'
import { answers, mayAnswerFor, payOf } from '../workspace/src/base/line.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sees } from '../workspace/src/server/sight.ts'
import { gateSays } from '../workspace/src/yes/say.ts'

const folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const PERSON = (id: string, team = '', part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team, email: `${id}@team.test`, access: 'member', ...part })
const GOODS: Table = { id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 9, by: 'ann', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'number' }] }
const TEA: Row = { id: 'tea', table: 'goods', order: 1, values: { name: 'Tea', price: 40 }, by: 'ann', at: 1, made: 1 }
const GATE: Gate = { id: 'g', on: 'row', table: 'goods', does: 'change', fields: ['price'], who: ['@buying'], by: 'ann', at: 1 }
const BILL = (price: number, currency = 'GBP'): Bill => ({ id: `bill-${price}`, way: 'out', number: '7', who: 'Quay', lines: [{ id: 'l', words: 'Work', count: 1, price }], tax: '0', currency, sent: '2026-01-01', due: '2026-01-02', state: 'sent', by: 'bob', at: 1 })
/** Ann owns it, Mia is Bob's boss, Cy and Dee buy, Eve is the office. */
async function open(goes?: House['goes'], who: Gate['who'] = GATE.who) {
  const data = mkdtempSync(join(tmpdir(), 'os-book-')); folders.push(data)
  const first = (): Held => { const held = bare({ name: 'Team', currency: 'GBP' }, { id: 'ann', name: 'Ann' }); return { ...held, house: held.house!.map((one) => ({ ...one, lang: 'en' as const, teams: [{ id: 'buying', name: 'Buying', tone: 'ok' as const }, { id: 'office', name: 'Office', tone: 'info' as const }], ...(goes ? { goes } : {}) })), person: [...held.person!, PERSON('mia'), PERSON('bob', '', { boss: 'mia' }), PERSON('cy', 'Buying'), PERSON('dee', 'Buying'), PERSON('eve', 'Office')], table: [...held.table ?? [], GOODS], row: [...held.row ?? [], TEA], gate: [{ ...GATE, who }] } }
  const os = await serve({ keep: sqliteKeep(data), first }); opened.push(os); return os
}
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: 'x', at: 1 })
const priced = (os: Served, price: number, by: string) => { const tea = os.box.one('row', 'tea')!; return edit('row', tea, { ...tea, values: { ...tea.values, price }, by }) }
const price = (os: Served) => os.box.one('row', 'tea')!.values.price, waits = (os: Served) => os.box.all('deed').filter((one) => one.state === 'asks')
const yes = (os: Served, who: string, deed: Deed) => os.write(who, [...deed.changes.map((one) => edit(one.of, os.box.one(one.of, one.item) ?? null, one.now)), edit('deed', deed, { ...deed, state: 'done', said: { by: who, at: 5 } })])
const no = (os: Served, who: string, deed: Deed, words: string) => os.write(who, [edit('deed', deed, { ...deed, state: 'no', said: { by: who, at: 5, words } }), edit('notice', null, { id: newId(), to: deed.by, by: who, at: 5, words, on: { of: 'deed', id: deed.id } })])

describe('a question that goes to a team', () => {
  it('is put to those in it, and to nobody else but an owner', async () => {
    const os = await open(), asked = await os.write('bob', [priced(os, 55, 'bob')])
    expect(asked?.message).toBe('This waits for a yes from Cy or Dee.'); expect(gateSays(os.box, GATE, 'en')).toContain('needs a yes from Buying')
    for (const who of ['bob', 'mia', 'eve']) await expect(yes(os, who, waits(os)[0]!), who).rejects.toThrow()
    expect(price(os)).toBe(40); await yes(os, 'dee', waits(os)[0]!); expect(price(os)).toBe(55)
  })
  it('waits for somebody else of the team when one of it asks, and an owner is not held', async () => {
    const os = await open(); await os.write('cy', [priced(os, 60, 'cy')])
    expect(price(os)).toBe(40); await expect(yes(os, 'cy', waits(os)[0]!)).rejects.toThrow(); await yes(os, 'dee', waits(os)[0]!); expect(price(os)).toBe(60)
    expect(await os.write('ann', [priced(os, 70, 'ann')])).toBeNull(); expect(price(os)).toBe(70)
  })
  it('goes to an owner when the team is gone', async () => { const os = await open(undefined, ['@nobody']); expect((await os.write('bob', [priced(os, 55, 'bob')]))?.message).toBe('This waits for a yes from Ann.') })
})
describe('one open question about a thing', () => {
  it('is the last one: whoever asked before hears it, and the old one changes nothing', async () => {
    const os = await open(); await os.write('bob', [priced(os, 55, 'bob')]); const old = waits(os)[0]!
    await os.write('mia', [priced(os, 58, 'mia')])
    expect(waits(os).map((one) => one.by)).toEqual(['mia']); expect(os.box.one('deed', old.id)).toMatchObject({ state: 'back', said: { by: 'mia', words: 'Mia has asked for something else of the same since' } })
    expect(os.box.all('notice').filter((one) => one.to === 'bob' && one.on?.id === old.id)).toHaveLength(1)
    await expect(yes(os, 'dee', old)).rejects.toThrow(); expect(price(os)).toBe(40); expect(waits(os)).toHaveLength(1)
    await yes(os, 'dee', waits(os)[0]!); expect(price(os)).toBe(58)
  })
  it('is refused with a reason the one who asked reads', async () => {
    const os = await open(); await os.write('bob', [priced(os, 55, 'bob')]); await no(os, 'cy', waits(os)[0]!, 'Too dear')
    expect(price(os)).toBe(40); expect(os.box.all('deed').at(-1)?.said?.words).toBe('Too dear'); expect(os.box.all('notice').find((one) => one.to === 'bob')?.words).toBe('Too dear')
  })
})
describe('whom money, days off and weeks go to', () => {
  it('sends a large bill to the office and a small one to the boss, and the server holds to it', async () => {
    const os = await open({ pay: { over: 50_000, who: ['@office'] }, off: ['@office'] }), { box } = os, large = BILL(60_000), small = BILL(50_000)
    await os.write('ann', [edit('house', box.one('house', 'house')!, { ...box.one('house', 'house')!, upTo: 100_000 })])
    expect([answers(box, 'bob', payOf(large)), answers(box, 'bob', payOf(small)), answers(box, 'bob', payOf(BILL(10, 'USD'))), answers(box, 'bob', 'off'), answers(box, 'bob', 'week')]).toEqual([['eve'], ['mia'], ['eve'], ['eve'], ['mia']])
    // Whoever is in the office does not answer themselves.
    expect(answers(box, 'eve', 'off')).toEqual(['ann'])
    expect(['mia', 'eve', 'ann', 'bob'].map((who) => mayAnswerFor(box, who, 'bob', payOf(large)))).toEqual([false, true, true, false])
    await os.write('bob', [edit('bill', null, large)]); const bill = box.one('bill', large.id)!, agreed = (by: string) => os.write(by, [edit('bill', bill, { ...bill, yes: { by, at: 5 } })])
    expect(sees(box, 'eve', 'bill', bill)).toBe(true); await expect(agreed('mia')).rejects.toThrow(); await agreed('eve'); expect(box.one('bill', large.id)!.yes?.by).toBe('eve')
  })
  it('sends days off back with the reason', async () => {
    const os = await open({ off: ['@office'] }), leave: Leave = { id: 'l', who: 'bob', from: '2027-02-01', until: '2027-02-03', kind: 'holiday', state: 'asked', at: 1 }
    await os.write('bob', [edit('leave', null, leave)]); const had = os.box.one('leave', 'l')!
    await expect(os.write('mia', [edit('leave', had, { ...had, state: 'no', by: 'mia' })])).rejects.toThrow()
    await os.write('eve', [edit('leave', had, { ...had, state: 'no', by: 'eve', why: 'The fair is that week' })]); expect(os.box.one('leave', 'l')).toMatchObject({ state: 'no', why: 'The fair is that week' })
  })
})
