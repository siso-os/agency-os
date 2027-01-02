// Every way out of the server, walked by everybody who may not see all of it. A marker of its own stands in each hidden place, so a leak says
// which place it came from. The doors are read out of the server's own files, the tools and the kinds out of their lists: one that is
// added and not named here fails, until somebody says how it is walked.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { KINDS, newId, type Change, type Held, type Kind, type Kinds, type Message, type Notice, type Person, type Role, type Row, type Rule, type Table } from '../workspace/src/base/model.ts'
import { factId } from '../workspace/src/base/facts.ts'
import { ALL } from '../workspace/src/hands/deeds.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { FULL, READ } from '../workspace/src/roles/things.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { door } from '../workspace/src/server/own.ts'
import { openPhones, type Told } from '../workspace/src/server/phone.ts'
import { readPdf } from './exam/read.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { extensionsHere } from '../workspace/src/server/extensions-found.ts'
import { gatheredRequests } from '../workspace/src/server-kinds.ts'
import { gatheredWalk } from './walk-kinds.ts'
import { sees } from '../workspace/src/server/sight.ts'
import { defineExtension } from '../workspace/packages/sdk/index.ts'

const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })

const COST = 731991, KEY = 'k'.repeat(23), planted = new Set<string>()
/** A word that stands in one hidden place and nowhere else. */
const mark = (place: string) => { planted.add(place); return `ZQ${place}QZ` }
const FIGURE = /731[.,\s\u00a0\u202f]?991/
/** The places whose marker, or the hidden figure, stands in this. */
const found = (text: string) => [...new Set([...[...text.matchAll(/ZQ([a-z.]+)QZ/gi)].map(([, one]) => one!), ...(FIGURE.test(text) ? ['figure'] : [])])].sort()

const ann = 'ann', base = { by: ann, at: 1 }, made = { ...base, made: 1 }
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const GOODS: Table = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 9, stock: { field: 'left', cost: 'cost', moves: [] },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'sku', name: 'SKU', type: 'text' }, { id: 'left', name: 'Count', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'twice', name: 'Twice', type: 'sum', sum: '{Cost} * 1' }, { id: 'memo', name: 'Memo', type: 'text' }, { id: 'story', name: 'Story', type: 'long' }, { id: 'paper', name: 'Paper', type: 'file' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'web', name: 'On the web', type: 'check' }], sell: { code: 'sku', price: 'price', online: 'web' },
  views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }, { id: 'dear', name: 'Dear', kind: 'chart', tests: [{ field: 'memo', is: 'has', value: mark('view.test') }], sort: [], hidden: [], figure: 'cost' }] }
const TODO: Table = { ...base, id: 'todo', name: 'Todo', one: 'job', icon: 'Table2', order: 10, views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }], fields: [{ id: 'what', name: 'What', type: 'text' }, { id: 'goods', name: 'Thing', type: 'link', to: 'goods' }, { id: 'back', name: 'Worth', type: 'sum', sum: '{Thing.Cost}' }] }
const SECRET: Table = { ...base, id: 'secret', name: mark('secret.table'), one: 'x', icon: 'Table2', order: 11, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'worth', name: 'Worth', type: 'money' }] }
const row = (id: string, table: string, values: Record<string, unknown>, part: Partial<Row> = {}): Row => ({ ...made, id, table, order: 1, values, ...part })
const WAREHOUSE: Role = { ...base, id: 'warehouse', name: 'Warehouse', icon: 'Boxes', order: 1, opens: ['tables', 'files', 'own'], parts: { files: READ, numbers: READ, docs: READ, days: FULL, customers: READ, outside: READ, screens: READ, jobs: READ, checks: READ, plan: READ, boards: READ },
  tables: { goods: { sees: 'all', change: true, columns: { cost: 'hidden', memo: 'hidden', story: 'hidden', paper: 'hidden' } }, todo: FULL } }
const says = (rule: string): Rule['then'] => { const words = `It cost {Cost}, {Memo} ${rule}`; return [{ id: 'tell', do: 'tell', who: ['wes', 'gus'], words }, { id: 'say', do: 'say', room: 'hall', words }, { id: 'add', do: 'add', table: 'todo', words }, { id: 'job', do: 'job', agent: 'scout', words }, { id: 'page', do: 'page', words }] }
const rule = (id: string): Rule => ({ ...base, id, on: true, when: { is: 'becomes', table: 'goods', field: 'left' }, tests: [], then: says(id), since: 0 })
const fact = (field: string, was: string) => ({ type: 'mention', props: { of: 'fact', id: factId({ of: 'row', id: 'tea', field, was, is: JSON.stringify([COST, 'GBP']) }) } })
const day = Date.now() + 86_400_000, iso = new Date(day).toISOString().slice(0, 10), body = (...content: unknown[]) => [{ id: 'b1', type: 'paragraph', props: {}, content, children: [] }]

/** Long enough that a list leaves it out: it comes at `/texts`. */
const STORY = `${mark('row.story')} ${'Picked by hand. '.repeat(20)}`

/** One of every kind. A new kind does not compile until something of it is hidden here, or it is said to hold nothing. */
const HELD: { [K in Kind]: Kinds[K][] } = {
  house: [], department: [], role: [WAREHOUSE], table: [GOODS, TODO, SECRET],
  person: [PERSON('wes', { roles: ['warehouse'] }), PERSON('bob'), PERSON('gus', { access: 'guest' }), PERSON('scout', { agent: true, boss: 'wes' }), PERSON('chief', { agent: true, boss: ann })],
  row: [row('tea', 'goods', { name: 'Tea', sku: 'TEA-01', left: 4, cost: COST, memo: mark('row.memo'), story: STORY, paper: ['f-paper'], price: 9, web: true }, { body: body({ type: 'text', text: 'Costs ', styles: {} }, fact('cost', mark('row.fact'))) }), row('old', 'goods', { name: 'Old', paper: ['f-old'] }), row('dead', 'goods', { name: 'Dead', paper: ['f-dead'] }), row('hid', 'secret', { name: mark('secret.row') }), row('gone', 'secret', { name: mark('secret.gone') })],
  remark: [{ ...base, id: 'r1', on: { of: 'row', id: 'hid' }, words: mark('remark.hidden') }, { ...base, id: 'r2', on: { of: 'row', id: 'gone' }, words: mark('remark.gone') }],
  room: [{ id: 'hall', name: 'Hall', kind: 'room', people: ['ann', 'wes', 'gus', 'chief'], order: 1, read: {} }, { id: 'shut', name: mark('room.shut'), kind: 'room', closed: true, people: [ann], order: 2, read: {} }],
  message: [{ ...base, id: 'm1', room: 'hall', words: 'See', marks: {}, carries: { of: 'bill', id: 'b' }, as: mark('message.bill') }, { ...base, id: 'm2', room: 'hall', words: 'See', marks: {}, carries: { of: 'row', id: 'tea' }, as: mark('message.row') }, { ...base, id: 'm3', room: 'shut', words: mark('message.shut'), marks: {} }, { ...base, id: 'm4', room: 'hall', words: 'Come', marks: {}, carries: { of: 'day', id: 'd' }, as: mark('message.day') }],
  notice: [{ ...base, id: 'n', to: ann, words: mark('notice.other') }],
  job: [{ ...base, id: 'j', agent: 'chief', title: 'Look', state: 'done', steps: [], lines: [], cost: 0 }],
  letter: [{ ...base, id: 'le', key: `${mark('letter.key')}${KEY}`, on: { of: 'bill', id: 'b' }, sheet: { kind: 'invoice', lang: 'en', size: 'A4', title: mark('letter.title'), ink: '#000000', blocks: [{ is: 'big', value: mark('letter.sum') }] }, hash: '', who: 'Mill', opened: { first: 1, last: 1, many: 1 } }],
  deed: [{ ...base, id: 'deed', by: 'scout', tool: 'put_rows', state: 'asks', told: mark('deed.told'), why: mark('deed.why'), changes: [{ id: 'd1', of: 'row', item: 'tea', was: { values: { memo: 'a' } } as never, now: { values: { memo: mark('deed.change') } } as never, by: 'scout', at: 1 }] }],
  outlet: [{ ...base, id: 'ou', net: 'facebook', name: mark('outlet') }], pitch: [{ ...base, id: 'pi', words: mark('pitch'), state: 'draft', to: [{ outlet: 'ou', state: 'waits' }] }],
  advert: [{ ...base, id: 'adv', net: 'facebook', name: mark('advert'), currency: 'GBP', days: [{ day: '2026-01-01', spent: COST, shown: 1, pressed: 1, got: 1 }] }], copy: [{ ...base, id: 'cop', good: 'tea', state: 'asks', words: 'Leaves', facts: { memo: mark('copy.fact') } }, { ...base, id: 'cop2', good: 'hid', state: 'asks', words: mark('copy.words') }],
  later: [{ ...base, id: 'la', due: day, room: 'hall', words: mark('later') }], snag: [{ ...base, id: 'sn', how: 'said', words: mark('snag'), page: 'home', state: 'new' }],
  gate: [{ ...base, id: 'ga', on: 'row', table: 'goods', does: 'change', fields: ['cost'], tests: [{ field: 'memo', is: 'is', value: mark('gate') }], who: 'owner', off: true }],
  route: [{ ...base, id: 'ro', code: 'abcdefg', name: mark('route'), to: '/s', for: 'paper', taps: { '2026-01-01': 2 } }],
  ...gatheredWalk({ base, made, ann, COST, KEY, day, iso, mark }),
  login: [{ ...base, id: 'lg', name: mark('login'), kind: 'supplier', user: mark('login.user'), who: [ann], set: { by: ann, at: 1 }, trail: [{ id: 'lt', did: 'saw', by: ann, at: 1 }] }],
  hatch: [{ ...base, id: 'ha1', key: `${mark('hatch.key')}${KEY}`, who: 'Mill', on: { of: 'row', id: 'hid' }, until: '2026-01-01' }],
  stay: [{ ...base, id: ann, first: '2026-01-05', trail: [], steps: [{ id: 'form', words: mark('stay'), whose: 'them', sees: 'form', fill: [{ id: 'account', words: 'Account', ask: 'words', hush: true }] }], answers: { account: { value: mark('stay.account'), by: ann, at: 1 } } }],
}
/** What a colleague without any role sees too. Everybody else walks for all of it. */
const COLLEAGUE = new Set(['login', 'login.user', 'doc.only', 'amend.only', 'amend.draft', 'room.shut', 'message.shut', 'day.private', 'notice.other', 'message.bill', 'message.day', 'week.why', 'list.only', 'round.only', 'ran', 'duty.draft', 'later', 'snag', 'haul', 'account', 'statement', 'entry', 'habit', 'odd', 'cost', 'budget', 'closing', 'transfer', 'journal', 'asset', 'handed', 'plan', 'payee', 'terms', 'payrun', 'daily', 'stay', 'stay.account', 'handover.draft', 'score', 'focus', 'practice', 'guard', 'incident', 'digest'])
/** A page somebody opened to the world shows what it says to whoever has its address; and a guest sees the name of a card about a table they see. */
/** What search engines are told of a page of the shop stands on that page, for everybody. */
const TOLD = (place: string, door: string) => door === '/s/' && place === 'heading.title'
/** What staff write about talent is for whoever may read of customers; it never leaves for a guest or an agent. */
const ROSTER = new Set(['talent.note', 'booking.note', 'shortlist.title'])
/** The shelves of the help centre, and what somebody looked for there, are for whoever may read what customers see. */
const HELP = new Set(['helpshelf.name', 'helpmiss.words'])
/** Who asked for our letters is for whoever may read customers. */
const READERS = new Set(['reader.name'])
/** This role has customers READ. Store identity and releases are visible on the four staff data routes. */
const STORE_DESK = new Set(['stores.title', 'stores.client', 'storeRun.title'])
/** Public headlines the server fetched. Every colleague reads them on the staff data routes; a guest and an agent get none. */
const OUTSIDE_NEWS = new Set(['newsstory.head', 'newsstory.text'])
/** Kitchen cork-board pins. Every colleague reads them on the staff data routes; a guest and an agent get none. */
const KITCHEN_PINS = new Set(['kitchenpin.note'])
const OPEN = (who: string) => (place: string, door: string) => TOLD(place, door) || (door === '/p/' && place === 'figure') || (who === 'gus' && place === 'card.roll') || (who === 'wes' && (ROSTER.has(place) || HELP.has(place) || READERS.has(place) || ((STORE_DESK.has(place) || OUTSIDE_NEWS.has(place) || KITCHEN_PINS.has(place)) && ['/all', '/parts', '/k/', '/follow', '/then'].includes(door))))

const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: 'x', at: 1 })
const put = (os: Served, who: string, id: string, values: Record<string, unknown>) => { const was = os.box.one('row', id)!; return os.write(who, [{ id: newId(), of: 'row', item: id, was: { values: Object.fromEntries(Object.keys(values).map((key) => [key, was.values[key]])) } as unknown as Row, now: { values } as unknown as Row, by: who, at: 1 }]) }
class Browser {
  cookie = ''; readonly os: Served
  constructor(os: Served) { this.os = os }
  async ask(method: string, path: string, body?: unknown, lines: Record<string, string> = {}) { const answer = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.cookie ? { cookie: this.cookie } : {}), ...lines }, body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body) }), '10.0.0.1'), set = answer.headers.get('set-cookie'); if (set?.startsWith('bos')) this.cookie = set.split(';')[0]!; return answer }
  async all(method: string, path: string, body?: unknown, lines?: Record<string, string>) { const answer = await this.ask(method, path, body, lines); return `${answer.status} ${JSON.stringify([...answer.headers])} ${await answer.text()}` }
  /** What the line says from `from` on, while something happens, until it has been quiet for a moment. */
  async line(from: number, tab: string, meanwhile: () => Promise<unknown>) { const reader = (await this.ask('GET', `/api/follow?tab=${tab}&from=${from}`)).body!.pipeThrough(new TextDecoderStream()).getReader(); let heard = ''; const read = (async () => { for (;;) { const { done, value } = await reader.read(); if (done) return; heard += value } })().catch(() => {}); await meanwhile(); await new Promise((done) => { setTimeout(done, 350) }); await reader.cancel(); await read; return heard }
}
async function enter(os: Served, person: string) { const one = new Browser(os), link = (await os.link(person)).split('/').at(-1); expect((await one.ask('POST', '/api/door', { link })).status).toBe(200); return one }
const OWN = { all: door((_, who, box) => Response.json({ who, rows: box.all('row'), tables: box.all('table'), bills: box.all('bill'), wages: box.all('wage'), files: box.all('file'), docs: box.all('doc'), messages: box.all('message') })) }
/** An extension that gives all it can read: what it is handed is the seat of whoever asks, and no more. */
const WALKER = () => extensionsHere([defineExtension({
  contract: 1, id: 'walker', version: '1.0.0', name: { en: 'Walker' },
  routes: [{ method: 'GET', path: '/rows', handle: (_request, { records }) => Response.json(['row', 'table', 'bill', 'wage', 'file', 'doc', 'message'].map((of) => records.list(of))) }],
  pages: [{ id: 'rows', label: { en: 'Rows' }, render: ({ records }) => JSON.stringify(['row', 'table', 'bill', 'wage'].map((of) => records.list(of))) }],
})])

/** The business, and all that has happened in it by the time somebody looks. */
async function open() {
  const data = mkdtempSync(join(tmpdir(), 'os-walk-')); folders.push(data)
  const first = (): Held => { const held = bare({ name: 'Team', currency: 'GBP', zone: 'UTC' }, { id: ann, name: 'Ann' }); return Object.fromEntries((Object.keys(HELD) as Kind[]).map((of) => [of, [...(held[of] ?? []), ...HELD[of]]])) as Held }
  const os = await serve({ keep: sqliteKeep(data), first, hands: (request, who, box) => hands(request, who, box, sees), own: { all: { open: OWN.all } }, extensions: WALKER(), ask: async function* (question, given) { yield `${question} ${JSON.stringify(given)}` } }); opened.push(os)
  const boss = await enter(os, ann)
  for (const id of ['f-paper', 'f-old', 'f-dead']) await boss.ask('PUT', `/api/files/${id}`, new Blob([mark(`bytes.${id.slice(2)}`)], { type: 'application/pdf' }), { 'content-type': 'application/pdf' })
  const since = Date.now() - 1
  // Two rules carry the hidden column elsewhere, and one of them is taken away afterwards.
  await put(os, ann, 'tea', { left: 5 }); await os.write(ann, [edit('rule', os.box.one('rule', 'gone')!, null)])
  // A paper is taken out of its hidden cell, and a row with one goes for good, with what was said about it.
  await put(os, ann, 'old', { paper: [] }); await os.write(ann, [edit('row', os.box.one('row', 'dead')!, null), edit('row', os.box.one('row', 'gone')!, null)])
  return { os, boss, since }
}
const tool = (one: Browser, key: string, name: string, given: object) => one.all('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }, { authorization: `Bearer ${key}`, 'content-type': 'application/json' })

/** How each tool is asked. */
const THINGS = (Object.keys(HELD) as Kind[]).flatMap((of) => HELD[of].map((one) => `${of}/${one.id}`))
const TOOLS: Record<string, object[]> = {
  look: [{}], sku: [{ code: 'TEA-01' }, { code: 'TEA-' }], free: [{ people: ['Ann'] }], find: [{ words: 'Tea' }, { words: 'cost' }, { words: 'It' }], whose_yes: [{ about: 'work' }, { about: 'bill', amount: 1 }],
  totals: [{ about: 'all' }, { about: 'sales', period: 'month', by: 'product', compare: 'prev' }, { about: 'debts' }, { about: 'top_debtors' }, { about: 'reorder' }],
  open: [...THINGS.map((what) => ({ what })), { what: 'making' }, { what: iso }, { what: 'calls' }, { what: 'page/page', versions: true }, { what: 'row/tea', as_of: new Date().toISOString().slice(0, 16).replace('T', ' ') }],
  rows: [{ table: 'Goods' }, { table: 'goods', add_up: 'Cost', by: 'Memo' }, { table: 'Goods', where: [{ field: 'Cost', is: 'over', value: 1 }] }, { table: 'Todo' }, { table: 'Todo', add_up: 'Worth' }, { table: 'secret' }],
  post_links_report: [{}, { channel: 'facebook' }, { actor: ann }],
}
/** Tools that change something are asked for things that are not theirs: what comes back is why not. */
const WRITERS: Record<string, object> = { put_rows: { table: 'Goods', rows: [{ row: 'row/tea', values: { Cost: 1 } }] }, write_page: { page: 'page/mine', words: 'x' }, say: { to: ['row/hid'], words: 'x' }, remove: { what: ['row/hid'] }, undo: { deed: 'deed/deed' }, chart: { about: 'Goods', figure: 'Cost', save: false } }

/** How each door of the server is walked. What is named here is what stands in the server's files. */
type Walk = (me: Browser, more: { since: number; who: string }) => Promise<string> | string
const get = (...paths: string[]): Walk => async (me) => (await Promise.all(paths.map((path) => me.all('GET', `/api${path}`)))).join('\n'), post = (path: string, ...bodies: unknown[]): Walk => async (me) => (await Promise.all(bodies.map((body) => me.all('POST', `/api${path}`, body)))).join('\n')
const guess = (of: Kind, item: string, was: object | null, now: object | null) => ({ id: newId(), of, item, was, now, by: 'x', at: 1 })
const DOORS: Record<string, Walk> = {
  '/media/taxonomy': get('/media/taxonomy'), '/media/library': get('/media/library'),
  '/media/drive-import': me => me.all('POST', '/api/media/drive-import', { manifest: [], dryRun: true }),
  '/accounts': async me => [await me.all('GET', '/api/accounts'), await me.all('POST', '/api/accounts', { id: 'lg', action: 'open' }), await me.all('POST', '/api/accounts', { id: 'lg', action: 'decide', ticket: 'no', allow: true })].join('\n'),
  '/accounts/screen/': get('/accounts/screen/00000000-0000-0000-0000-000000000000'),
  // The long texts of products, for a list that came without them: one they see, one nobody may, one that is gone, and a guess.
  '/texts': async (me) => [await me.all('GET', '/api/k/row?far=1'), await me.all('GET', '/api/texts?ids=tea,hid,gone,none'), await me.all('GET', '/api/texts')].join('\n'),
  // A file is packed: it is read as somebody reads it. With and without the spaces, for a long word goes on in the next line.
  '/paper': async (me) => (await Promise.all(['of=bill&id=b', 'of=order&id=o', 'of=doc&id=page', 'of=doc&id=mine', 'of=table&id=goods', 'of=table&id=goods&view=dear', 'of=table&id=todo', 'of=table&id=secret'].map(async (of) => { const got = await me.ask('GET', `/api/paper?${of}`), pages = got.headers.get('content-type') === 'application/pdf' ? (await readPdf(new Uint8Array(await got.arrayBuffer()))).text : [await got.text()]; return pages.flatMap((page) => [page, page.replace(/\s+/g, '')]).join('\n') }))).join('\n'),
  '/parts': async me => {
    const { parts } = await (await me.ask('GET', '/api/boot?parts=1')).json() as { parts: string }
    return me.all('GET', '/api/parts?key=' + encodeURIComponent(parts))
  },
  // One search over everything, by what stands in every name, by what a thing is called and by letters most things have.
  '/find': get('/find?q=ZQ', '/find?q=Tea', '/find?q=in', '/find?q=QZ'),
  '/bin': async me => [await me.all('GET', '/api/bin'), await me.all('POST', '/api/bin', { from: 0, words: 'ZQ' })].join('\n'),
  '/bins': async me => [await me.all('GET', '/api/bins'), await me.all('POST', '/api/bins', { code: '', capacity: 0 })].join('\n'),
  '/bins/': async me => [
    await me.all('POST', '/api/bins/placements', { sku: '', binCode: '', qty: -1 }),
    await me.all('POST', '/api/bins/put-away', { sku: '', binCode: '', qty: 0 }),
    await me.all('POST', '/api/bins/pick', { sku: '', binCode: '', qty: 0 }),
    await me.all('GET', '/api/bins/pick-plan?sku=TEA-01&qty=1'),
    await me.all('POST', '/api/bins/pick-plan', { sku: 'TEA-01', qty: 1 }),
  ].join('\n'),
  '/site-ready': async me => [
    await me.all('GET', '/api/site-ready'),
    await me.all('GET', '/api/site-ready?orderId=o'),
    await me.all('POST', '/api/site-ready', { orderId: '', inspector: '', siteAddress: '', dimensionsVerified: false, accessClear: false, utilitiesReady: false, customerConfirmed: false, photos: [] }),
  ].join('\n'),
  '/site-ready/': async me => [
    await me.all('GET', '/api/site-ready/evaluate?orderId=o'),
    await me.all('POST', '/api/site-ready/evaluate', { orderId: 'o' }),
    await me.all('POST', '/api/site-ready/override', { orderId: 'none', overrideReason: '' }),
  ].join('\n'),
  '/cal/ics': get('/cal/ics'), '/cal/ics/': get('/cal/ics/none', `/cal/ics/${KEY}`),
  '/supply/sync': get('/supply/sync'),
  '/deeds/meter': get('/deeds/meter', '/deeds/meter?window=all'),
  '/deeds/approve': post('/deeds/approve', { deed: 'none' }),
  '/auto-jobs/status': get('/auto-jobs/status'),
  '/auto-jobs/action': post('/auto-jobs/action', { kind: 'run', target: 'none' }),
  '/inbox/draft': post('/inbox/draft', { threadId: 'none' }),
  '/inbox/route': post('/inbox/route', { threadId: 'none' }, { threadId: 't' }),
  '/marketing/wires': get('/marketing/wires'),
  '/marketing/publish': post('/marketing/publish', { pitchId: 'none', outletId: 'none' }),
  '/marketing/insights': post('/marketing/insights', { pitchId: 'none', outletId: 'none' }),
  '/outways/review': post('/outways/review', {}, { way: 'web' }),
  '/hello': get('/hello'), '/all': get('/all'), '/boot': get('/boot'), '/newest': get('/newest', '/newest?first=1'), '/figures': get('/figures'), '/k/': get(...KINDS.map((kind) => `/k/${kind}?limit=250`)), '/ice': get('/ice'), '/outways': get('/outways'), '/out/': async (me) => (await Promise.all([`/out/${KEY}.json`, `/out/${KEY}.csv`, '/out/none.json'].map((one) => me.all('GET', one)))).join('\n'), '/sessions': get('/sessions'), '/keys': get('/keys'), '/wires': get('/wires'), '/reach': get('/reach?at=http://a.test'), '/look': get('/look?at=http://a.test'), '/look/picture': get('/look/picture?at=http://a.test'), '/look/icon': get('/look/icon?at=http://a.test'),
  '/changes': (me) => Promise.all([guess('row', 'n1', null, row('n1', 'secret', { name: 'x' })), guess('row', 'hid', { values: {} }, { values: { name: 'x' } }), guess('row', 'tea', { values: { cost: 1 } }, { values: { cost: 2 } }), guess('trip', 'dearer', { cents: 1 }, { cents: 2 }), guess('bill', 'b', { who: 'a' }, { who: 'b' }), guess('table', 'secret', { name: 'a' }, { name: 'b' }), guess('deed', 'deed', { state: 'asks' }, { state: 'done' })].map((one) => me.all('POST', '/api/changes', { changes: [one] }))).then((all) => all.join('\n')),
  '/door': post('/door', { link: 'x' }), '/door/look': post('/door/look', { link: 'x' }), '/door/ask': post('/door/ask', { key: 'x', name: 'x', email: 'x@y.test' }), '/invite/': (me) => me.all('DELETE', '/api/invite/none'), '/invite': post('/invite', { person: ann }, { person: 'bob' }), '/here': post('/here', { tab: 'x', path: 'home' }), '/typing': post('/typing', { thread: 'none', writes: true }), '/word': post('/word', { tab: 'x', to: 'y', room: 'shut', data: 1 }), '/ask': post('/ask', { question: 'What does tea cost?', found: [] }), '/icon': post('/icon', {}), '/wires/ready': post('/wires/ready', {}),
  '/follow': async (me, { who }) => { const { at } = await (await me.ask('GET', '/api/all')).json() as { at: number }, own = new Browser(me.os), boss = await enter(me.os, ann); void own
    const missed = await me.line(0, `${who}1`, async () => {}), late = await me.line(1, `${who}2`, async () => {})
    return missed + late + await me.line(at, `${who}3`, () => boss.line(at, `${who}4`, async () => { await boss.ask('POST', '/api/here', { tab: `${who}4`, path: `tables/secret/${mark('spot')}`, of: 'table', item: 'secret' }); await put(me.os, ann, 'tea', { cost: COST * 10, memo: mark('live.memo') }); await put(me.os, ann, 'tea', { left: Math.random(), cost: COST }); await put(me.os, ann, 'hid', { name: mark('live.secret') }) })) },
  '/then': (me, { since }) => me.all('GET', `/api/then?from=${since - 60_000}&until=${Date.now()}`), '/steps/': get('/steps/tea', '/steps/hid', '/steps/old', '/steps/dead', '/steps/none'), '/past/': get('/past/page', '/past/mine', '/past/none'), '/files/': get('/files/f-paper', '/files/f-old', '/files/f-dead', '/files/none'), '/own/': get('/own/all/', '/own/none/'),
  '/phone': get('/phone'), '/phone/': (me) => Promise.all([me.all('GET', '/api/phone/key'), me.all('POST', '/api/phone/try'), me.all('GET', '/api/phone/quiet'), me.all('POST', '/api/phone/quiet', { from: '22:00', until: '07:00' }), me.all('POST', '/api/phone/digest', {}), me.all('POST', '/api/phone/answer', { id: 'deed', yes: true }), me.all('POST', `/api/phone/${crypto.randomUUID()}`, { asks: true })]).then((all) => all.join('\n')),
  '/sure': async (me) => `${await me.all('GET', '/api/sure')}\n${await me.all('POST', '/api/sure', { word: 'x' })}`, '/logins/': post('/logins/lg', { how: 'saw' }, { word: 'x' }),
  '/byhand': get('/byhand'), '/ground': get('/ground'), '/forget': async (me, { who }) => { const id = who === ann ? 'none' : 'hid'; const goes = await me.all('GET', `/api/forget?of=row&id=${id}`); return `${goes}\n${await me.all('POST', '/api/forget', { of: 'row', id, is: /"is":("(?:[^"\\]|\\.)*")/.exec(goes)?.[1] && JSON.parse(/"is":("(?:[^"\\]|\\.)*")/.exec(goes)![1]!) })}` },
  '/o/no/': (me) => me.all('GET', `/o/no/${KEY}`), '/send': (me) => me.all('GET', '/api/send'), '/send/': (me) => me.all('POST', '/api/send/email', { does: 'try' }), '/keys/': (me) => me.all('DELETE', '/api/keys/none'), '/sessions/': (me) => me.all('DELETE', '/api/sessions/none'), '/wires/': (me) => me.all('POST', '/api/wires/whatsapp', {}),
  '/app/': async (me) => (await Promise.all(['manifest.webmanifest', 'icon/192.png', 'worker.js', 'none'].map((one) => me.all('GET', `/app/${one}`)))).join('\n'),
  '/n': (me) => me.all('GET', '/n'), '/n/': async (me) => (await Promise.all(['/n/', '/n/vi/', '/n/what-is-new', '/n/yes/none', '/n/out/none', '/n/go/nl/0', '/n/f/what-is-new/f-paper', '/n/none'].map((one) => me.all('GET', one)))).join('\n'),
  '/h': (me) => me.all('GET', '/h'), '/h/': async (me) => (await Promise.all(['/h/', '/h/help-open', '/h/map', '/h/?q=returns', '/h/none', '/h/f/help-open/f-paper'].map((one) => me.all('GET', one)))).join('\n'),
  '/p/': async (me) => (await Promise.all([`/p/${KEY}`, `/p/${KEY}/f/f-paper`, `/p/${KEY}/cover`, '/p/none'].map((one) => me.all('GET', one)))).join('\n'), '/o/': async (me) => (await Promise.all([`/o/front${KEY}`, `/o/front${KEY}/book`, `/o/front${KEY}/book/of`, `/o/front${KEY}/f/f-paper`, `/o/front${KEY}/i/x`, '/o/none'].map((one) => me.all('GET', one)))).join('\n'),
  // Buying for one sale. The switch is off in this business. What each person sees with it on is in bin/buy-to-sell.test.mjs.
  '/modules/orders/buy-for-sale': async (me) => [
    await me.all('GET', '/api/modules/orders/buy-for-sale'), await me.all('GET', '/api/modules/orders/buy-for-sale?row=tea'), await me.all('GET', '/api/modules/orders/buy-for-sale?row=hid'),
    await me.all('POST', '/api/modules/orders/buy-for-sale', { action: 'options', rows: ['tea', 'hid'] }),
    await me.all('POST', '/api/modules/orders/buy-for-sale', { action: 'place', orderId: 'o', lines: [{ choice: 'none', price: 1, count: 1 }] }),
    await me.all('POST', '/api/modules/orders/buy-for-sale', { action: 'decide_product', id: 'none', approved: true }),
  ].join('\n'),
  // The bare lines of somebody told no suppliers, and her press: a key that names nothing, one of the wrong shape, and the real pair.
  '/modules/supply/bare': async (me) => [
    await me.all('GET', '/api/modules/supply/bare'), await me.all('POST', '/api/modules/supply/bare-ask', { key: `l:${'0'.repeat(20)}` }), await me.all('POST', '/api/modules/supply/bare-ask', { seller: 'none', code: 'none' }),
  ].join('\n'),
  '/modules/deliver/': async (me) => [
    await me.all('POST', '/api/modules/deliver/quotes', { order: 'none' }),
    await me.all('POST', '/api/modules/deliver/carrier-creds', { carrier: 'ghtk' }),
  ].join('\n'),
  '/modules/': async (me) => (await Promise.all([
    ...gatheredRequests().filter((one) => one.path.startsWith('/modules/')).map((one) => me.all(one.method, `/api${one.path}`, one.method === 'POST' ? {} : undefined)),
    me.all('POST', '/api/modules/marketing/adverts?ledger=1&since=2026-01-01&until=2026-12-31&model=30', {}),
    me.all('POST', '/api/modules/marketing/adverts?undo=none', {}),
    me.all('POST', '/api/modules/marketing/adverts?file=x.csv', 'Campaign,Spend\nx,1'),
    me.all('GET', '/api/modules/none'),
  ])).join('\n'),
  '/trade/': post('/trade/none', {}),
  '/trade/link': post('/trade/link', { row: 'hid' }, { row: 'none' }), '/trade/shut': post('/trade/shut', { row: 'hid' }), '/trade/in': post('/trade/in', { row: 'hid' }, { row: 'tea' }), '/t': (me) => me.all('GET', '/t'), '/t/': async (me) => (await Promise.all([...['orders', 'orders/o', 'quotes/o', 'agreements/ac', 'prices', 'statement', 'places', `in/${'k'.repeat(43)}`, 'none'].map((one) => me.all('GET', `/t/${one}`)), me.all('POST', '/t/orders/o', {}), me.all('POST', '/t/ask', {})])).join('\n'),
  '/after/token': post('/after/token', { piece: 'one' }, { piece: 'none' }), '/after/reprint': post('/after/reprint', { piece: 'one' }, { piece: 'none' }), '/after/transfer': post('/after/transfer', { piece: 'one', request: 'none', yes: true }, { piece: 'none', request: 'none', yes: true }),
  '/deliver/track-link': get('/deliver/track-link?id=pc', '/deliver/track-link?id=none'),
  '/after/site-check-link': get('/after/site-check-link?id=sc', '/after/site-check-link?id=none'), '/after/site-check-photo': get('/after/site-check-photo?id=sc&file=f', '/after/site-check-photo?id=none&file=f'),
  '/customers/portal-link': post('/customers/portal-link', { row: 'hid' }, { row: 'none' }), '/customers/portal-shut': post('/customers/portal-shut', { row: 'hid' }, { row: 'none' }),
  '/after/returns': get('/after/returns'), '/after/returns/photo': get('/after/returns/photo?id=rr&file=f', '/after/returns/photo?id=none&file=f'),
  '/after/returns/': async (me) => (await Promise.all(['rr/refuse', 'rr/edit', 'rr/inspect', 'none/approve', 'none/refuse'].map((one) => me.all('POST', `/api/after/returns/${one}`, {})))).join('\n'),
  '/v/': async (me) => { const boss = await enter(me.os, ann), { token = '' } = await (await boss.ask('POST', '/api/after/token', { piece: 'one' })).json() as { token?: string }; return (await Promise.all([me.all('GET', `/v/${encodeURIComponent(token)}`), me.all('GET', '/v/none'), me.all('GET', '/v/S1.1.aaaaaaaaaaaaaaaaaaaaaa'), me.all('POST', `/v/${encodeURIComponent(token)}/register`, new Blob(['phone=invalid'], { type: 'application/x-www-form-urlencoded' })), me.all('POST', '/v/none/register', new Blob(['phone=123'], { type: 'application/x-www-form-urlencoded' }))])).join('\n') },
  '/r/': async (me) => (await Promise.all(['/r/abcdefg', '/r/none'].map((one) => me.all('GET', one)))).join('\n'),
  '/check/': async (me) => (await Promise.all(['/check/none', `/check/${KEY}`].map((one) => me.all('GET', one)))).join('\n'),
  '/display/': async (me) => (await Promise.all(['/display/none', `/display/${KEY}a`, `/display/${KEY}a/now?n=0`].map((one) => me.all('GET', one)))).join('\n'),
  '/display': (me) => me.all('POST', '/api/display', { till: 'Till 1', said: { stage: 'cart', basket: { lines: [{ words: 'x', count: 1, price: 1 }] } } }),
  '/d/': async (me) => (await Promise.all(['/d/none', `/d/${KEY}`].map((one) => me.all('GET', one)))).join('\n'),
  '/k': async (me) => (await Promise.all([me.all('GET', '/k'), me.all('GET', '/k/none'), me.all('POST', '/k/out', {})])).join('\n'),
  '/pack/': async (me) => (await Promise.all([me.all('GET', '/api/pack/none'), me.all('POST', '/api/pack/transfer-qr', {})])).join('\n'),
  '/s': (me) => me.all('GET', '/s'), '/s/': async (me) => (await Promise.all([...['', 'collections/all', 'collections/goods/goods', 'products/tea/tea', 'products/old/old', 'search?q=Tea', 'search?q=ZQ', 'cart', 'checkout', 'orders/none', 'orders/o', 'sitemap.xml', 'feed.xml', 'i/none', 'i/f-paper'].map((one) => me.all('GET', `/s/${one}`, undefined, { cookie: `${me.cookie}; cart=tea~20.old~1; seen=tea.old` })), ...[{ 'x-shop': '1' }, undefined].map((more) => me.all('POST', '/s/cart', new Blob(['add=tea&qty=20'], { type: 'application/x-www-form-urlencoded' }), more)), me.all('GET', '/s/search?q=t&soon=1', undefined, { 'x-shop': '1' })])).join('\n'),
  '/door/held': post('/door/held', { token: 'x', next: '/people?embed=desk' }), '/door/word': post('/door/word', { name: 'ann', word: 'three warm loaves' }), '/way': get('/way'), '/way/': async (me) => (await Promise.all([me.all('POST', '/api/way/word', { name: '', word: 'x' }), me.all('POST', '/api/way/step', { was: 'x' }), me.all('POST', '/api/way/step/on', { code: '000000' }), me.all('POST', '/api/way/none', {})])).join('\n'),
  '/lately': (me) => me.all('GET', '/api/lately'),
  '/looks': async (me, { who }) => [await me.all('POST', '/api/looks', { person: who === 'bob' ? ann : 'bob' }), await me.all('GET', '/api/looks'), await me.all('DELETE', '/api/looks')].join('\n'),
  // Their own chats; what a press at the door may do is walked in workspace-chats.test.ts.
  '/chats': async (me) => `${await get('/chats')(me, { since: 0, who: '' })}\n${await me.all('POST', '/api/chats', { way: 'telegram' })}\n${await me.all('DELETE', '/api/chats/telegram')}`, '/in/zalo': (me) => me.all('POST', '/in/zalo', { event_name: 'user_send_text' }), '/in/telegram': (me) => me.all('POST', '/in/telegram', { message: { text: 'x' } }),
  '/apps': get('/apps'), '/apps/': (me) => me.all('DELETE', '/api/apps/none'), '/apps/ask/': (me) => me.all('GET', `/api/apps/ask/${KEY}`), '/masks': async (me) => `${await get('/masks')(me, { since: 0, who: '' })}\n${await me.all('POST', '/api/masks', { open: ['name'] })}`, '/bank-feeds': async (me) => `${await get('/bank-feeds')(me, { since: 0, who: '' })}\n${await me.all('POST', '/api/bank-feeds', { account: 'none', kind: 'plain' })}`,
  '/moving': get('/moving'), '/moving/': (me) => me.all('POST', '/api/moving/look', { what: 'in' }),
  '/watch': get('/watch'), '/watch/': get('/watch/none'), '/watch/outside': (me) => me.all('POST', '/api/watch/outside', { address: 'http://a.test' }), '/watch/try': (me) => me.all('POST', '/api/watch/try'), '/watch/copy': (me) => me.all('POST', '/api/watch/copy'), '/watch/things': (me) => me.all('POST', '/api/watch/things', { name: '', every: 1 }), '/watch/things/': (me) => me.all('DELETE', '/api/watch/things/none'), '/in/beat/': (me) => me.all('GET', '/in/beat/none'), '/watch/seen': (me) => me.all('POST', '/api/watch/seen', { ids: ['copies'] }), '/api/alive': (me) => me.all('GET', '/api/alive'), '/in/trouble': (me) => me.all('POST', '/in/trouble', { page: 's', all: [{ name: 'TypeError' }] }),
  '/jobs': async (me) => `${await get('/jobs')(me, { since: 0, who: '' })}\n${await me.all('GET', '/jobs')}`,
  '/jobs/': async (me) => (await Promise.all([me.all('GET', '/api/jobs/rules'), me.all('POST', '/api/jobs/later'), me.all('GET', '/api/jobs/none'), ...['/jobs/', '/jobs/baker', '/jobs/map', '/jobs/none', '/jobs/f/baker/f-paper'].map((one) => me.all('GET', one))])).join('\n'),
  '/services': get('/services'), '/services/openrouter/models': get('/services/openrouter/models'), '/services/': async (me) => (await Promise.all([me.all('POST', '/api/services/telegram', { fields: { token: 'x' } }), me.all('DELETE', '/api/services/none')])).join('\n'),
  '/in/bank/': async (me) => (await Promise.all(['none', 'd'.repeat(24)].map((one) => me.all('POST', `/in/bank/${one}`, { a: 1 })))).join('\n'),
  '/in/shop/': async (me) => (await Promise.all(['shop.svg', 'none.svg'].map((one) => me.all('GET', `/in/shop/${one}`)))).join('\n'),
  '/in/hook/': async (me) => (await Promise.all(['none', 'd'.repeat(24)].map((one) => me.all('POST', `/in/hook/${one}`, { a: 1 })))).join('\n'),
  '/hooks/': (me) => me.all('POST', '/api/hooks/none/secret', {}),
  '/rules/runs/': (me) => me.all('POST', '/api/rules/runs/none', { does: 'stop' }),
  '/in/sheet/': async (me) => (await Promise.all(['none', 'd'.repeat(43)].map((one) => me.all('POST', `/in/sheet/${one}`, { a: 1 })))).join('\n'),
  '/in/stores': (me) => me.all('POST', '/in/stores', {}), '/stores/key': (me) => me.all('POST', '/api/stores/key', { id: 'none' }),
  '/in/stripe': (me) => me.all('POST', '/in/stripe', { id: 'evt_walk' }),
  '/me/days': async (me) => [await me.all('GET', '/api/me/days'), await me.all('POST', '/api/me/days', { share: true })].join('\n'), '/days/': get(...[ann, 'bob', 'wes', 'gus', 'scout'].map((one) => `/days/${one}`)),
  '/gcal': get('/gcal'), '/gcal/': (me) => me.all('GET', '/api/gcal/none'), '/gcal/begin': post('/gcal/begin', {}), '/gcal/sync': post('/gcal/sync', {}), '/api/gcal/callback': (me) => me.all('GET', '/api/gcal/callback?code=x&state=y'),
  '/reports/now': post('/reports/now', { id: 'none' }, {}),
  // What an extension adds: the list, a page, a route that reads rows through the seat of whoever asks, and one that is not there.
  '/ext': get('/ext'), '/ext/': get('/ext/walker/rows', '/ext/walker/pages/rows', '/ext/none/rows'),
  '/adoption': get('/adoption'),
  '/goods/specs': (me) => me.all('POST', '/goods/specs', { table: 'goods', offers: [] }),
  '/in/': async (me) => (await Promise.all(['web.js', 'web', 'web/file/f-paper', 'whatsapp', 'email/resend', 'email/cloudflare', 'none'].map((one) => me.all('GET', `/in/${one}`, undefined, { 'x-visitor': 'v'.repeat(43) })))).join('\n'),
}
/** Walked last, or by others: signing out, and what agents do. `/copy` is no door: a notice carries it as its mark. */
const APART = new Set(['/door/leave', '/mcp', '/api/', '/', '/copy', '/letin/'])
/** Inside `/phone/`. */
const PHONE = new Set(['/key', '/try', '/answer', '/quiet', '/digest'])
const SOURCE = readFileSync(new URL('../workspace/src/server/server.ts', import.meta.url), 'utf8')
/** Every address the server's own file speaks of: written out, or as the start of a pattern. */
const doorsIn = (code: string) => new Set([...[...code.matchAll(/'(\/[a-z/-]*)'/g)].map(([, one]) => one!), ...[...code.matchAll(/\/\^((?:\\\/[a-z]+)+)\\\/[([]/g)].map(([, one]) => `${one!.replaceAll('\\/', '/')}/`)])

async function walk(os: Served, boss: Browser, who: string, since: number): Promise<Map<string, string>> {
  const out = new Map<string, string>(), agent = !!os.box.one('person', who)!.agent
  if (agent) {
    const { key } = await (await boss.ask('POST', '/api/keys', { agent: who })).json() as { key: string }, me = new Browser(os)
    for (const { name } of ALL) for (const given of TOOLS[name] ?? [WRITERS[name] ?? {}]) out.set(`${name} ${JSON.stringify(given)}`, (await tool(me, key, name, given)))
    return out
  }
  const me = await enter(os, who)
  for (const [name, go] of Object.entries(DOORS)) out.set(name, await go(me, { since, who }))
  return out
}
/** Which marker came out of which door. */
const leaks = (walked: Map<string, string>, may: (place: string, door: string) => boolean = () => false) => [...walked].flatMap(([name, text]) => found(text).filter((place) => !may(place, name)).map((place) => `${name}: ${place}`))

describe('every way out', () => {
  it('names each door, each tool and each kind', () => {
    const named = new Set([...Object.keys(DOORS), ...APART, ...PHONE])
    expect([...doorsIn(SOURCE)].filter((one) => !named.has(one)), 'a door nobody walks: add it to DOORS').toEqual([])
    expect(doorsIn(`if (is('GET', '/new')) …; /^\\/fresh\\/([\\w-]+)$/.exec(path)`)).toEqual(new Set(['/new', '/fresh/']))
    const tools = ALL.filter((one) => !one.writes).map((one) => one.name); expect(tools.filter((one) => !TOOLS[one]), 'a tool nobody asks: add it to TOOLS').toEqual([])
  })
  it('gives the owner every marker, or it was never hidden', async () => {
    const { os, boss, since } = await open(), walked = await walk(os, boss, ann, since), all = [...walked.values()].join('\n'), here = new Set(found(all))
    expect(found(walked.get('/texts')!)).toContain('row.story')
    // The extension does hand out rows, so finding none of them for the others says something.
    expect(found(walked.get('/ext/')!).length).toBeGreaterThan(3)
    // Of these the owner is not the one it is for, or its door is the page of a customer.
    expect([...planted].filter((one) => !here.has(one) && !['guard', 'site.mine', 'spot'].includes(one) || (one === 'site.mine' && !here.has(one)))).toEqual([])
  })
  for (const who of ['wes', 'gus', 'scout']) it(`gives ${who} none of them`, async () => {
    const { os, boss, since } = await open(), walked = await walk(os, boss, who, since)
    expect(leaks(walked, OPEN(who))).toEqual([]); expect([...walked].filter(([, text]) => /^500|That went wrong/m.test(text)).map(([name]) => name)).toEqual([])
    if (who === 'wes') { expect(walked.get('/all')).toContain('"left":5'); expect(walked.get('/all')).toContain('Part of this is not for you.'); expect(walked.get('/follow')).toContain('"left":0.') }
  })
  it('gives a colleague nothing that is somebody’s own', async () => { const { os, boss, since } = await open(); expect(leaks(await walk(os, boss, 'bob', since), (place) => !COLLEAGUE.has(place))).toEqual([]) })
  it('says nothing to somebody who is not signed in', async () => { const { os, since } = await open(), out = new Browser(os), walked = new Map<string, string>(); for (const [name, go] of Object.entries(DOORS)) if (name !== '/follow') walked.set(name, await go(out, { since, who: 'nobody' })); expect(leaks(walked, OPEN(''))).toEqual([]) })
  it('tells a phone no more than the page', async () => {
    const { os } = await open(), told: Told[] = [], data = mkdtempSync(join(tmpdir(), 'os-walk-')); folders.push(data)
    const box = os.box, phones = openPhones({ keep: sqliteKeep(data), box, seat: async (id) => { const { box: theirs } = asThem(box, { person: id })!; theirs.me = id; return theirs }, inFront: () => false, from: 'https://team.test', post: (async (_: unknown, words: string) => { told.push(JSON.parse(words) as Told); return 'sent' }) as never })
    await phones.join('wes', { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: Buffer.from([4, ...crypto.getRandomValues(new Uint8Array(64))]).toString('base64url'), auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url') } }, 'Phone')
    box.quietly(() => { box.put('room', { id: 'two', name: '', kind: 'direct', people: [ann, 'wes'], order: 3, read: {} }) })
    const by = box.all('message').find((one) => one.via)!, notice = box.all('notice').find((one) => one.to === 'wes' && one.via)!, message: Message = { ...by, id: 'direct', room: 'two', at: Date.now() }
    box.quietly(() => { box.put('message', message) })
    try {
      phones.heard([{ of: 'notice', was: null, now: notice as Notice }, { of: 'message', was: null, now: message }])
      const deadline = performance.now() + 8_000
      while (told.length < 2 && performance.now() < deadline) await delay(100)
      // Include any trailing delivery from the same flush in the leak check.
      await delay(100)
    } finally { phones.stop() }
    expect(told.length).toBeGreaterThan(1); expect(found(JSON.stringify(told))).toEqual([])
  }, 15_000)
})

describe('a guess', () => {
  const answer = async (me: Browser, one: Change) => { const said = await me.ask('POST', '/api/changes', { changes: [one] }), { why } = await said.json() as { why?: string }; return `${said.status} ${why ?? ''}` }
  // Whether a change changes anything is an answer too: a right guess and a wrong one hear the same.
  it('is answered the same whether it was right or wrong', async () => {
    const { os } = await open(), wes = await enter(os, 'wes'), bob = await enter(os, 'bob'), said = os.box.all('message').find((one) => one.via === 'rule')!, words = said.words
    for (const [who, of, item, right, wrong] of [
      [wes, 'trip', 'dearer', { cents: COST }, { cents: 5 }], [wes, 'batch', 'lot', { cents: COST }, { cents: 5 }], [wes, 'row', 'tea', { values: { cost: COST } }, { values: { cost: 5 } }], [wes, 'message', said.id, { words }, { words: 'x' }],
      [bob, 'day', 'd', { title: mark('day.private') }, { title: 'x' }], [wes, 'leave', 'l1', { kind: 'sick' }, { kind: 'holiday' }], [wes, 'thread', 't', { page: { key: os.box.one('thread', 't')!.page!.key } }, { page: { key: 'x' } }],
    ] as const) { const a = await answer(who, guess(of, item, right, right) as never), z = await answer(who, guess(of, item, wrong, wrong) as never), b = await answer(who, guess(of, item, { x: 1 }, right) as never), y = await answer(who, guess(of, item, { x: 1 }, wrong) as never); expect([of, a, b]).toEqual([of, z, y]); expect(b, of).toMatch(/^403|^404 That is not here/) }
  })
  it('does not call a table by its name to somebody it is hidden from', async () => { const { os } = await open(); await expect(os.write('wes', [edit('row', null, row('n', 'secret', { name: 'x' }, { by: 'wes' }))])).rejects.toThrow(/^(?!.*ZQ)/) })
  it('still lets them do what is theirs to do with it', async () => {
    const { os } = await open(), notice = os.box.all('notice').find((one) => one.to === 'wes' && one.via)!, wes = await enter(os, 'wes'), mine = (await (await wes.ask('GET', '/api/all')).json() as { held: Held }).held.notice!.find((one) => one.id === notice.id)!
    expect(await answer(wes, edit('notice', mine, { ...mine, read: true }))).toBe('200 '); expect(os.box.one('notice', notice.id)).toMatchObject({ read: true, words: notice.words })
  })
})

it('previews and commits the owner media library through the workspace database', async () => {
  const { os, boss } = await open(), colleague = await enter(os, 'wes')
  const manifest = [{ fileId: 'guide', name: 'guide.pdf', folderPath: 'Hướng dẫn lắp đặt', mimeType: 'application/pdf', sizeBytes: 2048, sha256: 'a'.repeat(64), modifiedTime: '2026-01-01T00:00:00Z' }]
  const post = (dryRun: boolean) => boss.ask('POST', '/api/media/drive-import', { manifest, dryRun })
  const list = async () => (await boss.ask('GET', '/api/media/library?q=huong')).json()
  expect((await colleague.ask('POST', '/api/media/drive-import', { manifest, dryRun: false })).status).toBe(404)
  expect((await boss.ask('GET', '/api/media/taxonomy')).status).toBe(200)
  expect(await (await post(true)).json()).toMatchObject({ imported: 1 })
  expect(await list()).toEqual([])
  expect(await (await post(false)).json()).toMatchObject({ imported: 1 })
  expect(await (await post(false)).json()).toMatchObject({ imported: 0, skippedDuplicates: 1 })
  expect(await list()).toMatchObject([{ labels: { contentType: 'install_guide' } }])
  expect((await colleague.ask('GET', '/api/media/library')).status).toBe(404)
})
