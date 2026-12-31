// origin: siso build. What somebody who had not built the apps' door found when they tried to get further in it than its person: each one is done here
// again, the way they did it, at a real server. No real app and no account anywhere.
import { afterEach, describe, expect, it } from 'vitest'
import type { Change, Deed, Held, Kind, Row, Table } from '../workspace/src/base/model.ts'
import { act, ALL } from '../workspace/src/hands/deeds.ts'
import { HOURLY } from '../workspace/src/hands/fuse.ts'
import { sees } from '../workspace/src/server/sight.ts'
import type { Serving } from '../workspace/src/server/server.ts'
import { BACK, Client, connected, deedsOf, DOC, doc, GOODS, letIn, ON, presses, shop, TEA } from './workspace-apps-kit.ts'
import { came, edit, shutAll, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const FIELDS = [{ id: 'name', name: 'Name', type: 'text' }, { id: 'about', name: 'About', type: 'long' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'here', name: 'Here', type: 'number' }]
const THINGS = { id: 'things', name: 'Things', one: 'thing', icon: 'Box', order: 90, by: 'ann', at: 1, stock: { field: 'here', cost: 'cost', moves: [{ id: 'm', table: 'sales', link: 'thing', count: 'count', when: { field: 'gone', any: [] } }] }, fields: FIELDS, views: [{ id: 'v', name: 'All', kind: 'table' }] } as unknown as Table
const SALES = { id: 'sales', name: 'Sales', one: 'sale', icon: 'Box', order: 91, by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'thing', name: 'Thing', type: 'link', to: 'things' }, { id: 'count', name: 'Count', type: 'number' }, { id: 'gone', name: 'Handed over', type: 'check' }], views: [{ id: 'v', name: 'All', kind: 'table' }] } as unknown as Table
const MUG = { id: 'mug', table: 'things', order: 1, values: { name: 'Mug', price: 10, cost: 4, here: 5 }, by: 'ann', at: 1, made: 1 } as Row
const SHOP = { table: [GOODS, THINGS, SALES], row: [TEA, MUG] }
const at = (os: Os, id: string) => os.box.one('row', id)!.values, last = (os: Os, who = 'ann') => deedsOf(os, who).at(-1)!, state = (os: Os, deed: Deed) => os.box.one('deed', deed.id)!.state
async function linked(more: object = {}, rules = ON, reads = false) { const os = await shop(rules, { ...SHOP, ...more } as Partial<Held>), ann = await came(os, 'ann'), client = await connected(os, ann, reads); return { os, ann, client } }
/** As one of our agents does it, on the box of the server. */
const scout = async (os: Os, tool: string, given: Record<string, unknown>) => { const told = act(os.box, 'scout', tool, given, sees); await os.box.settled(); return told }
const waits = (os: Os, of = 'undo') => os.box.all('deed').filter((one) => one.state === 'asks' && one.tool === of)
const dear = (client: Client, values: object = { Price: 12 }) => client.tool('put_rows', { table: 'Things', rows: [{ row: 'row/mug', values }] })

describe('2. taking back what a person said yes to', () => {
  it('a price that was agreed stays until they say yes to the way back, and then it goes back', async () => {
    const { os, client } = await linked(); await dear(client, { Price: 12, Cost: 5, Here: 9 }); const deed = last(os); expect(deed.state).toBe('asks'); await presses(os, 'ann', deed); expect(at(os, 'mug')).toMatchObject({ price: 12, cost: 5 })
    const told = await client.tool('undo', { deed: `deed/${deed.id}` }); expect(at(os, 'mug')).toMatchObject({ price: 12, cost: 5 }); expect(state(os, deed)).toBe('done'); expect(told.text).toContain('waits for somebody to say yes')
    const [back] = waits(os); expect(back).toMatchObject({ by: 'ann', undoes: [deed.id], app: { name: 'Claude' } })
    await client.tool('undo', { deed: `deed/${deed.id}` }); await client.tool('undo', { since: '00:00' }); expect(waits(os)).toHaveLength(1)
    await presses(os, 'ann', back!); expect(at(os, 'mug')).toMatchObject({ price: 10, cost: 4 }); expect(state(os, deed)).toBe('back')
  })
  it('nor does an agent take one back by itself, and what nobody was asked about goes back at once', async () => {
    const { os } = await linked(); await scout(os, 'put_rows', { table: 'Things', rows: [{ row: 'row/mug', values: { Price: 12 } }] }); const deed = last(os, 'scout'); expect(deed.state).toBe('asks'); await presses(os, 'ann', deed); expect(at(os, 'mug').price).toBe(12)
    await scout(os, 'undo', { deed: `deed/${deed.id}` }); expect(at(os, 'mug').price).toBe(12); expect(waits(os)).toHaveLength(1)
    await scout(os, 'put_rows', { table: 'Goods', rows: [{ row: 'row/tea', values: { Name: 'Green tea' } }] }); expect(at(os, 'tea').name).toBe('Green tea'); await scout(os, 'undo', { deed: `deed/${last(os, 'scout').id}` }); expect(at(os, 'tea').name).toBe('Tea')
  })
  it('the server says no as well, whatever the hand would do', async () => {
    const { os, client } = await linked(); await dear(client); const deed = last(os); await presses(os, 'ann', deed); await scout(os, 'put_rows', { table: 'Things', rows: [{ row: 'row/mug', values: { Price: 15 } }] }); const theirs = last(os, 'scout'); await presses(os, 'ann', theirs)
    const row = os.box.one('row', 'mug')!, back = (one: Deed, by: string): Change[] => [edit('row', row, { ...row, values: { ...row.values, price: 10 } }), edit('deed', one, { ...one, state: 'back', said: { by, at: Date.now() } })]
    await expect(os.write('scout', back(os.box.one('deed', theirs.id)!, 'scout'))).rejects.toThrow(); expect(at(os, 'mug').price).toBe(15); expect(state(os, theirs)).toBe('done')
  })
  it('stops with the fuse, and counts as work of the hour', async () => {
    const { os } = await linked(); const rows = Array.from({ length: 6 }, (_, n) => n); for (const n of rows) await scout(os, 'put_rows', { table: 'Goods', rows: [{ values: { Name: `Good ${n}` } }] }); const made = () => os.box.all('row').filter((one) => one.table === 'goods').length; expect(made()).toBe(7)
    os.box.patch('person', 'scout', { hourly: 8 }); await scout(os, 'undo', { since: '00:00' }); expect(made()).toBe(5); expect(HOURLY).toBeGreaterThan(8)
    expect((await scout(os, 'undo', { since: '00:00' })).wrong).toBe(true); expect(made()).toBe(5)
    os.box.patch('person', 'scout', { hourly: 100, fuse: 1 }); os.box.put('deed', { id: 'no1', by: 'scout', at: Date.now(), tool: 'put_rows', state: 'no', changes: [], told: 'x', said: { by: 'ann', at: Date.now() } }); expect((await scout(os, 'undo', { since: '00:00' })).wrong).toBe(true); expect(made()).toBe(5)
  })
})

describe('3. an app never answers for its person', () => {
  const start = Date.now() + 864e5
  const DAYS = { offer: [{ id: 'cut', name: 'Haircut', order: 1, on: true, by: 'ann', at: 1, minutes: 30, who: ['ann'], books: [] }], thread: [{ id: 't1', way: 'web', who: { name: 'Mia' }, state: 'open', at: 1 }], visit: [{ id: 'v1', key: 'k'.repeat(24), offer: 'cut', day: 'd1', thread: 't1', name: 'Mia', start, end: start + 18e5, who: 'ann', zone: 'UTC', state: 'asked', at: 1 }], day: [{ id: 'd1', title: 'Mia', start, end: start + 18e5, people: ['ann'], tone: 'slate', by: 'ann' }, { id: 'd2', title: 'Fair', start: start + 36e5, end: start + 72e5, people: ['ann', 'bob'], tone: 'slate', by: 'bob' }] }
  it('a booking and an invitation wait for them, and their yes answers', async () => {
    const { os, client } = await linked(DAYS), says = () => (os.box.one('day', 'd2') as { says?: Record<string, string> }).says?.ann
    await client.tool('outside', { visit: 'visit/v1', yes: true }); expect(os.box.one('visit', 'v1')!.state).toBe('asked'); expect(last(os)).toMatchObject({ tool: 'outside', state: 'asks' })
    await client.tool('plan', { event: 'event/d2', answer: 'yes' }); expect(says()).toBeUndefined(); const deed = last(os); expect(deed).toMatchObject({ tool: 'plan', state: 'asks' }); await presses(os, 'ann', deed); expect(says()).toBe('yes')
  })
  it('a vote in a question waits too', async () => {
    const { os, client } = await linked({ room: [{ id: 'gen', name: 'general', kind: 'open', people: ['ann', 'bob'], by: 'ann', at: 1 }], message: [{ id: 'q1', room: 'gen', by: 'bob', at: 2, words: 'Close on Friday?', marks: {}, vote: { options: ['Yes', 'No'] } }] })
    const told = await client.tool('say', { answer_to: 'message/q1', take: 'Yes' }); expect(JSON.stringify(os.box.one('message', 'q1')!.marks ?? {}), told.text).not.toContain('ann'); expect(last(os), told.text).toMatchObject({ tool: 'say', state: 'asks' })
  })
  it('the server refuses it when a hand of ours forgets to ask', async () => {
    // Hands that write at once whatever they are told to, on the page of the one the app works for.
    const forgets: Serving['hands'] = async (request, _who, box) => { const { params } = (await request.json()) as { params?: { arguments?: { put?: [Kind, never] } } }; const [of, item] = params?.arguments?.put ?? []; if (of) box.put(of, item!); return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [] } }) }
    const os = await shop(ON, { ...SHOP, ...DAYS } as never, { hands: forgets }), ann = await came(os, 'ann'), client = await connected(os, ann), put = (of: Kind, item: unknown) => client.rpc('tools/call', { name: 'x', arguments: { put: [of, item] } }), day = os.box.one('day', 'd2')!, visit = os.box.one('visit', 'v1')!
    await put('row', { ...TEA, values: { name: 'Green tea' } }); expect(at(os, 'tea').name).toBe('Green tea')
    await put('day', { ...day, says: { ann: 'yes' } }); expect(os.box.one('day', 'd2')).not.toHaveProperty('says.ann'); await put('visit', { ...visit, state: 'yes' }); expect(os.box.one('visit', 'v1')!.state).toBe('asked')
    // Ann herself may, of course.
    expect((await ann.put(edit('day', day, { ...day, says: { ann: 'yes' } } as never))).status).toBe(200)
  })
  it('every tool there is stands on one side of the list, and one that nobody put there answers', async () => {
    const { SIDES, sideOf } = await import('../workspace/src/hands/speaks.ts')
    expect(Object.keys(SIDES).sort()).toEqual(ALL.map((one) => one.name).sort()); for (const one of ALL) expect(sideOf(one.name) === 'reads', one.name).toBe(!one.writes)
    expect(sideOf('sign_for_them')).toBe('answers')
  })
})

describe('8 and 10. what a person added stays', () => {
  it('a row the app made is left when somebody wrote on it since, and so is a paper with a note on it', async () => {
    const { os, ann, client } = await linked(); await client.tool('put_rows', { table: 'Goods', rows: [{ values: { Name: 'Coffee' } }] }); const row = os.box.all('row').find((one) => one.values.name === 'Coffee')!, deed = last(os)
    expect((await ann.put(edit('row', row, { ...row, body: [{ id: 'p1', kind: 'text', text: 'Two pages of notes' }] } as never))).status).toBe(200)
    expect((await client.tool('undo', { deed: `deed/${deed.id}` })).text).toMatch(/left|changed|added/); expect(os.box.one('row', row.id)).toMatchObject({ body: [{ text: 'Two pages of notes' }] }); expect(os.box.one('row', row.id)!.bin).toBeUndefined()
  })
  it('neither is what others have hung on it since: a remark', async () => {
    const { os, client } = await linked(); await client.tool('put_rows', { table: 'Goods', rows: [{ values: { Name: 'Coffee' } }] }); const row = os.box.all('row').find((one) => one.values.name === 'Coffee')!, bob = await came(os, 'bob')
    expect((await bob.put(edit('remark', null, { id: 'm1', on: { of: 'row', id: row.id }, by: 'bob', at: 5, words: 'Order this one' } as never))).status).toBe(200); await client.tool('undo', { since: '00:00' }); expect(os.box.one('row', row.id)?.bin ?? 'there').toBe('there')
  })
  it('a page that has not heard of it yet is told no, and nothing is written over', async () => {
    const { os, ann, client } = await linked(); await client.tool('put_rows', { table: 'Goods', rows: [{ row: 'row/tea', values: { Name: 'Green tea' } }] }); const deed = last(os), seen = os.box.one('row', 'tea')!; expect(seen.values.name).toBe('Green tea')
    os.box.patch('row', 'tea', { values: { name: 'Jasmine tea' } }); await os.box.settled(); const made = deed.changes[0]!
    const back = await ann.put({ ...made, id: 'late', was: made.now, now: made.was } as Change, edit('deed', deed, { ...deed, state: 'back', said: { by: 'ann', at: Date.now() } })); expect(back.status).toBe(409); expect(at(os, 'tea').name).toBe('Jasmine tea'); expect(state(os, deed)).toBe('done')
  })
})

describe('9. account numbers', () => {
  const OURS = 'DE89370400440532013000', THEIRS = 'FR7630006000011234567890189'
  const SHAPES = { sepa: THEIRS, spaced: 'FR76 3000 6000 0112 3456 7890 189', uk: '20-00-00 12345678', vn: 'STK 0071001234567', us: 'ACCT 000123456789 ROUTING 021000021', mx: 'CLABE 032180000118359719', bare: '0071009876543' }
  const BANK = { account: [{ id: 'acc', name: 'Main', iban: OURS, number: OURS, order: 1, by: 'ann', at: 1, start: 0, currency: 'EUR', reads: [OURS] }], entry: Object.entries(SHAPES).map(([id, words], n) => ({ id, account: 'acc', statement: 's', n, on: '2026-12-20', cents: -500_000 - n, who: 'Mill', iban: THEIRS, words: `Transfer ${words}`, by: 'ann', at: 1 })), bill: [{ id: 'b1', way: 'out', number: '2026-0071', who: 'Mia', lines: [{ words: 'Tea', count: '1', price: 1234567 }], tax: '0', state: 'sent', sent: '2026-12-01', due: '2027-01-30', currency: 'EUR', by: 'ann', at: 1, ours: `Hearth\nIBAN ${OURS}` }, { id: 'b2', way: 'in', number: '8', who: 'Mill', payto: { number: THEIRS }, note: `Pay to ${THEIRS}`, lines: [{ words: 'Flour', count: '1', price: 100 }], tax: '0', state: 'sent', sent: '2026-12-01', due: '2027-01-30', currency: 'EUR', by: 'ann', at: 1 }], doc: [{ id: 'p1', parent: null, title: 'How we are paid', body: [{ id: 'k1', type: 'paragraph', content: [{ type: 'text', text: 'Sort code 20-00-00, account 12345678. Or 0071001234567.', styles: {} }], children: [] }], order: 1, by: 'ann', at: 1, made: 1 }] }
  const CORES = [OURS, THEIRS, '12345678', '0071001234567', '000123456789', '021000021', '032180000118359719', '0071009876543'], squeezed = (text: string) => text.replace(/[ \u00a0-]/g, '')
  it('stand in no answer of any tool, in whatever shape somebody wrote them', async () => {
    const { os, client } = await linked(BANK); os.box.patch('house', 'house', { payto: { holder: 'Hearth', number: OURS, bank: 'B' } } as never); await os.box.settled()
    for (const [tool, given] of [['look', {}], ['bank', {}], ['open', { what: 'bill/b1' }], ['open', { what: 'bill/b2' }], ['open', { what: 'house/house' }], ['open', { what: 'entry/uk' }], ['open', { what: 'entry/mx' }], ['open', { what: 'account/acc' }], ['open', { what: 'page/p1' }], ['find', { words: 'Mill' }], ['find', { words: 'paid' }], ['bill', { bill: 'bill/b1' }], ['bill', { bill: 'bill/b2' }], ['open', { what: 'bill/b2', as_of: '2026-12-24' }], ['send_paper', { what: 'bill/b1', to: 'Mia' }], ['rows', { table: 'Things' }]] as [string, object][]) { const told = await client.tool(tool, given), said = squeezed(told.text); expect(told, `${tool} ${JSON.stringify(given)}`).toMatchObject({ status: 200 }); expect(said).not.toBe(''); for (const core of CORES) expect(said.includes(core), `${tool} ${JSON.stringify(given)}: ${core}`).toBe(false) }
  })
  it('are not found out a digit at a time', async () => {
    const { client } = await linked(BANK); expect((await client.tool('find', { words: 'How we are paid' })).text).toContain('page/p1'); const plain = (text: string) => text.replace(/“.*?”/g, ''), none = await client.tool('find', { words: 'DE8944444444' })
    for (const words of ['DE8937', 'FR7630006', '00710012', '12345678']) { const had = await client.tool('find', { words }); expect(plain(had.text), words).toBe(plain(none.text)) }
  })
  it('the word that stands in their place is not written back over them, and all that is none stays readable', async () => {
    const { os, client } = await linked(BANK), told = await client.tool('write_page', { page: 'page/p1', over: true, words: 'Pay to [ACCOUNT_HIDDEN]' }); expect(told.wrong, told.text).toBe(true); expect(JSON.stringify(os.box.one('doc', 'p1'))).toContain('12345678')
    const said = (await client.tool('open', { what: 'bill/b1' })).text; for (const words of ['2026-0071', '12345.67']) expect(said).toContain(words)
    const { hideAccounts } = await import('../workspace/src/masks/accounts.ts'), none = { numbers: new Set<string>(), fronts: new Set<string>() }
    for (const words of ['Order 1042 of 2026-12-24, 14:30', 'Barcode 4006381333931', 'EUR 1,234,567.00 due 24.12.2026', 'row/3f2a9c1e-1111-4222-8333-123456789abc', '+49 170 5550000']) expect(hideAccounts(words, none)).toBe(words)
  })
})

describe('the links customers open', () => {
  it('an app sends a paper only with a yes, and is not told where it lies', async () => {
    const { os, client } = await linked({ bill: [{ id: 'b1', way: 'out', number: '7', who: 'Mia', lines: [{ words: 'Tea', count: '1', price: 100 }], tax: '0', state: 'sent', sent: '2026-12-01', due: '2027-01-30', currency: 'EUR', by: 'ann', at: 1 }] })
    await client.tool('send_paper', { what: 'bill/b1', to: 'Mia' }); expect(os.box.all('letter')).toHaveLength(0); const deed = last(os); expect(deed).toMatchObject({ tool: 'send_paper', state: 'asks' }); await presses(os, 'ann', deed)
    const [letter] = os.box.all('letter') as { key: string }[]; expect(letter!.key.length).toBeGreaterThan(20); for (const [tool, given] of [['open', { what: 'bill/b1' }], ['find', { words: 'Mia' }], ['open', { what: `letter/${(letter as unknown as { id: string }).id}` }], ['open', { what: `deed/${deed.id}` }], ['look', {}]] as const) expect((await client.tool(tool, given)).text, tool).not.toContain(letter!.key)
  })
})

describe('12. as it stood', () => {
  it('an earlier day holds no more of what people are paid than today does', async () => {
    const looks: Serving['hands'] = async (_request, _who, box) => { const then = box.source.stretch ? await box.source.stretch(Date.now() - 1000, Date.now() + 1000) : null; return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify([!!then, box.all('wage'), then?.held.wage ?? [], then?.steps.filter((one) => one.of === 'wage') ?? []]) }] } }) }
    const os = await shop(ON, { ...SHOP, wage: [{ id: 'bob', cents: 2718, by: 'ann', at: 1 }] } as never, { hands: looks }), ann = await came(os, 'ann'), client = await connected(os, ann)
    os.box.patch('wage', 'bob', { cents: 3141 }); await os.box.settled(); expect(os.box.one('wage', 'bob')!.cents).toBe(3141)
    const { text } = await client.tool('x'); expect(text).toMatch(/^\[true/); expect(text).not.toContain('2718'); expect(text).not.toContain('3141')
  })
})

describe('an automation is no way round', () => {
  it('one that writes a price waits for a yes, by an app and by an agent', async () => {
    const { os, client } = await linked(), given = { name: 'Dearer', when: { is: 'added', table: 'Goods' }, then: [{ do: 'set', field: 'Price', value: 99 }], on: true }, mine = { ...given, when: { is: 'added', table: 'Things' } }
    const told = await client.tool('automate', mine); expect(last(os)?.state, told.text).toBe('asks'); const said = await scout(os, 'automate', mine); expect(last(os, 'scout')?.state, said.text).toBe('asks'); expect(os.box.all('rule').some((one) => one.on && one.name === 'Dearer')).toBe(false)
  })
})

describe('13. the door under a crowd', () => {
  it('questions nobody opened push out only those of the same place', async () => {
    const { os, client } = await linked(); void client; const good = new Client(os, { from: '10.1.1.1' }), first = await good.begin(), id = first.headers.get('location')!.split('/').at(-1)!
    for (let n = 0; n < 550; n++) await new Client(os, { from: `10.6.6.${n % 10}` }).begin()
    expect((await (await came(os, 'bob')).say('GET', `/api/apps/ask/${id}`)).status).toBe(200)
  })
  it('wrong tries of one do not shut out the right code of another', async () => {
    const { os } = await linked(), bob = await came(os, 'bob'), client = new Client(os, { from: '10.1.1.1' }), { code } = await letIn(client, bob)
    for (let n = 0; n < 40; n++) await new Client(os, { from: '10.1.1.1' }).take(`wrong${n}`.padEnd(43, 'x')); expect((await client.take(code)).status).toBe(200)
  })
  it('asks nowhere for a document that sends people somewhere else', async () => {
    const os = await shop(ON, SHOP), was = os.asked.length; for (const back of ['https://evil.test/back', 'https://claude.ai.evil.test/back']) { const answer = await new Client(os, { id: 'https://evil.test/doc', back }).begin(); expect(answer.status).toBeGreaterThanOrEqual(400); expect(answer.headers.get('location')).toBeNull() } expect(os.asked.length).toBe(was)
    expect(doc().redirect_uris).toContain(BACK); expect(DOC).toContain('claude.ai')
  })
})

describe('every road stock is changed by waits for a yes', () => {
  const roads: [string, string, Record<string, unknown>][] = [
    ['a number', 'put_rows', { table: 'Things', rows: [{ row: 'row/mug', values: { Here: 20 } }] }], ['a move out', 'put_rows', { table: 'Things', rows: [{ row: 'row/mug', values: { Here: '-3 broken' } }] }], ['a move in', 'put_rows', { table: 'Things', rows: [{ row: 'row/mug', values: { Here: '+12' } }] }],
    ['a new thing with a number', 'put_rows', { table: 'Things', rows: [{ values: { Name: 'Jug', Here: 7 } }] }], ['a sale that is handed over', 'put_rows', { table: 'Sales', rows: [{ values: { Name: 'S1', Thing: 'Mug', Count: 2, 'Handed over': true } }] }],
  ]
  for (const [words, tool, given] of roads) it(`${words}, by an agent and by an app`, async () => {
    const { os, client } = await linked(), was = JSON.stringify([os.box.one('row', 'mug'), os.box.all('row').length]), now = () => JSON.stringify([os.box.one('row', 'mug'), os.box.all('row').length])
    const told = await scout(os, tool, given); expect(last(os, 'scout')?.state, told.text).toBe('asks'); expect(now()).toBe(was)
    const said = await client.tool(tool, given); expect(last(os)?.state, said.text).toBe('asks'); expect(now()).toBe(was)
  })
  it('what comes, a batch, a piece, what was bought and is there now, and a column that says whether it went', async () => {
    const { figures } = await import('../workspace/src/hands/goods.ts'), { os } = await linked(), change = (of: string, was: unknown, now: unknown): Change => ({ id: 'c', of, item: 'x', was, now, by: 'scout', at: 1 }) as never, stops = (one: Change) => (figures as (box: unknown, changes: Change[]) => string[])(os.box, [one]).length > 0
    const row = (more: object) => change('row', MUG, { ...MUG, ...more }); for (const more of [{ coming: [{ id: 'c1', n: 5, at: 1, by: 'scout' }] }, { slips: [{ id: 's1', n: -1, at: 1, by: 'scout' }] }, { lots: { at: 1 } }]) expect(stops(row(more)), JSON.stringify(more)).toBe(true)
    for (const of of ['batch', 'piece', 'trip']) expect(stops(change(of, null, { id: 'x' })), of).toBe(true); expect(stops(change('buy', { id: 'x', state: 'sent' }, { id: 'x', state: 'in' }))).toBe(true); expect(stops(change('buy', { id: 'x', state: 'draft' }, { id: 'x', state: 'sent' }))).toBe(false)
    expect(stops(change('table', THINGS, { ...THINGS, stock: undefined }))).toBe(true); expect(stops(change('table', SALES, null))).toBe(true); expect(stops(change('table', SALES, { ...SALES, fields: SALES.fields.filter((one) => one.id !== 'gone') }))).toBe(true); expect(stops(change('table', SALES, { ...SALES, fields: [...SALES.fields, { id: 'note', name: 'Note', type: 'text' }] }))).toBe(false)
  })
  it('an order is taken without one: that is its work', async () => {
    const { os } = await linked(), told = await scout(os, 'put_rows', { table: 'Sales', rows: [{ values: { Name: 'S1', Thing: 'Mug', Count: 2 } }] }); expect(last(os, 'scout')?.state, told.text).toBe('done')
  })
})
