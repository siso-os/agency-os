// The ground under a business: an older file opens in new code, nobody changes the log quietly, somebody can be gone for good, and a copy
// opens. On real SQLite files; the older one is made by the tables as they were sent out before there were steps.
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Bill, type Change, type Held, type Kind, type Kinds, type Letter, type Person, type Row, type Table, type Thread } from '../workspace/src/base/model.ts'
import { write } from '../workspace/src/docs/write.ts'
import { send, signLetter } from '../workspace/src/print/letters.ts'
import { sniff, typeOf } from '../workspace/src/server/bytes.ts'
import { checkCopy, goBack, raiseFile, sqliteKeep } from '../workspace/src/server/keep.ts'
import { isDue, lastTried, weekly } from '../workspace/src/server/rehearse.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { STEPS } from '../workspace/src/server/steps.ts'

const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { vi.restoreAllMocks(); vi.useRealTimers(); for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const folder = () => { const made = mkdtempSync(join(tmpdir(), 'os-safe-')); folders.push(made); return made }
const base = (at: string, name = 'business.db') => new DatabaseSync(join(at, name))
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })

const NAME = 'Nguyễn Thị Hồng Nhung', NUMBER = '+84 912 345 678', MAIL = 'nhung.hn@post.test', HOME = '12 Phố Hàng Bông, Hà Nội'
const guests: Table = { id: 'guests', name: 'Guests', one: 'Guest', icon: 'Users', order: 1, by: 'ann', at: 0, views: [], fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 'p', name: 'Phone', type: 'phone' }, { id: 'e', name: 'Email', type: 'email' }, { id: 'a', name: 'Address', type: 'text' }, { id: 'f', name: 'Papers', type: 'file' }] }
const jobs: Table = { id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Table2', order: 2, by: 'ann', at: 0, views: [], fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 'g', name: 'Guest', type: 'link', to: 'guests' }] }
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values, by: 'ann', at: 1, made: 1 })
const first = (): Held => { const held = bare({ name: 'Team', currency: 'GBP' }, { id: 'ann', name: 'Ann' }); return { ...held, person: [...held.person!, PERSON('bob'), PERSON('olga', { access: 'owner' })], table: [...held.table!, guests, jobs],
  row: [row('r-nhung', 'guests', { n: NAME, p: '0912 345 678', e: MAIL, a: HOME, f: ['f-id'] }), row('r-lan', 'guests', { n: 'Trần Lan', p: '+84 987 654 321' }), row('j-1', 'jobs', { n: `Tiles for ${NAME}`, g: ['r-nhung', 'r-lan'] })],
  room: [{ id: 'hall', name: 'hall', kind: 'room', people: ['ann', 'bob'], order: 1, read: {} }],
  message: [{ id: 'm-1', room: 'hall', by: 'bob', at: 5, words: `Call ${NAME} on 0912.345.678 before noon`, marks: {} }],
  file: [{ id: 'f-id', name: 'passport.png', folder: null, type: 'image/png', size: 1, by: 'ann', at: 1 }],
  thread: [{ id: 't-1', wire: 'web', who: { name: NAME, phone: '84912345678' }, row: 'r-nhung', state: 'open', read: {}, at: 1, made: 1 } as Thread, { id: 't-2', wire: 'web', who: { name: 'Lan', phone: '84987654321' }, row: 'r-lan', state: 'open', read: {}, at: 1, made: 1 } as Thread],
  turn: [{ id: 'u-1', thread: 't-1', way: 'in', by: '', at: 2, words: 'my gate code is wisteria-9', files: ['f-turn'] }, { id: 'u-2', thread: 't-2', way: 'in', by: '', at: 2, words: 'hello from Lan' }],
  bill: [{ id: 'b-1', way: 'in', number: 'INV-1', who: NAME, address: HOME, email: MAIL, row: 'r-nhung', lines: [{ id: 'l', words: 'Tiles', count: 2, price: 1950 }], tax: '20', currency: 'GBP', sent: '2026-01-01', due: '2026-01-02', state: 'sent', by: 'ann', at: 1 } satisfies Bill],
  payment: [{ id: 'p-1', dir: 'in', way: 'cash', for: 'part', amount: 1000, currency: 'GBP', bill: 'b-1', by: 'ann', at: 3 }] } }
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode('face-of-nhung')])
async function open(at = folder()) { const os = await serve({ keep: sqliteKeep(at), first }); opened.push(os); return Object.assign(os, { at }) }
class Browser {
  cookie = ''; readonly os: Served; readonly from: string
  constructor(os: Served, from = '10.0.0.1') { this.os = os; this.from = from }
  async ask(method: string, path: string, body?: unknown, lines: Record<string, string> = {}): Promise<Response> {
    const raw = body instanceof Blob, answer = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.cookie ? { cookie: this.cookie } : {}), ...(raw ? { 'content-type': body.type } : {}), ...lines }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) }), this.from)
    const set = answer.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0]!
    return answer
  }
  /** As the window does it: it first reads whom this takes away, and says so with the yes. */
  async forget(id: string, papers?: unknown) { const { is } = await (await this.ask('GET', `/api/forget?of=row&id=${id}`)).json() as { is?: string }; return this.ask('POST', '/api/forget', { of: 'row', id, papers, is }) }
  put(...changes: Change[]) { return this.ask('POST', '/api/changes', { changes }) }
}
async function enter(os: Served, person: string, from?: string) { const one = new Browser(os, from), link = (await os.link(person)).split('/').at(-1); expect((await one.ask('POST', '/api/door', { link })).status).toBe(200); return one }
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: '', at: 1 })

/** A file as the code before there were steps left it. */
function older(at: string, many = 3) {
  const db = base(at)
  db.exec(`CREATE TABLE items (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID;
    CREATE TABLE log (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, item TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, was TEXT, now TEXT);
    CREATE TABLE files (id TEXT PRIMARY KEY, type TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, bytes BLOB NOT NULL); CREATE TABLE secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;`)
  const all = Object.entries(first()).flatMap(([kind, list]) => (list ?? []).map((one) => [kind, one] as const)); let n = 0
  db.exec('BEGIN') // one write to the disk: a thousand small ones took two minutes on a busy machine, and once the test's three
  for (const [kind, one] of all) { db.prepare('INSERT INTO items VALUES (?, ?, ?)').run(kind, one.id, JSON.stringify(one)); db.prepare('INSERT INTO log VALUES (?, ?, ?, ?, ?, ?, NULL, ?)').run(++n, `c${n}`, kind, one.id, 'ann', n, JSON.stringify(one)) }
  for (let i = 0; i < many; i++) db.prepare('INSERT INTO log VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(++n, `c${n}`, 'row', 'j-1', 'bob', n, '{"order":1}', '{"order":1}')
  db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run('f-id', 'image/png', 'ann', 1, PNG); db.prepare("INSERT INTO secrets VALUES ('key/x', '{}')").run(); db.exec('COMMIT')
  const items = JSON.stringify(db.prepare('SELECT * FROM items ORDER BY kind, id').all()), log = db.prepare('SELECT n, id, kind, item, who, at, was, now FROM log ORDER BY n').all(); db.close(); return { items, log }
}

describe('an older business in newer code', () => {
  it('opens with everything it had, tied from its first entry, and opens again', async () => {
    const at = folder(), had = older(at, 1_300)
    for (let n = 0; n < 2; n++) {
      const keep = sqliteKeep(at); expect(await keep.checkLog()).toMatchObject({ ok: true, many: had.log.length }); expect((await keep.file('f-id'))!.bytes).toEqual(PNG); expect(await keep.secrets.get('key/x')).toBe('{}'); await keep.close()
      const db = base(at); expect(JSON.stringify(db.prepare('SELECT * FROM items ORDER BY kind, id').all())).toBe(had.items); expect(db.prepare('SELECT n, id, kind, item, who, at, was, now FROM log ORDER BY n').all()).toEqual(had.log); db.close()
    }
    const os = await open(at); os.box.patch('row', 'j-1', { order: 7 }); await os.box.settled(); await os.close()
    const keep = sqliteKeep(at); expect((await keep.checkLog()).ok).toBe(true); await keep.close()
  })
  it('leaves it to whoever installs versions, when it is told to, and that one does it on a copy, whole or not at all', async () => {
    const at = folder(), file = join(at, 'business.db'), had = older(at), before = readFileSync(file); vi.stubEnv('MANAGED', '1')
    try {
      expect(() => sqliteKeep(at)).toThrow(`npm start raise ${file}`); expect(existsSync(join(at, 'copies'))).toBe(false)
      const same = base(at); same.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE'); same.close(); expect(readFileSync(file).length).toBe(before.length)
      expect(raiseFile(file)).toEqual({ from: 0, to: STEPS.length }); expect(raiseFile(file)).toEqual({ from: STEPS.length, to: STEPS.length })
      const keep = sqliteKeep(at); expect(await keep.checkLog()).toMatchObject({ ok: true, many: had.log.length }); await keep.close()
      // A new house has nothing to take further.
      await sqliteKeep(folder()).close()
    } finally { vi.unstubAllEnvs() }
    const bad = folder(); older(bad); const db = base(bad); db.exec('DROP TABLE log; CREATE TABLE log (n INTEGER PRIMARY KEY, salt TEXT)'); db.close(); const as = readFileSync(join(bad, 'business.db'))
    expect(() => raiseFile(join(bad, 'business.db'))).toThrow(); expect(readFileSync(join(bad, 'business.db')).equals(as)).toBe(true)
  })
  it('a copy without the tables a machine keeps for its own jobs opens and works, and they are there again', async () => {
    const at = folder(), own = ['job', 'ran', 'out', 'out_to', 'out_rules'], made = await open(at); await made.close()
    const db = base(at); for (const name of own) db.exec(`DROP TABLE ${name}`); db.close()
    const os = await open(at); os.box.patch('row', 'j-1', { order: 8 }); await os.box.settled(); await os.close()
    const now = base(at); expect(own.map((name) => typeof (now.prepare(`SELECT count(*) AS n FROM ${name}`).get() as { n: number }).n)).toEqual(own.map(() => 'number')); now.close()
  })
  it('refuses a newer one in a plain sentence and leaves it word for word as it was', () => {
    const at = folder(); older(at); void sqliteKeep(at).close()
    const db = base(at); db.prepare("UPDATE about SET value = ? WHERE key = 'version'").run(String(STEPS.length + 1)); db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); db.close()
    const was = readFileSync(join(at, 'business.db'))
    expect(() => sqliteKeep(at)).toThrow(/newer version.*Nothing was changed\. Update this workspace/); expect(() => checkCopy(join(at, 'business.db'))).toThrow(/newer version/)
    expect(readFileSync(join(at, 'business.db')).equals(was)).toBe(true)
  })
  it('lays a copy aside before it changes how things are kept, once, and the version before goes back to it', async () => {
    const at = folder(), had = older(at), laid = () => readdirSync(join(at, 'copies')).filter((one) => one.startsWith('before-step-')); void sqliteKeep(at).close(); void sqliteKeep(at).close()
    expect(laid()).toHaveLength(1); const kept = base(join(at, 'copies'), laid()[0]); expect(JSON.stringify(kept.prepare('SELECT * FROM items ORDER BY kind, id').all())).toBe(had.items); expect(kept.prepare("SELECT 1 FROM sqlite_master WHERE name = 'about'").get()).toBeUndefined(); kept.close()
    // As the version before would find it: the data is one step on, and the copy of before that step lies there.
    const db = base(at); db.prepare("UPDATE about SET value = ? WHERE key = 'version'").run(String(STEPS.length + 1)); db.exec('DELETE FROM items'); renameSync(join(at, 'copies', laid()[0]!), join(at, 'copies', `before-step-${STEPS.length + 1}-20261225-090000.db`))
    expect(() => goBack(at)).toThrow('The business is running'); db.close()
    expect(() => sqliteKeep(at)).toThrow(/newer version.*npm start back/)
    const { from, aside, checked } = goBack(at)
    expect(checked).toEqual(checkCopy(join(at, 'business.db')))
    expect(readdirSync(at).some(name => name.startsWith('.restore-'))).toBe(false)
    expect(from).toContain(`before-step-${STEPS.length + 1}-`); const then = base(join(at, 'copies'), aside.split('/').at(-1)); expect(then.prepare('SELECT COUNT(*) AS n FROM items').get()).toEqual({ n: 0 }); then.close()
    const keep = sqliteKeep(at); expect((await keep.checkLog()).ok).toBe(true); await keep.close(); const now = base(at); expect(JSON.stringify(now.prepare('SELECT * FROM items ORDER BY kind, id').all())).toBe(had.items); now.close()
  })
  it('a new business has nothing to lay aside, and there is nothing to go back to', () => {
    const at = folder(); void sqliteKeep(at).close(); expect(existsSync(join(at, 'copies'))).toBe(false); expect(() => goBack(at)).toThrow('There is no copy of before an update')
  })
  it('half a step is none: a file that cannot be brought up stays as it was', () => {
    const at = folder(), had = older(at), db = base(at); db.exec("CREATE TRIGGER no BEFORE UPDATE ON log WHEN old.n = 5 BEGIN SELECT RAISE(ABORT, 'full'); END"); db.close()
    expect(() => sqliteKeep(at)).toThrow('full')
    const after = base(at); expect(after.prepare('SELECT * FROM log ORDER BY n').all()).toEqual(had.log); expect(after.prepare("SELECT 1 FROM sqlite_master WHERE name = 'about'").get()).toBeUndefined(); after.close()
  })
  it('code from before the chain cannot write past it, and hears why', () => {
    const at = folder(); older(at); void sqliteKeep(at).close(); const db = base(at)
    expect(() => db.prepare("INSERT INTO log (n, id, kind, item, who, at) VALUES (999, 'x', 'row', 'j-1', 'bob', 1)").run()).toThrow(/newer version/); db.close()
  })
})

describe('the log', () => {
  /** Whoever has the file can lift its rules. The chain says it afterwards. */
  const by = (at: string, sql: string) => { const db = base(at); for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'log'").all()) db.exec(`DROP TRIGGER ${String(name)}`); db.exec(sql); db.close() }
  const check = async (at: string) => { const keep = sqliteKeep(at), said = await keep.checkLog(); await keep.close(); return said }
  it('refuses to be edited, and names the first entry that was', async () => {
    const at = folder(); older(at); await sqliteKeep(at).close(); const db = base(at)
    expect(() => db.exec("UPDATE log SET now = '{}' WHERE n = 4")).toThrow(/not edited/); expect(() => db.exec('DELETE FROM log WHERE n = 4')).toThrow(/not taken out/); db.close()
    for (const [sql, wrong] of [["UPDATE log SET now = '{}' WHERE n IN (6, 4)", { n: 4, why: 'changed' }], ["UPDATE log SET who = 'olga' WHERE n = 3", { n: 3, why: 'changed' }], ['UPDATE log SET at = 77 WHERE n = 5', { n: 5, why: 'changed' }], ['DELETE FROM log WHERE n = 4', { n: 5, why: 'missing' }], ['DELETE FROM log WHERE n = 1', { n: 2, why: 'missing' }], ["UPDATE log SET now = '{}', salt = 'mine' WHERE n = 6", { n: 6, why: 'changed' }]] as const) {
      const one = folder(); older(one); await sqliteKeep(one).close(); by(one, sql); expect(await check(one), sql).toMatchObject({ ok: false, wrong })
    }
    const cut = folder(), { log } = older(cut); await sqliteKeep(cut).close(); by(cut, `DELETE FROM log WHERE n = ${log.length}`); expect(await check(cut)).toMatchObject({ ok: false, wrong: { n: log.length - 1, why: 'cut' } })
    const none = folder(); older(none); await sqliteKeep(none).close(); by(none, 'DELETE FROM log'); expect(await check(none)).toMatchObject({ ok: false, wrong: { n: 0, why: 'cut' } })
  })
  it('of a business that is used holds, and an owner alone may ask', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob')
    expect((await ann.ask('GET', '/api/ground')).status).toBe(200); expect((await bob.ask('GET', '/api/ground')).status).toBe(403)
    expect(await (await ann.ask('GET', '/api/ground')).json()).toMatchObject({ log: { ok: true }, tried: null, tries: true, room: { many: expect.any(Number), bytes: expect.any(Number), most: 120_000_000 } })
  })
})

/** All a file and what lies beside it say, as they lie there. */
const raw = (at: string) => Buffer.concat(readdirSync(at).filter((one) => one.startsWith('business.db')).map((one) => readFileSync(join(at, one))))
const stands = (at: string, words: string) => [words, words.normalize('NFD')].some((one) => raw(at).includes(Buffer.from(one)))
describe('somebody who wants to be gone', () => {
  async function lived() {
    const os = await open(), ann = await enter(os, 'ann')
    await ann.ask('PUT', '/api/files/f-id', new Blob([PNG], { type: 'image/png' })); await ann.ask('PUT', '/api/files/f-turn', new Blob([PNG], { type: 'image/png' }))
    // They had another number before, and somebody wrote things about them that are gone from the pages, not from the log.
    const now = os.box.one('row', 'r-nhung')!; expect((await ann.put(edit('row', now, { ...now, values: { ...now.values, p: '0908 777 666' } }))).status).toBe(200)
    const later = os.box.one('row', 'r-nhung')!; await ann.put(edit('row', later, { ...later, values: { ...later.values, p: '0912 345 678' } }))
    const said = { id: 'm-2', room: 'hall', by: 'ann', at: 6, words: `${NAME.toUpperCase()} again, (+84) 908-777-666`, marks: {} }; await ann.put(edit('message', null, said)); await ann.put(edit('message', os.box.one('message', 'm-2')!, null))
    await os.box.settled()
    return { os, ann }
  }
  it('removes linked personal details and bytes from disk while loose mentions stay', async () => {
    const { os, ann } = await lived(), secrets = ['0912 345 678', '84912345678', '0908 777 666', MAIL, HOME, 'wisteria-9', 'face-of-nhung']
    for (const one of secrets) expect(stands(os.at, one), `before: ${one}`).toBe(true)
    const said = await ann.forget('r-nhung'); expect(said.status).toBe(200); expect(await said.json()).toMatchObject({ files: 2, maybe: 2 })
    for (const one of secrets) expect(stands(os.at, one), `after: ${one}`).toBe(false)
    expect(raw(os.at).includes(Buffer.from('hello from Lan'))).toBe(true)
  })
  it('keeps the books without them, everybody else as they were, and the chain whole', async () => {
    const { os, ann } = await lived(), at = (await (await ann.ask('GET', '/api/all')).json() as { at: number }).at
    await ann.forget('r-nhung')
    const { box } = os, bill = box.one('bill', 'b-1')!
    expect(bill).toMatchObject({ number: 'INV-1', who: 'Erased customer', lines: [{ words: 'Tiles', count: 2, price: 1950 }], state: 'sent' }); expect(bill).toMatchObject({ row: 'r-nhung', address: '', email: '' })
    expect(box.one('payment', 'p-1')).toMatchObject({ amount: 1000, bill: 'b-1' })
    expect(box.one('row', 'r-nhung')).toMatchObject({ erased: true, values: { n: 'Erased customer' } })
    for (const [of, id] of [['thread', 't-1'], ['turn', 'u-1'], ['file', 'f-id']] as const) expect(box.one(of, id), id).toBeUndefined()
    expect(box.one('row', 'r-lan')!.values.n).toBe('Trần Lan'); expect(box.one('turn', 'u-2')!.words).toBe('hello from Lan')
    expect(box.one('row', 'j-1')!.values).toEqual({ n: `Tiles for ${NAME}`, g: ['r-nhung', 'r-lan'] }); expect(box.one('message', 'm-1')!.words).toBe(`Call ${NAME} on 0912.345.678 before noon`)
    // A page that was away meanwhile gets all of it anew, so nothing of them stays on it.
    const reader = (await ann.ask('GET', `/api/follow?from=${at}`)).body!.pipeThrough(new TextDecoderStream()).getReader(); let heard = ''; while (!heard.includes('event: all')) heard += (await reader.read()).value; void reader.cancel(); expect(heard).not.toContain('wisteria-9')
    expect(await (await ann.ask('GET', '/api/ground')).json()).toMatchObject({ log: { ok: true } })
    // Everything goes on, also after a new start.
    await ann.put(edit('row', box.one('row', 'r-lan')!, { ...box.one('row', 'r-lan')!, order: 9 })); const items = JSON.stringify(box.all('bill')); await os.close()
    const again = await open(os.at); expect(JSON.stringify(again.box.all('bill'))).toBe(items); expect(again.box.one('row', 'r-lan')!.order).toBe(9)
    const db = base(os.at); for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'log'").all()) db.exec(`DROP TRIGGER ${String(name)}`); const one = db.prepare("SELECT n FROM log WHERE item = 'b-1'").get()!; db.exec(`UPDATE log SET now = '{"who":"Somebody"}' WHERE n = ${String(one.n)}`); db.close()
    const keep = sqliteKeep(os.at); expect(await keep.checkLog(), 'a cleaned entry is guarded too').toMatchObject({ ok: false, wrong: { n: one.n, why: 'changed' } }); await keep.close()
  })
  it('even a matching name and phone in an unrelated message need a separate choice', async () => {
    const os = await open(), ann = await enter(os, 'ann'), mai = row('r-mai', 'guests', { n: 'Mai', p: '0911 000 111' }), twin = row('r-twin', 'guests', { n: 'Trần Lan', p: '0922 000 222' })
    await ann.put(edit('row', null, mai), edit('row', null, twin), edit('message', null, { id: 'm-3', room: 'hall', by: 'ann', at: 7, words: 'Mai paints the hall, 0911000111 is hers', marks: {} }))
    expect(await (await ann.forget('r-mai')).json()).toMatchObject({ maybe: 1 }); expect(os.box.one('message', 'm-3')!.words).toBe('Mai paints the hall, 0911000111 is hers')
    await ann.forget('r-lan'); expect(os.box.one('row', 'r-twin')!.values).toMatchObject({ n: 'Trần Lan', p: '0922 000 222' }); expect(os.box.one('thread', 't-2')).toBeUndefined()
  })
  it('names what they signed before it takes it, and takes nothing of it while nobody was told', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), { box } = os, page = (id: string, only?: string[]) => ({ id, parent: null, order: 1, title: `Page ${id}`, body: write('We agree.'), by: only?.[0] ?? 'ann', at: 1, made: 1, ...(only ? { only } : {}) })
    await ann.put(edit('doc', null, page('open'))); await bob.put(edit('doc', null, page('own', ['bob'])))
    const sent = (id: string, more: object) => { const one = send(box, { of: 'doc', id, who: NAME, sign: true, ...more }, Date.now()) as Letter; return one }
    const byRow = sent('open', { row: 'r-nhung' }), byMail = sent('own', { email: MAIL.toUpperCase(), by: 'bob' }), hidden = sent('own', { row: 'r-nhung', by: 'bob' }), byTalk = sent('open', { thread: 't-1' }), other = sent('open', { row: 'r-lan' }), unsigned = sent('open', { row: 'r-nhung' })
    for (const one of [byRow, byMail, byTalk, other, hidden]) expect(signLetter(box, one, { name: NAME, from: '1' }, Date.now())).toBeTruthy()
    box.patch('thread', 't-1', { papers: { old: { title: 'House rules', body: write('No smoking.'), by: 'ann', at: 1, yes: { name: NAME, at: 2 } }, waits: { title: 'Not yet', body: write('.'), by: 'ann', at: 1 } } }); await box.settled()
    const unlinked = box.one('letter', byMail.id)
    const ask = async (who: Browser, id = 'r-nhung') => who.ask('GET', `/api/forget?of=row&id=${id}`)
    // Ann runs the place, and still a page that is only Bob's is counted for her and not named.
    const said = await (await ask(ann)).json() as { papers: string[]; more: number }; expect(said.more).toBe(1); expect(new Set(said.papers)).toEqual(new Set([`letter/${byRow.id}`, `letter/${byTalk.id}`, `letter/${unsigned.id}`, 'thread/t-1/old']))
    expect(await (await ann.ask('GET', '/api/forget?of=thread&id=t-1')).json()).toEqual(said); expect((await ask(bob)).status).toBe(403); expect((await ask(ann, 'nobody')).status).toBe(404); expect(await (await ask(ann, 'r-lan')).json()).toMatchObject({ papers: [`letter/${other.id}`], more: 0 })
    for (const papers of [undefined, 0, 3, 4, 'all']) { const no = await ann.forget('r-nhung', papers); expect(no.status, String(papers)).toBe(409); expect((await no.json() as { why: string }).why).toContain('Nothing was erased') }
    expect(box.one('row', 'r-nhung')).toBeTruthy(); expect(box.one('letter', byRow.id)!.signed!.name).toBe(NAME)
    expect((await ann.forget('r-nhung', 5)).status).toBe(200)
    for (const one of [byRow, hidden, byTalk, unsigned]) expect(box.one('letter', one.id)).toBeUndefined()
    expect(box.one('letter', other.id)!.signed).toBeTruthy(); expect(box.one('letter', byMail.id)).toEqual(unlinked); for (const one of [byRow.key, hidden.key]) expect(stands(os.at, one)).toBe(false); expect(stands(os.at, 'House rules')).toBe(false)
  })
  it('is an owner’s to do, and waits for the second yes where the house wants one', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), olga = await enter(os, 'olga')
    expect((await bob.ask('POST', '/api/forget', { of: 'row', id: 'r-nhung' })).status).toBe(403); expect((await ann.ask('POST', '/api/forget', { of: 'row', id: 'nobody' })).status).toBe(404); expect((await ann.ask('POST', '/api/forget', { of: 'bill', id: 'b-1' })).status).toBe(400)
    await ann.put(edit('gate', null, { id: 'g', on: 'row', table: 'guests', does: 'gone', who: 'owner', two: true, by: 'ann', at: 1 }))
    const waits = await ann.forget('r-nhung'); expect(waits.status).toBe(202); const { asked: { deed } } = await waits.json() as { asked: { deed: string } }
    expect(os.box.one('row', 'r-nhung')).toBeTruthy(); const was = os.box.one('deed', deed)!
    const yes = await olga.put(edit('row', os.box.one('row', 'r-nhung')!, null), edit('deed', was, { ...was, state: 'done', said: { by: 'olga', at: Date.now() } })); expect(await yes.json()).not.toHaveProperty('why'); expect(yes.status).toBe(200)
    expect(os.box.one('row', 'r-nhung')?.erased).toBe(true); expect(os.box.one('thread', 't-1')).toBeUndefined(); expect(stands(os.at, MAIL)).toBe(false); expect(stands(os.at, 'wisteria-9')).toBe(false)
    expect(await (await ann.ask('GET', '/api/ground')).json()).toMatchObject({ log: { ok: true } })
  })
  it('a deed that calls itself an erasing is nobody’s to write by hand', async () => {
    const os = await open(), bob = await enter(os, 'bob'), out = edit('row', os.box.one('row', 'r-nhung')!, null)
    expect((await bob.put(out, edit('deed', null, { id: 'd-bob', by: 'bob', at: 1, tool: 'forget', state: 'asks', changes: [out], told: '' }))).status).toBe(403); expect(os.box.one('row', 'r-nhung')).toBeTruthy()
  })
})

describe('getting everything back', () => {
  it('opens a copy in an empty place, finds all of it, writes that down, and leaves nothing lying about', async () => {
    const os = await open(); await os.close(); const keep = sqliteKeep(os.at); vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 9 * 86_400_000)
    const try1 = weekly(keep), said = await try1(); expect(said).toMatchObject({ ok: true, things: expect.any(Number) }); expect(said!.things).toBeGreaterThan(10); expect(await lastTried(keep)).toEqual(said); expect(await try1(), 'once is enough for a week').toBeNull(); expect(existsSync(join(os.at, 'rehearsal'))).toBe(false); await keep.close()
  })
  it('says so when the copy is not the business', async () => {
    const at = folder(); older(at); const keep = sqliteKeep(at); await keep.close(); const db = base(at); for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'log'").all()) db.exec(`DROP TRIGGER ${String(name)}`); db.exec("UPDATE log SET now = '{}' WHERE n = 4"); db.close()
    const again = sqliteKeep(at); expect(await again.rehearse!()).toMatchObject({ ok: false, why: 'the log does not fit at entry 4' }); expect(existsSync(join(at, 'rehearsal'))).toBe(false); await again.close()
  })
  it('comes round once a week, at night, and the next night after one that went wrong', () => {
    const DAY = 86_400_000, last = { at: 0, ok: true, things: 1, files: 0, changes: 1 }
    expect([isDue(last, 0, 6 * DAY, 3), isDue(last, 0, 7 * DAY, 12), isDue(last, 0, 7 * DAY, 3), isDue(last, 0, 8 * DAY, 12), isDue({ ...last, ok: false }, 0, DAY, 3), isDue(null, 0, 1_000, 3), isDue(null, 0, 2 * DAY, 12)]).toEqual([false, false, true, true, true, false, true])
  })
})

describe('the doors', () => {
  it('another role or another place counts from the next moment, and signs nobody out', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), phone = await enter(os, 'bob', '10.0.0.9'), person = () => os.box.one('person', 'bob')!
    await ann.put(edit('person', person(), { ...person(), about: 'paints' })); expect((await bob.ask('GET', '/api/all')).status).toBe(200)
    const link = (await os.link('bob')).split('/').at(-1); const sees = async (one: Browser) => { const answer = await one.ask('GET', '/api/all'); return [answer.status, Object.keys(((await answer.json()) as { held: { day?: object } }).held.day ?? {}).length] }, before = await sees(bob)
    await ann.put(edit('person', person(), { ...person(), access: 'guest' })); for (const one of [bob, phone]) { const now = await sees(one); expect(now[0]).toBe(200); expect(now[1]).toBeLessThanOrEqual(before[1]!) }
    expect((await bob.ask('POST', '/api/door', { link })).status).toBe(200); await ann.put(edit('person', person(), { ...person(), team: 'Leeds' })); expect((await bob.ask('GET', '/api/all')).status).toBe(200); expect((await ann.ask('GET', '/api/all')).status).toBe(200)
  })
  it('a link that was used answers 410, and the eleventh wrong one from one address 429', async () => {
    const os = await open(), link = (await os.link('bob')).split('/').at(-1), one = new Browser(os, '10.0.0.2'), other = new Browser(os, '10.0.0.3')
    expect((await one.ask('POST', '/api/door', { link })).status).toBe(200); expect((await other.ask('POST', '/api/door', { link })).status).toBe(410); expect((await other.ask('POST', '/api/door/look', { link })).status).toBe(410)
    for (let n = 0; n < 10; n++) expect((await other.ask('POST', '/api/door', { link: `wrong-${n}` })).status).toBe(410)
    const no = await other.ask('POST', '/api/door', { link: 'wrong-again' }); expect(no.status).toBe(429); expect(Number(no.headers.get('retry-after'))).toBeGreaterThan(0)
    const good = (await os.link('bob')).split('/').at(-1); expect((await other.ask('POST', '/api/door', { link: good })).status, 'not even a right one').toBe(429); expect((await new Browser(os, '10.0.0.4').ask('POST', '/api/door', { link: good })).status).toBe(200)
  })
  it('a file is what its first bytes say, not what it calls itself', async () => {
    const os = await open(), ann = await enter(os, 'ann'), page = new TextEncoder().encode('<script>alert(1)</script>'), put = async (id: string, bytes: Uint8Array<ArrayBuffer>, type: string) => { await ann.ask('PUT', `/api/files/${id}`, new Blob([bytes], { type })); const { headers } = await ann.ask('GET', `/api/files/${id}`); return [headers.get('content-type'), headers.get('content-disposition')] }
    expect(await put('a', page, 'image/png')).toEqual(['application/octet-stream', 'attachment']); expect(await put('b', PNG, 'text/html')).toEqual(['image/png', 'inline']); expect(await put('c', PNG, 'image/jpeg')).toEqual(['image/png', 'inline'])
    const text = (words: string) => new TextEncoder().encode(words); expect(sniff(text('%PDF-1.7'))).toBe('application/pdf'); expect(sniff(text('RIFF....WEBP'))).toBe('image/webp'); expect(typeOf(text('....ftypM4A '), 'audio/mp4')).toBe('audio/mp4'); expect(typeOf(text('a,b'), 'text/csv')).toBe('text/csv'); expect(sniff(new Uint8Array())).toBeUndefined()
  })
})

describe('the backup knows every step the house takes', () => {
  it('takes a store that stands at the newest step', async () => {
    const [{ STEPS }, { SCHEMA_VERSION }] = await Promise.all([import('../workspace/src/server/steps.ts'), import('../workspace/ops/restore/common.mjs')])
    expect(SCHEMA_VERSION).toBe(STEPS.length)
  })
})
