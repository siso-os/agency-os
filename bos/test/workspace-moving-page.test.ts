// @vitest-environment node
// Moving a business in the way an owner does it on the page: the file goes up in pieces, it is looked at, it comes in while everybody waits, and it can
// go back out. The commands run in this process here; `workspace-moving-command.test.ts` runs them beside a built server. Everything in it is made up.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { movingCommand } from '../workspace/src/moving/command.ts'
import { movingDesk, othersDone, type MovingDesk } from '../workspace/src/moving/door.ts'
import { writer, type Line } from '../workspace/src/moving/format.ts'
import type { MovingNow } from '../workspace/src/moving/names.ts'
import { standing, type Standing } from '../workspace/src/server/aside.ts'
import { goBack, sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Served } from '../workspace/src/server/server.ts'
import { openServer } from '../workspace/src/server/start.ts'
import { AT, Browser, WORD, folder, named, shutAll } from './workspace-ways-kit.ts'

const MOVES = ['move-in', 'move-undo', 'move-back']
const shut: (() => Promise<void>)[] = []
afterEach(async () => { for (const one of shut.splice(0)) await one(); await shutAll() })

async function house(before?: (args: readonly string[]) => void | Promise<void>) {
  const data = folder(), ran: string[][] = []
  const runs = async (args: readonly string[]) => {
    ran.push([...args]); await before?.(args); const [what, ...rest] = args
    if (MOVES.includes(what!)) return movingCommand(what as 'move-in', rest, data)
    if (what === 'back') { goBack(data, rest[0]); return '' }
    mkdirSync(dirname(rest[0]!), { recursive: true }); const keep = sqliteKeep(data); await keep.backup(rest[0]!); await keep.close(); return ''
  }
  let stand: Standing
  const desk: MovingDesk = movingDesk({ data, runs, aside: (work) => stand.aside(work) })
  stand = await standing({ open: () => openServer({ data, moving: desk, backupStatus: undefined }), answering: ({ os }) => (request, from) => os.fetch(request, from), shown: async () => new Response('built page'), lost: (error) => { throw error } })
  shut.push(async () => { await desk.idle(); await stand.close() })
  const os = { fetch: (request: Request, from = '10.0.0.1') => stand.handle(request, from), link: (who?: string) => stand.now().os.link(who) } as unknown as Served
  const box = () => stand.now().os.box, owner = box().all('person').find((one) => one.access === 'owner')!, boss = await named(os, owner.id), currency = box().one('house', 'house')!.currency
  const file = (name: string, lines: Line[], owed = { theirs: 600_000, ours: 0 }, made = Date.UTC(2026, 11, 20)) => { const path = join(data, name), out = writer(path, { format: 'business-records', version: 1, source: 'made-up/shop', made, kind: 'whole', name: 'Made-up shop', currency, digits: new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits! }); for (const one of lines) out.line(one); out.end(owed); return readFileSync(path) }
  const up = async (bytes: Uint8Array, at = 0, part = bytes.length, name = 'shop.jsonl', mark = 'one') => { const answer = await os.fetch(new Request(`${AT}/api/moving/file?${new URLSearchParams({ name, mark, size: String(bytes.length), at: String(at) })}`, { method: 'PUT', headers: { origin: AT, cookie: [...boss.jar].map(([key, value]) => `${key}=${value}`).join('; ') }, body: bytes.slice(at, at + part) })); return { status: answer.status, ...((await answer.json()) as MovingNow & { why?: string }) } }
  const now = async () => { await desk.idle(); return boss.say<MovingNow>('GET', '/api/moving') }
  return { data, os, box, boss, owner, desk, ran, file, up, now, stand: () => stand }
}
const LINES: Line[] = [
  { area: 'supplier', id: 'v', name: 'Invented Supply' }, { area: 'product', id: 'p1', name: 'Pan', code: 'PAN-1', price: 500_000, cost: 300_000, supplier: 'v' },
  { area: 'customer', id: 'c1', name: 'Invented Buyer', phone: '0000000001' },
  { area: 'order', id: '1', number: 'DH1', customer: 'c1', who: 'Invented Buyer', at: Date.UTC(2026, 11, 14), state: 'done', taxIn: true, lines: [{ id: 'a', words: 'Pan', count: 2, price: 500_000, product: 'p1' }], total: 1_000_000 },
  { area: 'payment', id: '1', order: '1', at: Date.UTC(2026, 11, 15), dir: 'in', way: 'cash', amount: 400_000 },
]

describe('a business comes in from the page', () => {
  it('takes the file in pieces, looks, brings it in while everybody waits, takes it back, and can go back to the copy', async () => {
    let inside = () => {}, open = () => {}; const began = new Promise<void>((done) => { inside = done }), goes = new Promise<void>((done) => { open = done })
    const at = await house(async (args) => { if (args[0] === 'move-in' && !args.includes('--dry')) { inside(); await goes } }), { boss, box, os } = at, bytes = at.file('whole.jsonl', LINES), half = Math.floor(bytes.length / 2), orders = () => box().all('order').filter((one) => one.number === 'DH1')
    expect((await at.up(bytes, half)).status).toBe(409)
    expect(await at.up(bytes, 0, half)).toMatchObject({ status: 200, file: { name: 'shop.jsonl', bytes: half, size: bytes.length } })
    expect((await boss.say('POST', '/api/moving/look', { what: 'in' })).status).toBe(409)
    // The same piece twice lies there once.
    expect((await at.up(bytes, half, 10)).status).toBe(200); expect((await at.up(bytes, 0, half)).status).toBe(200)
    expect(await at.up(bytes, half)).toMatchObject({ status: 200, file: { bytes: bytes.length } })
    // Nothing is written that was not looked at, and not before the owner showed that it is them.
    expect((await boss.say('POST', '/api/moving/does', { what: 'in' })).status).toBe(428); await boss.say('POST', '/api/sure', { word: WORD })
    expect((await boss.say('POST', '/api/moving/does', { what: 'in' })).status).toBe(409)
    expect(await boss.say<MovingNow>('POST', '/api/moving/look', { what: 'in' })).toMatchObject({ status: 200, doing: { what: 'look' } })
    const seen = await at.now(); expect(seen).toMatchObject({ doing: null, came: null, copies: [], look: { what: 'in', ok: true, report: { dry: true, areas: { order: { make: 1 }, payment: { make: 1 } }, owed: { said: { theirs: 600_000 } } } } }); expect(orders()).toEqual([])

    expect(await boss.say<MovingNow>('POST', '/api/moving/does', { what: 'in' })).toMatchObject({ status: 200, doing: { what: 'copy' } }); await began
    // Meanwhile nobody is let into half a business, and everybody hears when it opens again.
    const ask = (path: string, accept = '*/*') => os.fetch(new Request(AT + path, { headers: { accept } }))
    const api = await ask('/api/boot'); expect([api.status, api.headers.get('retry-after'), await api.json()]).toMatchObject([503, '4', { moving: true }])
    const page = await ask('/p/some-order', 'text/html'); expect(page.status).toBe(503); expect(await page.text()).toContain('Back in a moment')
    expect((await ask('/api/alive')).status).toBe(200); expect(await (await ask('/assets/index.js')).text()).toBe('built page')
    open()
    const done = await at.now(); expect(done).toMatchObject({ status: 200, doing: null, file: null, look: null, came: { source: 'made-up/shop' }, last: { what: 'in', ok: true, report: { dry: false } } }); expect(done.copies).toHaveLength(1); expect(done.last!.copy).toBe(done.copies[0]!.name)
    expect(orders()).toHaveLength(1); expect(existsSync(join(at.data, 'moving/in.jsonl'))).toBe(false)

    // The changes for the old system, which hold customers: they are asked for again too.
    await boss.say('POST', '/api/sure', { word: WORD }); await boss.say('POST', '/api/moving/changes'); expect((await at.now()).changes).toMatchObject({ bytes: expect.any(Number), back: { areas: {} } })
    const got = await boss.ask('GET', '/api/moving/changes'); expect(got.status).toBe(200); expect(got.headers.get('content-disposition')).toContain('attachment'); expect(await got.text()).toContain('"kind":"changes"')

    // A minute later the server has written on the product by itself what it still lacks. That is nobody's work, so the business can still go back out.
    await boss.say('POST', '/api/jobs/way'); expect(at.box().all('row').some((one) => one.way)).toBe(true)
    await boss.say('POST', '/api/moving/look', { what: 'undo' }); const { look } = await at.now(); expect(look, JSON.stringify(look)).toMatchObject({ what: 'undo', ok: true, undone: { dry: true } }); expect(orders()).toHaveLength(1)
    expect((await boss.say('POST', '/api/moving/does', { what: 'undo' })).status).toBe(200); const undone = await at.now(); expect(undone, JSON.stringify(undone.last)).toMatchObject({ came: null, last: { what: 'undo', ok: true } }); expect(orders()).toEqual([])

    // The copy of before the undo still has it.
    const copy = undone.copies[0]!.name; expect((await boss.say('POST', '/api/sure', { word: WORD })).status).toBe(200)
    expect((await boss.say('POST', '/api/moving/does', { what: 'back', copy: '../business.db' })).status).toBe(404)
    expect((await boss.say('POST', '/api/moving/does', { what: 'back', copy })).status).toBe(200); expect(await at.now()).toMatchObject({ came: { source: 'made-up/shop' }, last: { what: 'back', ok: true } }); expect(orders()).toHaveLength(1)
  })
  it('names what cannot come, and brings the rest in only when the owner leaves it out', async () => {
    const at = await house(), { boss } = at, odd = at.file('odd.jsonl', LINES.map((one) => (one.area === 'order' ? { ...one, total: 999_999 } : one)))
    await at.up(odd); await boss.say('POST', '/api/sure', { word: WORD }); await boss.say('POST', '/api/moving/look', { what: 'in' })
    const no = await at.now(); expect(no.look).toMatchObject({ ok: false, words: expect.any(String), report: { out: expect.arrayContaining([expect.objectContaining({ area: 'order', id: '1', named: false })]) } })
    expect((await boss.say('POST', '/api/moving/does', { what: 'in' })).status).toBe(409)
    await boss.say('POST', '/api/moving/look', { what: 'in', leave: ['order/1', 'payment/1'] }); expect((await at.now()).look).toMatchObject({ ok: true, leave: ['order/1', 'payment/1'] })
    await boss.say('POST', '/api/moving/does', { what: 'in' }); const went = (await at.now()).last; expect(went, went?.words).toMatchObject({ ok: true }); expect(at.ran.at(-1)).toEqual(['move-in', expect.any(String), '--json', '--leave', 'order/1,payment/1'])
    expect(at.box().all('order')).toEqual([])
    expect((await boss.say('POST', '/api/moving/look', { what: 'in', leave: ['order/1,--keep'] })).status).toBe(409)
  })
  it('opens again and says so when it did not go through, and answers nobody but an owner', async () => {
    const at = await house((args) => { if (args[0] === 'move-in' && !args.includes('--dry')) throw new Error('The disk broke.') }), { boss, os } = at
    await at.up(at.file('whole.jsonl', LINES)); await boss.say('POST', '/api/sure', { word: WORD }); await boss.say('POST', '/api/moving/look', { what: 'in' }); await at.now()
    await boss.say('POST', '/api/moving/does', { what: 'in' }); expect(await at.now()).toMatchObject({ status: 200, last: { what: 'in', ok: false, words: 'The disk broke.' }, came: null, file: { name: 'shop.jsonl' } }); expect(await boss.who()).toBe(at.owner.id)
    expect(await new Browser(os).ask('GET', '/api/moving').then((one) => one.status)).toBe(401)
    const { id: _id, access: _access, email: _email, ...like } = at.owner; await at.stand().now().os.write(at.owner.id, [{ id: 'c1', of: 'person', item: 'sam', was: null, now: { ...like, id: 'sam', name: 'Sam', email: 'sam@team.test', access: 'member' }, by: at.owner.id, at: 1 }])
    const sam = await named(os, 'sam'); for (const [method, path] of [['GET', '/api/moving'], ['POST', '/api/moving/look'], ['POST', '/api/moving/does'], ['DELETE', '/api/moving/file']] as const) expect((await sam.say(method, path, method === 'POST' ? { what: 'in' } : undefined)).status).toBe(403)
  })
  it('takes a piece again whose answer got lost, and lets nobody else write over a file on its way', async () => {
    const at = await house(), whole = at.file('whole.jsonl', LINES), half = Math.floor(whole.length / 2), of = { name: 'shop.jsonl', mark: 'one', size: whole.length }, first = whole.slice(0, half), rest = whole.slice(half)
    expect(at.desk.piece(of, 0, first, 'olga').file).toMatchObject({ bytes: half }); expect(() => at.desk.piece({ ...of, mark: 'two' }, 0, first, 'ann')).toThrow('Somebody else'); expect(() => at.desk.piece({ ...of, mark: '' }, 0, first, 'olga')).toThrow('could not be read')
    expect(at.desk.piece(of, half, rest, 'olga').file).toMatchObject({ bytes: whole.length }); expect(at.desk.piece(of, half, rest, 'olga').file).toMatchObject({ bytes: whole.length }); expect(readFileSync(join(at.data, 'moving/in.jsonl'))).toEqual(whole)
    // It is through now, so another owner may bring another file; what was looked at is then looked at anew.
    expect(at.desk.piece({ ...of, mark: 'two' }, 0, first, 'ann').file).toMatchObject({ mark: 'two', bytes: half })
  })
  it('gives copies made within one second a name each, says so when the server was stopped in the middle, and keeps the last three copies', async () => {
    const at = await house(), { boss } = at, bytes = at.file('whole.jsonl', LINES)
    // The server asks who it is again after each move, for it opened anew.
    const goes = async (what: 'in' | 'undo') => {
      await boss.say('POST', '/api/sure', { word: WORD }); await boss.say('POST', '/api/moving/look', { what }); await at.now()
      expect(await boss.say('POST', '/api/moving/does', { what })).toMatchObject({ status: 200 }); expect((await at.now()).last).toMatchObject({ what, ok: true })
    }
    for (let n = 0; n < 2; n++) { await at.up(bytes); await goes('in'); await goes('undo') }
    expect(readdirSync(join(at.data, 'copies')).filter((one) => one.startsWith('before-moving-'))).toHaveLength(3)
    const notes = join(at.data, 'moving/now.json'); writeFileSync(notes, JSON.stringify({ ...(JSON.parse(readFileSync(notes, 'utf8')) as object), last: null, begun: { what: 'in', at: 5, ok: false } }))
    expect(movingDesk({ data: at.data, runs: async () => '', aside: (work) => work() }).now().last).toEqual({ what: 'in', at: 5, ok: false, stopped: true })
    // Whoever is alone with it is waited for, and one who is gone is not.
    writeFileSync(join(at.data, 'moving/pid'), '999999999'); await othersDone(at.data, 60_000); expect(existsSync(join(at.data, 'moving/pid'))).toBe(false)
  })
})
