// Roles, on the real server and a real SQLite file. A marker stands in every place a role hides; each door of the server is opened by somebody
// with that role, and by their agent, and what comes out is searched for it. The owner walks the same way first: the marker has to be there.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sendClaim } from '../workspace/src/claims/acts.ts'
import { Box } from '../workspace/src/base/box.ts'
import { newId, type Change, type Held, type Kind, type Kinds, type Lot, type Person, type Role, type Row, type Table, type TableLot } from '../workspace/src/base/model.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { isOn } from '../workspace/src/own/block.ts'
import { pagesOf } from '../workspace/src/roles/pages.ts'
import { draftOf, readyRoles } from '../workspace/src/roles/ready.ts'
import { cut, limitsOf, sound } from '../workspace/src/roles/rights.ts'
import { roleSays } from '../workspace/src/roles/say.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { FULL, OWNLY, READ } from '../workspace/src/roles/things.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sees } from '../workspace/src/server/sight.ts'

const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const ROLE = (id: string, part: Partial<Role> = {}): Role => ({ id, name: id[0]!.toUpperCase() + id.slice(1), icon: 'Boxes', order: 1, opens: ['tables'], parts: {}, tables: {}, by: 'ann', at: 1, ...part })
const COST = 731991, WORD = 'ZQMARK'
const GOODS: Table = { id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 9, by: 'ann', at: 0, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Count', type: 'number' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'margin', name: 'Margin', type: 'sum', sum: '{Price} - {Cost}', currency: 'GBP' }, { id: 'same', name: 'Twice', type: 'sum', sum: '{Cost} * 2' }, { id: 'memo', name: 'Memo', type: 'text' }, { id: 'paper', name: 'Paper', type: 'file' }],
  views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [{ field: 'cost' }], hidden: [] }, { id: 'dear', name: 'Dear', kind: 'grid', tests: [{ field: 'memo', is: 'has', value: WORD }], sort: [], hidden: ['cost'], group: 'memo' }] }
const TEA: Row = { id: 'tea', table: 'goods', order: 1, values: { name: 'Tea', left: 4, price: 900, cost: COST, memo: WORD, paper: ['f-paper'] }, by: 'ann', at: 1, made: 1 }
const HIDES: TableLot = { sees: 'all', change: true, columns: { cost: 'hidden', memo: 'hidden', paper: 'hidden', price: 'read' } }
const WAREHOUSE = ROLE('warehouse', { opens: ['tables', 'files'], parts: { files: READ, numbers: READ, docs: READ, days: FULL, customers: READ, outside: READ, screens: READ }, tables: { goods: HIDES } })
const first = (roles: Role[], more: Partial<Held> = {}, people: Person[] = []): Held => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...held, ...more, role: roles, person: [...held.person!, PERSON('wes', { roles: ['warehouse'] }), PERSON('bob'), PERSON('scout', { agent: true, boss: 'wes' }), PERSON('chief', { agent: true, boss: 'ann' }), ...people], table: [...held.table!, GOODS, ...(more.table ?? [])], row: [TEA, ...(more.row ?? [])] } }
async function open(roles: Role[] = [WAREHOUSE], more?: Partial<Held>, people?: Person[]) { const data = mkdtempSync(join(tmpdir(), 'os-roles-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first: () => first(roles, more, people), hands: (request, who, box) => hands(request, who, box, sees) }); opened.push(os); return os }
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: 'x', at: 1 })
const put = (os: Served, who: string, id: string, values: Record<string, unknown>) => { const was = os.box.one('row', id)!; return os.write(who, [{ id: newId(), of: 'row', item: id, was: { values: Object.fromEntries(Object.keys(values).map((key) => [key, was.values[key]])) } as unknown as Row, now: { values } as unknown as Row, by: who, at: 1 }]) }

class Browser {
  cookie = ''; heard = ''; readonly os: Served
  constructor(os: Served) { this.os = os }
  async ask(method: string, path: string, body?: unknown, lines: Record<string, string> = {}) { const answer = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.cookie ? { cookie: this.cookie } : {}), ...lines }, body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body) }), '10.0.0.1'), set = answer.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0]!; return answer }
  /** What was sent, with its head. */
  async bytes(method: string, path: string, body?: unknown, lines?: Record<string, string>) { const answer = await this.ask(method, path, body, lines); return `${answer.status} ${JSON.stringify([...answer.headers])} ${await answer.text()}` }
  async line(from: number, meanwhile: () => Promise<unknown>, until: (heard: string) => boolean) { const reader = (await this.ask('GET', `/api/follow?from=${from}`)).body!.pipeThrough(new TextDecoderStream()).getReader(); let heard = ''; await meanwhile(); const late = setTimeout(() => void reader.cancel(), 1_500); while (!until(heard)) { const { done, value } = await reader.read(); if (done) break; heard += value } clearTimeout(late); void reader.cancel(); return heard }
}
async function enter(os: Served, person: string) { const one = new Browser(os), link = (await os.link(person)).split('/').at(-1); expect((await one.ask('POST', '/api/door', { link })).status).toBe(200); return one }

/** The marker in everything that could carry it. */
const PLANTED: Partial<Held> = {
  batch: [{ id: 'lot', row: 'tea', code: 'K1', came: '2026-01-01', from: 'Mill', cents: COST, by: 'ann', at: 1 }], piece: [{ id: 'one', row: 'tea', batch: 'lot', code: 'S1', by: 'ann', at: 1 }], trip: [{ id: 'in', row: 'tea', batch: 'lot', do: 'in', n: 4, on: '2026-01-01', by: 'ann', at: 1 }, { id: 'dearer', row: 'tea', batch: 'lot', do: 'cost', n: 0, cents: COST, on: '2026-01-02', by: 'ann', at: 2 }],
  file: [{ id: 'f-paper', name: `${WORD}.pdf`, folder: null, type: 'application/pdf', size: 1, by: 'ann', at: 1 }],
  bill: [{ id: 'b', way: 'out', number: WORD, who: 'Mill', lines: [{ id: 'l', words: WORD, count: 1, price: COST }], tax: '0', currency: 'GBP', sent: '2026-01-01', due: '2026-01-02', state: 'sent', by: 'ann', at: 1 }],
  wage: [{ id: 'bob', cents: COST, by: 'ann', at: 1 }],
  panel: [{ id: 'p', name: 'Numbers', order: 1, by: 'ann', at: 1 }], card: [{ id: 'c', panel: 'p', order: 1, name: WORD, ask: { of: 'table', table: 'goods', figure: 'cost' }, wide: 4, by: 'ann', at: 1 }],
  goal: [{ id: 'g', name: WORD, ask: { of: 'table', table: 'goods', figure: 'margin' }, from: '2026-01-01', until: '2027-01-01', start: COST, to: 1, who: 'ann', by: 'ann', at: 1 }],
  gate: [{ id: 'gate', on: 'row', table: 'goods', does: 'change', fields: ['cost'], tests: [{ field: 'memo', is: 'is', value: `${WORD}!` }], who: 'owner', by: 'ann', at: 1 }],
  rule: [{ id: 'rule', on: true, when: { is: 'becomes', table: 'goods', field: 'left' }, tests: [], then: [{ id: 'a', do: 'tell', who: ['wes'], words: 'It costs {Cost}, {Memo}' }], by: 'ann', at: 1, since: 0 }],
  notice: [{ id: 'told', to: 'wes', by: 'ann', at: 1, words: `It costs ${COST}, ${WORD}`, via: 'rule', on: { of: 'row', id: 'tea' } }],
  deed: [{ id: 'deed', by: 'scout', at: 1, tool: 'put_rows', state: 'asks', told: `Cost ${COST}`, why: WORD, changes: [{ id: 'd1', of: 'row', item: 'tea', was: TEA, now: { ...TEA, values: { ...TEA.values, left: 5, memo: `${WORD}2` } }, by: 'scout', at: 1 }] }],
  room: [{ id: 'hall', name: 'Hall', kind: 'room', people: ['ann', 'wes'], order: 1, read: {} }], message: [{ id: 'm', room: 'hall', by: 'ann', at: 1, words: 'See this', marks: {}, carries: { of: 'row', id: 'tea' }, as: WORD }],
  screen: [{ id: 's', name: 'Desk', icon: 'Boxes', order: 1, by: 'ann', at: 1 }], part: [{ id: 'part', screen: 's', order: 1, wide: 12, by: 'ann', at: 1, what: { is: 'rows', table: 'goods', as: 'grid', tests: [{ field: 'memo', is: 'is', value: WORD }] } }],
  site: [{ id: 'mine', kind: 'mine', key: 'k'.repeat(24), on: true, by: 'ann', at: 1, table: 'goods', fields: ['memo'] }], thread: [{ id: 't', wire: 'pretend', who: { name: 'Quay' }, row: 'tea', state: 'done', read: {}, at: 1, made: 1, page: { key: `${WORD}${'x'.repeat(24)}`, on: true, by: 'ann', at: 1 } }],
}
const marked = (text: string) => text.includes(WORD) || text.includes(String(COST))
const tool = (one: Browser, key: string, name: string, given: object) => one.bytes('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }, { authorization: `Bearer ${key}`, 'content-type': 'application/json' })

/** Every door, one after the other: its name, and all that came out of it. */
async function walk(os: Served, who: string, agent: string, ann: Browser): Promise<Map<string, string>> {
  const me = await enter(os, who), out = new Map<string, string>(), { at } = (await (await me.ask('GET', '/api/all')).json()) as { at: number }, now = Date.now()
  const { key } = (await (await ann.ask('POST', '/api/keys', { agent })).json()) as { key: string }
  // The agent's seat is taken before anything changes, so it hears of it as it happens.
  out.set('mcp look', await tool(me, key, 'look', {}))
  out.set('live', await me.line(Number.MAX_SAFE_INTEGER, () => put(os, 'ann', 'tea', { cost: COST * 10, memo: `${WORD} again`, left: 9 }).then(() => put(os, 'ann', 'tea', { cost: COST })), (heard) => (heard.match(/"tea"/g) ?? []).length > 2))
  out.set('all', await me.bytes('GET', '/api/all'))
  out.set('missed', await me.line(at, async () => {}, (heard) => heard.includes('data: [') || heard.includes('event: all')))
  out.set('log', await me.bytes('GET', '/api/steps/tea'))
  out.set('then', await me.bytes('GET', `/api/then?from=${now - 60_000}&until=${Date.now() + 60_000}`))
  out.set('file', await me.bytes('GET', '/api/files/f-paper'))
  out.set('past', await me.bytes('GET', '/api/past/none'))
  out.set('hello', await me.bytes('GET', '/api/hello'))
  for (const [name, given] of [['find', { words: 'Tea' }], ['find', { words: WORD }], ['open', { what: 'row/tea' }], ['open', { what: 'table/goods' }], ['open', { what: 'thread/t' }], ['rows', { table: 'Goods' }], ['rows', { table: 'Goods', where: [{ field: 'Cost', is: 'over', value: 1 }] }], ['rows', { table: 'Goods', add: 'Cost' }], ['chart', { of: 'Goods', figure: 'Cost' }]] as const) out.set(`mcp ${name} ${JSON.stringify(given)}`, await tool(me, key, name, given))
  return out
}

describe('every way out', () => {
  it('gives the owner the marker and somebody with the role never', async () => {
    const os = await open([WAREHOUSE], PLANTED), ann = await enter(os, 'ann')
    await ann.ask('PUT', '/api/files/f-paper', new Blob([`inside ${WORD}`], { type: 'application/pdf' }), { 'content-type': 'application/pdf' })
    const own = await walk(os, 'ann', 'chief', ann)
    for (const door of ['live', 'all', 'missed', 'log', 'then', 'file', 'mcp open {"what":"row/tea"}', 'mcp rows {"table":"Goods"}']) expect(marked(own.get(door)!), `${door} should carry it for the owner: ${own.get(door)!.slice(0, 200)}`).toBe(true)
    const theirs = await walk(os, 'wes', 'scout', ann)
    // The agent says back what it was asked for, so a search for the marker itself may name it once.
    for (const [door, text] of theirs) { const said = door.includes(WORD) ? text.replaceAll(new RegExp(`[“"\\\\]*${WORD}[”"\\\\]*`, 'g'), '') : text, where = said.search(new RegExp(`${WORD}|${COST}`)); expect(where < 0 ? '' : `${door}: …${said.slice(Math.max(0, where - 300), where + 60)}`).toBe('') }
    // What is for them did come.
    expect(theirs.get('all')).toContain('"left":9'); expect(theirs.get('live')).toContain('"left":9'); expect(theirs.get('log')).toContain('"left"'); expect(theirs.get('file')).toMatch(/^404/); expect(theirs.get('all')).toContain('Part of this is not for you.')
    expect(theirs.get('all')).toContain('"code":"K1"'); expect(theirs.get('all')).toContain('"dearer"')
    for (const field of ['cost', 'margin', 'same', 'memo', 'paper']) expect(theirs.get('all')).not.toContain(`"id":"${field}"`)
  })
  it('tells of goods only to whom the thing and its count are for, and lets nobody move what they may not change', async () => {
    const lots = PLANTED.batch!, trips = PLANTED.trip!, role = (lot: TableLot) => ROLE('warehouse', { opens: ['tables'], tables: { goods: lot } }), table = { ...GOODS, id: 'goods', stock: { field: 'left', moves: [] } } as unknown as Table
    const seen = async (lot: TableLot, stocked = true) => { const os = await open([role(lot)], { batch: lots, trip: trips }); if (stocked) await os.write('ann', [edit('table', os.box.one('table', 'goods')!, table)]); return { os, all: await (await enter(os, 'wes')).bytes('GET', '/api/all') } }
    expect((await seen({ sees: 'none' })).all).not.toContain('"K1"'); expect((await seen({ sees: 'own' })).all).not.toContain('"K1"')
    expect((await seen({ sees: 'all', columns: { left: 'hidden' } })).all).not.toContain('"K1"')
    const { os, all } = await seen({ sees: 'all', money: 'hidden' }); expect(all).toContain('"K1"'); expect(all).not.toContain(String(COST))
    const out = { ...trips[0]!, id: 'out', do: 'out' as const, n: 1, by: 'wes', at: Date.now() }; await expect(os.write('wes', [edit('trip', null, out)])).rejects.toThrow('The role “Warehouse” does not let you')
    const free = await seen({ sees: 'all', change: true, money: 'read' }); expect(free.all).toContain(`"cents":${COST}`); await free.os.write('wes', [edit('trip', null, out)]); expect(free.os.box.one('trip', 'out')).toBeTruthy()
  })
  it('lets whoever may bring an order further take its goods off the shelf, and nothing else', async () => {
    const stocked = { ...GOODS, stock: { field: 'left', moves: [] } } as unknown as Table, line = { id: 'l', words: 'Tea', count: 1, price: 900, tax: '0', stock: 'tea' }, order = { id: 'o', number: '1', who: 'Quay', lines: [line], currency: 'GBP', state: 'ready' as const, steps: [], by: 'ann', at: 1 }
    const sales = (orders: Lot) => ROLE('warehouse', { opens: ['orders'], parts: { orders }, tables: { goods: { sees: 'all' } } }), start = async (orders: Lot) => { const os = await open([sales(orders)], { order: [order] }); await os.write('ann', [edit('table', os.box.one('table', 'goods')!, stocked)]); return os }
    const slip = (part: object) => { const row = { ...TEA, slips: [{ id: 's', n: -1, at: Date.now(), by: 'wes', order: 'o', ...part }] }; return edit('row', TEA, row) }
    const os = await start({ sees: 'all', change: true }); await expect(os.write('wes', [slip({ order: undefined })])).rejects.toThrow('does not let you'); await expect(os.write('wes', [slip({ order: 'none' })])).rejects.toThrow('does not let you')
    await os.write('wes', [slip({})]); expect(os.box.one('row', 'tea')!.slips).toHaveLength(1); await expect((await start({ sees: 'all' })).write('wes', [slip({})])).rejects.toThrow('does not let you')
    const none = await enter(await start({ sees: 'none' }), 'wes'), some = await enter(await start({ sees: 'own' }), 'wes'); for (const one of [none, some]) expect(await one.bytes('GET', '/api/all')).not.toContain('"Quay"')
  })
  it('takes it back the moment a role is given, and gives it back when the role says so', async () => {
    const os = await open(), bob = await enter(os, 'bob'), was = os.box.one('person', 'bob')!
    const heard = await bob.line(Number.MAX_SAFE_INTEGER, () => os.write('ann', [edit('person', was, { ...was, roles: ['warehouse'] })]), (all) => (all.match(/event: all/g) ?? []).length > 1), last = heard.split('event: all').at(-1)!
    expect(marked(heard)).toBe(true); expect(last).toContain('"tea"'); expect(marked(last)).toBe(false)
    const role = os.box.one('role', 'warehouse')!
    const again = await bob.line(Number.MAX_SAFE_INTEGER, () => os.write('ann', [edit('role', role, { ...role, tables: { goods: FULL } })]), (all) => (all.match(/event: all/g) ?? []).length > 1)
    expect(marked(again.split('event: all').at(-1)!)).toBe(true)
  })
})

describe('what a role lets somebody do', () => {
  it('says which rule refused, and never whether a guess was right', async () => {
    const os = await open()
    await put(os, 'wes', 'tea', { left: 3 }); expect(os.box.one('row', 'tea')!.values).toMatchObject({ left: 3, cost: COST })
    await expect(put(os, 'wes', 'tea', { price: 1 })).rejects.toThrow('The role “Warehouse” does not let you change “Price”.')
    await expect(put(os, 'wes', 'tea', { cost: 1 })).rejects.toThrow('The role “Warehouse” does not let you change a column you do not see.')
    await expect(put(os, 'wes', 'tea', { cost: COST })).rejects.toThrow('a column you do not see')
    await expect(os.write('wes', [edit('row', os.box.one('row', 'tea')!, null)])).rejects.toThrow('a column you do not see')
    await expect(os.write('wes', [edit('row', null, { ...TEA, id: 'new', values: { name: 'New' }, by: 'wes' })])).rejects.toThrow('The role “Warehouse” does not let you add to Goods.')
    await expect(os.write('wes', [edit('doc', null, { id: 'd', parent: null, order: 1, title: 'x', body: [], by: 'wes', at: 1, made: 1 })])).rejects.toThrow('The role “Warehouse” does not let you add to pages.')
    await expect(os.write('wes', [edit('role', null, ROLE('mine', { by: 'wes' }))])).rejects.toThrow('Only an owner')
    await expect(os.write('wes', [edit('table', GOODS, null)])).rejects.toThrow()
    await expect(os.write('wes', [edit('job', null, { id: 'j', agent: 'chief', title: 'What does tea cost?', by: 'wes', at: 1, state: 'waiting', steps: [], lines: [], cost: 0 })])).rejects.toThrow()
  })
  it('keeps the hidden part of what they take away and bring back', async () => {
    const os = await open([{ ...WAREHOUSE, tables: { goods: { ...HIDES, drop: true, add: true } } }]), wes = await enter(os, 'wes'), { held } = (await (await wes.ask('GET', '/api/all')).json()) as { held: Held }, row = held.row!.find((one) => one.id === 'tea')!
    expect(row.values.cost).toBeUndefined()
    expect(await os.write('wes', [edit('row', row, null)])).toBeNull(); expect(os.box.one('row', 'tea')).toBeUndefined()
    await os.write('wes', [edit('row', null, row)]); expect(os.box.one('row', 'tea')!.values).toMatchObject({ cost: COST, memo: WORD })
  })
  it('shows sales their own customers, and those they put in', async () => {
    const CUSTOMERS: Table = { ...GOODS, id: 'customers', name: 'Customers', views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' }] }, row = (id: string, who?: string): Row => ({ id, table: 'customers', order: 1, values: { name: id, ...(who ? { who: [who] } : {}) }, by: 'ann', at: 1, made: 1 })
    const os = await open([ROLE('warehouse'), ROLE('sales', { tables: { customers: OWNLY }, parts: { customers: OWNLY } })], { table: [CUSTOMERS], row: [row('mine', 'sal'), row('other', 'bob')], thread: [{ id: 't1', wire: 'pretend', who: { name: 'A' }, row: 'mine', state: 'open', read: {}, at: 1, made: 1 }, { id: 't2', wire: 'pretend', who: { name: 'B' }, row: 'other', state: 'open', read: {}, at: 1, made: 1 }] }, [PERSON('sal', { roles: ['sales'] })])
    const sal = await enter(os, 'sal'), held = async () => ((await (await sal.ask('GET', '/api/all')).json()) as { held: Held }).held, ids = (all: Held, of: Kind) => (all[of] ?? []).map((one) => one.id).filter((id) => id !== 'tea').sort()
    expect(ids(await held(), 'row')).toEqual(['mine']); expect(ids(await held(), 'thread')).toEqual(['t1'])
    await os.write('sal', [edit('row', null, { ...row('fresh'), by: 'sal' })]); expect(ids(await held(), 'row')).toEqual(['fresh', 'mine'])
    // Nobody writes themselves onto somebody else's row, and what is handed on is gone from them.
    await expect(os.write('sal', [edit('row', row('other', 'bob'), { ...row('other', 'sal'), maker: 'sal', by: 'sal' })])).rejects.toThrow('not for you')
    await put(os, 'sal', 'mine', { who: ['bob'] }); expect(ids(await held(), 'row')).toEqual(['fresh']); expect(ids(await held(), 'thread')).toEqual([])
  })
  it('lets the most generous of several win, row by row', async () => {
    const os = await open([WAREHOUSE, ROLE('buyer', { tables: { goods: { ...READ, columns: { memo: 'hidden' } } } })], {}, [PERSON('two', { roles: ['warehouse', 'buyer'] })]), two = await enter(os, 'two'), all = await (await two.ask('GET', '/api/all')).text()
    expect(all).toContain(String(COST)); expect(all).not.toContain(WORD); await put(os, 'two', 'tea', { left: 1 }); await expect(put(os, 'two', 'tea', { cost: 1 })).rejects.toThrow('“Cost”')
  })
  it('shows wages to whoever keeps the books and to nobody else, their boss among them', async () => {
    const os = await open([ROLE('warehouse'), ROLE('accounts', { parts: { wages: { sees: 'all', change: true }, bills: FULL } })], { wage: PLANTED.wage, bill: PLANTED.bill }, [PERSON('acc', { roles: ['accounts'] }), PERSON('low', { boss: 'wes' })])
    const of = async (who: string) => { const { held } = (await (await (await enter(os, who)).ask('GET', '/api/all')).json()) as { held: Held }; return [held.wage?.length ?? 0, held.bill?.length ?? 0] }
    expect(await of('acc')).toEqual([1, 1]); expect(await of('wes')).toEqual([0, 0]); expect(await of('bob')).toEqual([0, 0])
    await os.write('acc', [edit('wage', os.box.one('wage', 'bob')!, { id: 'bob', cents: 5, by: 'acc', at: 2 })]); expect(os.box.one('wage', 'bob')!.cents).toBe(5)
  })
  it('lets whoever keeps the books write down how it went when they asked for money, and nothing else about a customer', async () => {
    const os = await open([ROLE('warehouse'), ROLE('accounts', { parts: { customers: READ, bills: FULL } }), ROLE('reader', { parts: { customers: READ, bills: READ } }), ROLE('sales', { parts: { customers: FULL } })], {}, [PERSON('acc', { roles: ['accounts'] }), PERSON('rea', { roles: ['reader'] }), PERSON('sal', { roles: ['sales'] })])
    const call = (id: string, by: string, more: object = {}) => ({ id, to: 'cust', name: 'Cust', why: 'late' as const, how: 'spoke' as const, by, at: 1, ...more }), owed = { went: 'promised' as const, currency: 'EUR', promised: 5_00 }
    const said = call('c1', 'acc', { again: dayKey(Date.now() + 86_400_000), word: true, owed })
    await os.write('acc', [edit('call', null, said)]); expect(os.box.one('call', 'c1')).toMatchObject({ word: true, owed })
    await os.write('acc', [edit('call', os.box.one('call', 'c1')!, { ...said, off: { by: 'acc', at: 2, why: 'Paid' } })]); expect(os.box.one('call', 'c1')!.off).toMatchObject({ why: 'Paid' })
    await os.write('sal', [edit('call', null, call('c2', 'sal', { owed }))]); expect(os.box.one('call', 'c2')).toBeDefined()
    // A plain call, how far a customer is, and turning somebody else's call into one of these stay with customers.
    for (const more of [{}, { owed, stage: { is: 'lost', why: 'x' } }]) await expect(os.write('acc', [edit('call', null, call('c3', 'acc', more))])).rejects.toThrow()
    await os.write('sal', [edit('call', null, call('c4', 'sal'))]); await expect(os.write('acc', [edit('call', os.box.one('call', 'c4')!, { ...call('c4', 'acc'), owed })])).rejects.toThrow()
    await expect(os.write('rea', [edit('call', null, call('c5', 'rea', { owed }))])).rejects.toThrow()
  })
})

describe('who gives what', () => {
  const LEAD = ROLE('lead', { gives: true, tables: { goods: HIDES } }), LOW = ROLE('low', { tables: { goods: { ...HIDES, change: false } } }), HIGH = ROLE('high', { tables: { goods: READ } })
  const people = [PERSON('lea', { roles: ['lead'] }), PERSON('kim', { boss: 'lea', roles: ['low'] }), PERSON('far', { roles: ['low'] })], give = (os: Served, by: string, to: string, roles: string[]) => { const was = os.box.one('person', to)!; return os.write(by, [edit('person', was, { ...was, roles })]) }
  it('gives no more than they hold, only to people under them, and never takes the last role away', async () => {
    const os = await open([WAREHOUSE, LEAD, LOW, HIGH], {}, people)
    await give(os, 'lea', 'kim', ['lead', 'low'].slice(1)); await expect(give(os, 'lea', 'kim', ['high'])).rejects.toThrow('never more than you may do yourself')
    for (const [to, roles] of [['kim', []], ['far', ['low', 'lead']], ['lea', ['lead', 'high']]] as const) await expect(give(os, 'lea', to, [...roles])).rejects.toThrow()
    await expect(give(os, 'kim', 'lea', ['low'])).rejects.toThrow(); await expect(give(os, 'bob', 'bob', ['high'])).rejects.toThrow()
    await give(os, 'lea', 'kim', ['low', 'lead']); expect(os.box.one('person', 'kim')!.roles).toEqual(['low', 'lead'])
  })
  it('keeps a role while somebody has it, refuses one that means nothing, and gives nothing by one that is gone', async () => {
    const os = await open(); await expect(os.write('ann', [edit('role', WAREHOUSE, null)])).rejects.toThrow('Somebody still has this role')
    await expect(os.write('ann', [edit('role', null, ROLE('odd', { parts: { wages: { sees: 'some' } as unknown as Lot } }))])).rejects.toThrow(); expect(sound(WAREHOUSE)).toBe(true)
    await expect(give(os, 'ann', 'bob', ['nowhere'])).rejects.toThrow()
    const lost = PERSON('lost', { roles: ['nowhere'] }), here = { one: ((of: Kind, id: string) => (of === 'person' && id === 'lost' ? lost : os.box.one(of, id))) as typeof os.box.one, all: os.box.all.bind(os.box) as typeof os.box.all }
    expect(limitsOf(here, lost)).toHaveLength(1); expect([...pagesOf(here, lost)!]).toEqual([]); expect(sees(here, 'lost', 'row', TEA)).toBe(false); expect(sees(here, 'lost', 'table', GOODS)).toBe(false)
  })
  it('lets a price for some days be set and seen by whoever may change and see that price', async () => {
    const os = await open(), was = os.box.one('row', 'tea')!, deal = (field: string) => ({ id: `d-${field}`, field, cents: 100, from: 0, until: Date.now() + 9e6, why: 'x', by: 'wes', at: 1 }), set = (who: string, field: string) => { const now = os.box.one('row', 'tea')!; return os.write(who, [edit('row', now, { ...now, deals: [...(now.deals ?? []), deal(field)] })]) }
    await expect(set('wes', 'price')).rejects.toThrow(); await expect(set('wes', 'cost')).rejects.toThrow(); expect(os.box.one('row', 'tea')!.deals).toBe(was.deals)
    await set('ann', 'price'); await set('ann', 'cost'); expect(os.box.one('row', 'tea')!.deals).toHaveLength(2)
    const theirs = cut(os.box, limitsOf(os.box, os.box.one('person', 'wes')), 'row', os.box.one('row', 'tea')!, os.box.one('row', 'tea')!, () => true); expect(theirs.deals!.map((one) => one.field)).toEqual(['price'])
  })
  it('holds nobody without a role, and no owner', async () => {
    const os = await open(), bob = await enter(os, 'bob'); expect(await (await bob.ask('GET', '/api/all')).text()).toContain(String(COST)); expect(limitsOf(os.box, os.box.one('person', 'bob'))).toEqual([])
    await give(os, 'ann', 'ann', ['warehouse']); expect(limitsOf(os.box, os.box.one('person', 'ann'))).toEqual([]); await put(os, 'ann', 'tea', { cost: 2 }); await expect(os.write('ann', [edit('person', os.box.one('person', 'ann')!, { ...os.box.one('person', 'ann')!, access: 'member' })])).rejects.toThrow('There has to be an owner')
  })
})

describe('what the page is made of', () => {
  const box = new Box({ read: async () => ({}), write: async () => {} }, first([WAREHOUSE], PLANTED))
  it('says a role in sentences, in both languages', () => {
    const drafts = readyRoles(box, false).map((one, n) => ({ ...one, id: `r${n}`, order: n, by: 'ann', at: 1 }))
    expect(drafts.map((one) => one.name)).toEqual(['Accounts', 'Sales', 'Front desk', 'Manager', 'Outside bookkeeper'])
    for (const one of drafts) { expect(sound(one), one.name).toBe(true); for (const lang of ['en', 'vi'] as const) expect(roleSays(box, one, lang).join(' ')).toMatch(/^[^{}]{20,}$/) }
    // Goods are what is kept count of, not what is called so.
    const stocked = { all: ((of: Kind) => (of === 'role' ? [] : of === 'table' ? box.all('table').map((one) => (one.id === 'goods' ? { ...one, stock: { field: 'left', moves: [] } } : one)) : box.all(of))) as typeof box.all }
    const own = readyRoles(stocked, false).find((one) => one.name === 'Warehouse')!
    expect(roleSays(stocked, { ...own, id: 'w', order: 1, by: 'ann', at: 1 }, 'en').join(' ')).toContain('It does not see what things cost. It sees nobody’s wages.')
  })
  it('shows an owner the workspace as a role and as a person have it, and changes nothing', () => {
    for (const whose of [{ role: 'warehouse' }, { person: 'wes' }]) {
      const seen = asThem(box, whose)!, all = JSON.stringify(Object.fromEntries((['row', 'table', 'bill', 'wage', 'card', 'goal', 'gate', 'rule', 'deed', 'message', 'part', 'site', 'thread', 'file'] as const).map((of) => [of, seen.box.all(of)])))
      expect(seen.box.one('row', 'tea')!.values.left).toBe(4); expect(marked(all) ? all.slice(all.search(new RegExp(`${WORD}|${COST}`)) - 200).slice(0, 260) : '').toBe('')
      let tried = 0; seen.box.still = () => { tried += 1 }; seen.box.drop('row', 'tea'); expect(tried).toBe(1); expect(box.one('row', 'tea')).toBeDefined()
    }
    expect(asThem(box, { role: 'none' })).toBeNull()
  })
})

describe('a sale claim\u2019s receipt', () => {
  const DESK = (): Role => ({ ...draftOf(new Box(memorySource(), first([])), 'desk', false), id: 'desk', order: 2, by: 'ann', at: 1 })
  const SELLER = ROLE('seller', { opens: ['orders', 'claims', 'files'], parts: { orders: FULL, files: FULL } })
  const slip = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])

  it('is kept as that claim\u2019s own when it is sent', async () => {
    const source = { ...memorySource(), keepFile: async () => {} }, box = new Box(source, first([SELLER]))
    const proof = { file: 'f-slip', name: 'claim-f-slip.png', type: 'image/png', size: slip.length, sha: 'a'.repeat(64) }
    expect(await sendClaim(box, { id: 'c1', channel: 'Phone', ref: 'R-1', soldAt: 1, amount: 100, currency: 'GBP', words: 'A sale', shots: [{ file: new Blob([slip], { type: 'image/png' }), proof }] })).toBeUndefined()
    expect(box.one('file', 'f-slip')!.of).toBe('saleclaim/c1')
  })

  it.each([['new', 'saleclaim/c1'], ['kept before it named its claim', undefined]])('%s: opens for its sender and whoever may open the claim, and for nobody else', async (_name, of) => {
    const os = await open([WAREHOUSE, DESK(), SELLER], {}, [PERSON('sal', { roles: ['seller'] }), PERSON('dee', { roles: ['desk'] })])
    const ann = await enter(os, 'ann'), sal = await enter(os, 'sal'), dee = await enter(os, 'dee'), bob = await enter(os, 'bob'), now = Date.now()
    expect((await sal.ask('PUT', '/api/files/f-slip', new Blob([slip], { type: 'image/png' }), { 'content-type': 'image/png' })).status).toBe(200)
    const file = { id: 'f-slip', name: 'claim-f-slip.png', folder: null, type: 'image/png', size: slip.length, by: 'sal', at: now, ...(of ? { of } : {}) }
    const claim = { id: 'c1', channel: 'Phone', ref: 'R-1', soldAt: 1, amount: 100, currency: 'GBP', words: 'A sale', proofs: [{ file: 'f-slip', name: file.name, type: file.type, size: file.size, sha: 'a'.repeat(64) }], state: 'submitted' as const, changed: now, by: 'sal', at: now }
    await os.write('sal', [edit('file', null, file), edit('saleclaim', null, claim)])
    expect(os.box.one('saleclaim', 'c1')).toBeDefined()
    const sight = async (one: Browser) => [((await (await one.ask('GET', '/api/all')).json()) as { held: Held }).held.file?.some((each) => each.id === 'f-slip') ?? false, (await one.ask('GET', '/api/files/f-slip')).status]
    expect(await sight(sal)).toEqual([true, 200])
    expect(await sight(ann)).toEqual([true, 200])
    expect(await sight(dee)).toEqual([false, 404])
    expect(await sight(bob)).toEqual([false, 404])
  })
})

it('the manager draft opens an agency\u2019s pages but not revenue share, and a plain business gains no page by it', () => {
  const held = first([]), { opens } = draftOf(new Box(memorySource(), held), 'manager', false)
  const agency = ['reach', 'shows', 'studio', 'talent', 'cover', 'retainer', 'bespoke', 'repeats', 'hiring', 'accounts', 'partners', 'claims', 'targets', 'post-views', 'client-drive', 'room-automations']
  expect(agency.filter((id) => !opens.includes(id))).toEqual([])
  expect(opens).not.toContain('revshare')
  expect(agency.filter((id) => isOn(held.house![0]!, id))).toEqual([])
})
