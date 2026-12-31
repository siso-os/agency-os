// What needs somebody's yes first, on the real server and a real SQLite file: held, answered, made once, and written in Bedrock's book.
// The last part tries to get round it, first by the front door and then with SQL.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Bill, type Change, type Deed, type Gate, type Held, type Kind, type Kinds, type Person, type Row, type Table } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { WAITS_FOR } from '../workspace/src/server/book.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { meets, needsYes, putTo } from '../workspace/src/yes/gate.ts'

const folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const GOODS: Table = { id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 9, by: 'ann', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'number' }, { id: 'note', name: 'Note', type: 'text' }] }
const TEA: Row = { id: 'tea', table: 'goods', order: 1, values: { name: 'Tea', price: 40 }, by: 'ann', at: 1, made: 1 }
const BILL: Bill = { id: 'bill', way: 'in', number: '7', who: 'Quay', lines: [{ id: 'l', words: 'Work', count: 1, price: 600_000 }], tax: '0', currency: 'GBP', sent: '2026-01-01', due: '2026-01-02', state: 'draft', by: 'bob', at: 1 }
const GATE = (part: Partial<Gate>): Gate => ({ id: newId(), on: 'row', table: 'goods', does: 'change', fields: ['price'], who: 'owner', by: 'ann', at: 1, ...part })
/** Ann owns it. Mia is Bob's boss, and Cy works here too. Scout is an agent that may do a good deal. */
const first = (gate: Gate[], more: Partial<Held> = {}) => (): Held => { const held = bare({ name: 'Team', currency: 'GBP' }, { id: 'ann', name: 'Ann' }); return { ...held, person: [...held.person!, PERSON('mia'), PERSON('bob', { boss: 'mia' }), PERSON('cy'), PERSON('scout', { agent: true, may: { rows: 'alone' } }), ...(more.person ?? [])], table: [GOODS], row: [TEA], bill: [BILL], gate } }
async function open(gates: Gate[], more?: Partial<Held>) { const data = mkdtempSync(join(tmpdir(), 'os-yes-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first: first(gates, more) }); opened.push(os); return Object.assign(os, { data }) }
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null, id = newId()): Change => ({ id, of, item: (now ?? was)!.id, was, now, by: 'x', at: 1 })
const priced = (os: Served, price: number, by = 'bob', id?: string) => { const tea = os.box.one('row', 'tea')!; return edit('row', tea, { ...tea, values: { ...tea.values, price }, by }, id) }
const price = (os: Served) => os.box.one('row', 'tea')!.values.price
const waits = (os: Served) => os.box.all('deed').filter((one) => one.state === 'asks')
/** What a page sends when somebody presses yes, or no. */
const yes = (os: Served, who: string, deed: Deed, words?: string) => os.write(who, (deed.needs ?? 1) - (deed.yes?.length ?? 0) > 1 ? [edit('deed', deed, { ...deed, yes: [...(deed.yes ?? []), { by: who, at: 5 }] })] : [...deed.changes.map((one) => { const here = os.box.one(one.of, one.item) ?? null; return { ...one, id: newId(), was: one.was && here, now: one.now && here ? { ...here, ...one.now } as never : one.now } }), edit('deed', deed, { ...deed, state: 'done', said: { by: who, at: 5, ...(words ? { words } : {}) } })])
const no = (os: Served, who: string, deed: Deed, words = 'Too much') => os.write(who, [edit('deed', deed, { ...deed, state: 'no', said: { by: who, at: 5, words } })])
const book = (os: { data: string }) => { const base = new DatabaseSync(join(os.data, 'business.db')); try { return base.prepare('SELECT kind, state, proposer, approvers, needs FROM approval_state ORDER BY at, version').all().map((one) => ({ ...one })) } finally { base.close() } }

describe('a step that needs a yes', () => {
  it('is held, whoever sends it, and made when the right person says yes, once, in the name of whoever wanted it', async () => {
    const os = await open([GATE({})]), step = priced(os, 55)
    const asked = await os.write('bob', [step])
    expect(asked?.message).toBe('This waits for a yes from Ann.')
    expect(price(os)).toBe(40)
    expect(waits(os)).toMatchObject([{ id: asked!.deed, by: 'bob', needs: 1, changes: [{ of: 'row', item: 'tea' }] }])
    // The answer got lost on the way and the page sends it again: it still waits once.
    expect((await os.write('bob', [step]))?.deed).toBe(asked!.deed); expect(waits(os)).toHaveLength(1)
    await yes(os, 'ann', waits(os)[0]!)
    expect(price(os)).toBe(55); expect(os.box.one('row', 'tea')!.by).toBe('bob'); expect(waits(os)).toHaveLength(0)
    expect(book(os)).toEqual([{ kind: 'rule', state: 'done', proposer: 'bob', approvers: '["ann"]', needs: 1 }])
  })
  it('lets through what the sentence is not about, and whoever may say yes themselves', async () => {
    const os = await open([GATE({})]), tea = os.box.one('row', 'tea')!
    expect(await os.write('bob', [edit('row', tea, { ...tea, values: { ...tea.values, note: 'Green' }, by: 'bob' })])).toBeNull()
    expect(await os.write('ann', [priced(os, 60, 'ann')])).toBeNull(); expect(price(os)).toBe(60); expect(book(os)).toEqual([])
  })
  it('is not made by a no, by its own maker, by somebody the sentence does not name, or by an agent', async () => {
    const os = await open([GATE({ who: 'above' })]); await os.write('bob', [priced(os, 55)]); const [deed] = waits(os)
    expect(putTo(os.box, deed!)).toEqual(['mia'])
    for (const who of ['bob', 'cy', 'scout']) await expect(yes(os, who, deed!), who).rejects.toThrow()
    expect(price(os)).toBe(40); expect(book(os)).toMatchObject([{ state: 'waiting' }])
    await no(os, 'mia', deed!)
    expect(price(os)).toBe(40); expect(book(os)).toMatchObject([{ state: 'rejected' }])
    await expect(yes(os, 'mia', os.box.one('deed', deed!.id)!)).rejects.toThrow()
  })
  it('takes two when the sentence says so, an owner’s own word being one of them, and never the same one twice', async () => {
    const os = await open([GATE({ two: true })], { person: [PERSON('olga', { access: 'owner' }), PERSON('oz', { access: 'owner' })] })
    await os.write('ann', [priced(os, 70, 'ann')]); expect(waits(os)[0]).toMatchObject({ needs: 1 })
    await yes(os, 'olga', waits(os)[0]!); expect(price(os)).toBe(70)
    await os.write('bob', [priced(os, 80)]); let deed = waits(os)[0]!; expect(deed.needs).toBe(2)
    await yes(os, 'olga', deed); expect(price(os)).toBe(70); deed = waits(os)[0]!; expect(deed.yes).toMatchObject([{ by: 'olga' }])
    await expect(yes(os, 'olga', deed)).rejects.toThrow()
    await yes(os, 'oz', deed); expect(price(os)).toBe(80)
    expect(book(os).map((one) => [one.state, one.approvers])).toEqual([['done', '["olga"]'], ['done', '["olga","oz"]']])
  })
  it('does not go through when somebody has changed the same thing since, and does when it was another part of it', async () => {
    const os = await open([GATE({})]); await os.write('bob', [priced(os, 55)]); const deed = waits(os)[0]!
    const tea = os.box.one('row', 'tea')!; await os.write('cy', [edit('row', tea, { ...tea, values: { ...tea.values, note: 'Green' }, by: 'cy' })])
    await os.write('ann', [priced(os, 45, 'ann')])
    await expect(yes(os, 'ann', deed)).rejects.toThrow(/has changed it since/); expect(price(os)).toBe(45)
    await os.write('bob', [priced(os, 55)]); const again = waits(os).at(-1)!
    // What they want now stands in the place of what they wanted before.
    expect(waits(os)).toHaveLength(1)
    await yes(os, 'ann', again); expect(os.box.one('row', 'tea')!.values).toEqual({ name: 'Tea', price: 55, note: 'Green' })
  })
  it('stands in the place of an older question of the same person about the same thing, and can be let go', async () => {
    const os = await open([GATE({})]); await os.write('bob', [priced(os, 55)]); await os.write('bob', [priced(os, 58)])
    expect(waits(os)).toHaveLength(1); expect(waits(os)[0]!.changes[0]!.now).toMatchObject({ values: { price: 58 } })
    const deed = waits(os)[0]!; await expect(os.write('cy', [edit('deed', deed, { ...deed, state: 'back', said: { by: 'cy', at: 5 } })])).rejects.toThrow()
    await os.write('bob', [edit('deed', deed, { ...deed, state: 'back', said: { by: 'bob', at: 5 } })])
    expect(waits(os)).toHaveLength(0); expect(book(os).map((one) => one.state)).toEqual(['withdrawn', 'withdrawn'])
  })
  it('waits a month and no longer', async () => {
    const os = await open([GATE({})]); await os.write('bob', [priced(os, 55)]); const deed = waits(os)[0]!, real = Date.now
    try { Date.now = () => real() + WAITS_FOR + 1_000; await expect(yes(os, 'ann', deed)).rejects.toThrow(/waited too long/) } finally { Date.now = real }
    expect(price(os)).toBe(40)
  })
  it('holds an agent the same way, and tells it so', async () => {
    const os = await open([GATE({ who: 'above' })]), before = { ...TEA }
    const asked = await os.write('scout', [priced(os, 55, 'scout')]); expect(asked).not.toBeNull(); expect(price(os)).toBe(40)
    await yes(os, 'ann', waits(os)[0]!); expect(price(os)).toBe(55)
    expect(book(os)).toMatchObject([{ state: 'done', proposer: 'scout', approvers: '["ann"]' }]); expect(before.values.price).toBe(40)
    expect(needsYes(os.box, 'scout', [priced(os, 90)])).toMatchObject({ needs: 1 }); expect(typeof act).toBe('function')
  })
})

describe('what a sentence is about', () => {
  const world = async () => (await open([])).box
  it('knows a large invoice that goes out from a small one, a draft, and one in other money', async () => {
    const box = await world(), gate = GATE({ on: 'send', over: 500_000 }), sent = { ...BILL, state: 'sent' as const }, small = { ...sent, lines: [{ ...BILL.lines[0]!, price: 500_000 }] }
    const about = (was: Bill | null, now: Bill | null, one = gate) => meets(box, one, { of: 'bill', item: 'bill', was, now })
    expect([about(BILL, sent), about(null, sent), about(BILL, small), about(null, BILL), about(BILL, { ...small, currency: 'USD' }), about(sent, { ...sent, state: 'paid' })]).toEqual([true, true, false, false, true, false])
    const cancel = GATE({ on: 'cancel' }); expect([about(sent, { ...sent, state: 'void' }, cancel), about(sent, null, cancel), about(BILL, null, cancel), about(BILL, sent, cancel)]).toEqual([true, true, false, false])
  })
  it('knows a row that goes, comes and changes, and only rows like this', async () => {
    const box = await world(), about = (part: Partial<Gate>, was: Row | null, now: Row | null) => meets(box, GATE({ fields: undefined, ...part }), { of: 'row', item: 'tea', was, now }), dear = { ...TEA, values: { ...TEA.values, price: 400 } }
    expect([about({ does: 'gone' }, TEA, null), about({ does: 'gone' }, TEA, { ...TEA, bin: 5 }), about({ does: 'gone' }, TEA, dear)]).toEqual([true, true, false])
    expect([about({ does: 'new' }, null, TEA), about({ does: 'new' }, TEA, dear), about({ does: 'new', table: 'other' }, null, TEA)]).toEqual([true, false, false])
    const over = { tests: [{ field: 'price', is: 'over', value: 100 }] as Gate['tests'] }
    expect([about(over, TEA, dear), about(over, TEA, { ...TEA, values: { ...TEA.values, price: 50 } }), about({}, TEA, { ...TEA, order: 4 })]).toEqual([true, false, false])
  })
})

describe('getting round it', () => {
  it('is not done by saying it is agreed already, by taking the sentence away, or by hiding the edit in another', async () => {
    const os = await open([GATE({ id: 'g', two: true })], { person: [PERSON('olga', { access: 'owner' })] }), gate = os.box.one('gate', 'g')!
    const forged: Deed = { id: 'mine', by: 'bob', at: 5, tool: 'step', told: '', state: 'done', changes: [priced(os, 1)], said: { by: 'ann', at: 5 } }
    await expect(os.write('bob', [edit('deed', null, forged), priced(os, 1)])).rejects.toThrow()
    expect((await os.write('ann', [edit('gate', gate, null)]))?.message).toMatch(/Olga/); expect(os.box.one('gate', 'g')).toBeTruthy()
    expect((await os.write('ann', [edit('gate', gate, { ...gate, off: true })]))?.message).toMatch(/Olga/)
    await expect(os.write('bob', [edit('gate', gate, { ...gate, off: true })])).rejects.toThrow(/owner/)
    expect(await os.write('bob', [edit('row', null, { ...TEA, id: 'mint', by: 'bob' }), priced(os, 1)])).not.toBeNull(); expect(price(os)).toBe(40); expect(os.box.one('row', 'mint')).toBeUndefined()
    const deed = waits(os).find((one) => one.by === 'bob')!
    await expect(os.write('bob', [edit('deed', deed, { ...deed, needs: 0 })])).rejects.toThrow()
    await expect(os.write('bob', [edit('deed', deed, { ...deed, yes: [{ by: 'ann', at: 5 }] })])).rejects.toThrow()
    await expect(os.write('ann', [edit('deed', deed, { ...deed, changes: [priced(os, 2)], yes: [{ by: 'ann', at: 5 }] })])).rejects.toThrow()
  })
  it('is refused by the database itself, whoever writes to the file', async () => {
    const os = await open([GATE({})]); await os.write('bob', [priced(os, 55)])
    const base = new DatabaseSync(join(os.data, 'business.db')), [{ id }] = base.prepare('SELECT id FROM approval_proposal').all() as [{ id: string }], put = (actor: string, human: number) => () => base.prepare("INSERT INTO approval_decision (scope, proposal_id, actor, actor_human, verdict) VALUES ('house', ?, ?, ?, 'approve')").run(id, actor, human)
    expect(put('bob', 1)).toThrow(/APPROVAL_SELF/); expect(put('scout', 0)).toThrow(/APPROVAL_HUMAN/)
    expect(() => base.prepare('INSERT INTO approval_start (scope, proposal_id, actor) VALUES (?, ?, ?)').run('house', id, 'bob')).toThrow(/APPROVAL_NOT_READY/)
    expect(() => base.exec("UPDATE approval_proposal SET needs = 0")).toThrow(/APPROVAL_FIXED/); base.close()
  })
  it('writes nothing of a step when the book says no to it', async () => {
    const os = await open([GATE({})]); await os.write('bob', [priced(os, 55)]); const deed = waits(os)[0]!, base = new DatabaseSync(join(os.data, 'business.db')); const [{ id }] = base.prepare('SELECT id FROM approval_proposal').all() as [{ id: string }]
    base.prepare("INSERT INTO approval_decision (scope, proposal_id, actor, actor_human, verdict, reason) VALUES ('house', ?, 'mia', 1, 'reject', 'No')").run(id)
    const lines = base.prepare('SELECT COUNT(*) AS n FROM log').get()!.n
    await expect(yes(os, 'ann', deed)).rejects.toThrow(/settled already/); expect(price(os)).toBe(40); expect(base.prepare('SELECT COUNT(*) AS n FROM log').get()!.n).toBe(lines); base.close()
  })
})

describe('every other yes stands in the same book', () => {
  it('writes down days off, a week, a bill to pay and what an agent asked', async () => {
    const os = await open([])
    await os.write('bob', [edit('leave', null, { id: 'off', who: 'bob', from: '2026-02-02', until: '2026-02-03', kind: 'holiday', state: 'asked', at: 1 })]); const off = os.box.one('leave', 'off')!
    await os.write('mia', [edit('leave', off, { ...off, state: 'yes', by: 'mia', at: 2 })])
    const pay: Bill = { ...BILL, id: 'pay', way: 'out', state: 'sent' }; await os.write('bob', [edit('bill', null, pay)])
    await os.write('ann', [edit('bill', pay, { ...pay, yes: { by: 'ann', at: 3 } })])
    const deed: Deed = { id: 'd', by: 'scout', at: 4, tool: 'change_row', told: 'x', state: 'asks', changes: [priced(os, 41, 'scout')] }; await os.write('scout', [edit('deed', null, deed)]); await yes(os, 'ann', os.box.one('deed', 'd')!)
    expect(price(os)).toBe(41)
    expect(book(os).map((one) => [one.kind, one.state, one.proposer, one.approvers])).toEqual([['leave', 'done', 'bob', '["mia"]'], ['bill', 'done', 'bob', '["ann"]'], ['agent', 'done', 'scout', '["ann"]']])
  })
})
