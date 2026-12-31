// The bank behind a real server: who sees a line, who may say what it was, what nobody may change, and what is left of a customer who is gone.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { always, book, bookSure, bringIn, isDone, takeBack, takeOut, waiting } from '../workspace/src/bank/books.ts'
import { whole, type Line } from '../workspace/src/bank/sheet.ts'
import { Box } from '../workspace/src/base/box.ts'
import { newId, type Account, type Bill, type Change, type Entry, type Held, type Kind, type Kinds, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { isKept } from '../workspace/src/order-rules/acts.ts'
import { FULL } from '../workspace/src/roles/things.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part }), base = { by: 'ann', at: 1 }
const ACCOUNT: Account = { ...base, id: 'main', name: 'Current', currency: 'EUR' }
const bill = (id: string, cents: number, who: string, more: Partial<Bill> = {}): Bill => ({ ...base, id, way: 'in', number: id, who, lines: [{ id: 'l', words: 'Work', count: 1, price: cents }], tax: '0', currency: 'EUR', sent: '2027-03-01', due: '2027-03-15', state: 'sent', ...more })
const GUESTS: Table = { ...base, id: 'guests', name: 'Guests', one: 'Guest', icon: 'Users', order: 1, views: [], fields: [{ id: 'n', name: 'Name', type: 'text' }] }
const BOOKS: Role = { ...base, id: 'books', name: 'Books', icon: 'Banknote', order: 1, opens: ['money', 'own'], parts: { bills: FULL, orders: FULL }, tables: {} }
async function open(more: Partial<Held> = {}) {
  const data = mkdtempSync(join(tmpdir(), 'os-bank-')); folders.push(data)
  const os = await serve({ keep: sqliteKeep(data), first: (): Held => { const held = bare({ name: 'Team', currency: 'EUR', zone: 'UTC' }, { id: 'ann', name: 'Ann' }); return { ...held, role: [BOOKS], person: [...held.person!, PERSON('zoe', { access: 'owner' }), PERSON('bob'), PERSON('cat', { roles: ['books'] }), PERSON('bot', { agent: true, boss: 'ann' }), PERSON('low', { agent: true, boss: 'bob' })], bill: [bill('INV-1', 5000, 'Nguyễn Thị Linh'), bill('INV-2', 700, 'Bo Reed')], ...more } as Held } }); opened.push(os)
  return os
}
/** What this person's own window holds, writing the way it does. */
async function seat(os: Served, who: string): Promise<Box> {
  const link = (await os.link(who)).split('/').at(-1), door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1'), cookie = door.headers.get('set-cookie')!.split(';')[0]!
  const { held } = await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie } }), '10.0.0.1')).json() as { held: Held }, box = new Box({ read: async () => held, write: async (changes: Change[]) => { const said = await os.fetch(new Request(`${AT}/api/changes`, { method: 'POST', headers: { cookie, origin: AT }, body: JSON.stringify({ changes }) }), '10.0.0.1'); if (said.status !== 200) throw new Error(`${said.status} ${((await said.json()) as { why?: string }).why ?? ''}`) } } as never, held)
  box.me = who; return box
}
const file = (lines: Partial<Line>[]) => whole({ format: 'csv', currency: 'EUR', left: [], lines: lines.map((one) => ({ on: '2027-03-10', cents: -100, words: 'x', ...one })) })
const LINES = [{ cents: 5000, words: 'NGUYEN THI LINH INV-1 CK', iban: 'DE001' }, { cents: -999, words: 'SPOTIFY P1' }, { cents: 700, words: 'BO REED INV-2' }]
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null, by: string): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by, at: 1 })
const says = async (run: Promise<unknown>) => run.then(() => 'yes', (error: Error) => error.message)

describe('the bank behind a server', () => {
  it('an owner brings a file in, books it, takes it back, and takes the file out', async () => {
    const os = await open(), box = await seat(os, 'ann'), { statement } = bringIn(box, ACCOUNT, file(LINES), 'a.csv'); expect(await isKept(box)).toBe(true); expect(os.box.all('entry')).toHaveLength(3)
    expect(bookSure(box)).toBe(2); expect(await isKept(box)).toBe(true); expect(os.box.one('bill', 'INV-1')).toMatchObject({ state: 'paid', paid: '2027-03-10' }); expect(os.box.all('payment')[0]).toMatchObject({ on: '2027-03-10', way: 'transfer', bill: expect.stringMatching(/^INV/) as string })
    for (const one of box.all('entry').filter((each) => each.did)) expect(takeBack(box, one.id, 'x')).toBeUndefined()
    // Money that goes back waits for a second person: nothing moves until one says yes, and whoever asked is not that one.
    expect(await isKept(box)).toBe(false); expect(os.box.one('bill', 'INV-1')).toMatchObject({ state: 'paid' }); expect(os.box.all('entry').filter((one) => one.did)).toHaveLength(2)
    const asks = (one: Box) => one.all('deed').filter((each) => each.state === 'asks'), mine = await seat(os, 'ann'), zoe = await seat(os, 'zoe'); expect(asks(zoe)).toHaveLength(2)
    for (const one of asks(mine)) expect(agree(mine, one)).toBe('moved')
    for (const one of asks(zoe)) expect(agree(zoe, one)).toBe('done')
    expect(await isKept(zoe)).toBe(true); expect(os.box.one('bill', 'INV-1')).toMatchObject({ state: 'sent' }); expect(os.box.all('entry').every((one) => !one.did)).toBe(true)
    const after = await seat(os, 'ann'); expect(takeOut(after, statement!)).toBe(false)
    const second = bringIn(after, ACCOUNT, file([{ words: 'wrong file' }]), 'b.csv'); expect(takeOut(after, second.statement!)).toBe(true); expect(await isKept(after)).toBe(true); expect(os.box.all('statement')).toHaveLength(1)
  })
  it('whoever keeps the books sees it and may do the same, and nobody else sees a line', async () => {
    const os = await open(); bringIn(await seat(os, 'ann').then((box) => (void 0, box)), ACCOUNT, file(LINES), 'a.csv'); await new Promise((done) => { setTimeout(done, 100) })
    const many = async (who: string) => { const box = await seat(os, who); return (['account', 'statement', 'entry'] as const).map((of) => box.all(of).length) }
    expect([await many('cat'), await many('zoe'), await many('bob')]).toEqual([[1, 1, 3], [1, 1, 3], [0, 0, 0]])
    const cat = await seat(os, 'cat'); expect(bookSure(cat)).toBe(2); expect(await isKept(cat)).toBe(true); expect(os.box.all('entry').filter((one) => one.did?.by === 'cat')).toHaveLength(2)
  })
  it('nobody writes the bank differently, and nobody says yes in another name', async () => {
    const os = await open(), box = await seat(os, 'ann'); bringIn(box, ACCOUNT, file(LINES), 'a.csv'); bookSure(box); await box.settled()
    const [done, free] = [os.box.all('entry').find((one) => one.did)!, os.box.all('entry').find((one) => !one.did)!], did = { by: 'ann', at: 1, acts: [] }
    const tried: [string, Entry, Partial<Entry>][] = [['cents', free, { cents: -1 }], ['words', free, { words: 'y' }], ['day', free, { on: '2027-01-01' }], ['in the name of another', free, { did: { ...did, by: 'zoe' } }], ['a yes changed underneath', done, { did: { ...done.did!, acts: [] } }], ['a yes that is gone without a trace', done, { did: undefined }], ['taken back by another', done, { did: undefined, was: [{ ...done.did!, back: { by: 'zoe', at: 2 } }] }], ['another yes than there was', done, { did: undefined, was: [{ ...done.did!, acts: [], back: { by: 'ann', at: 2 } }] }]]
    for (const [name, was, part] of tried) { expect(await says(os.write('ann', [edit('entry', was, { ...was, ...part }, 'ann')])), name).not.toBe('yes'); expect(os.box.one('entry', was.id), name).toEqual(was) }
    expect(await says(os.write('ann', [edit('entry', done, null, 'ann')]))).not.toBe('yes'); expect(await says(os.write('ann', [edit('account', os.box.one('account', 'main')!, null, 'ann')]))).not.toBe('yes'); expect(await says(os.write('ann', [edit('statement', os.box.all('statement')[0]!, null, 'ann')]))).not.toBe('yes')
    expect(await says(os.write('bob', [edit('entry', free, { ...free, did: { ...did, by: 'bob' } }, 'bob')]))).not.toBe('yes'); expect(await says(os.write('bob', [edit('entry', null, { ...free, id: 'new', by: 'bob' }, 'bob')]))).not.toBe('yes')
  })
  it('only an owner lets sure ones go by themselves', async () => {
    const os = await open({ account: [ACCOUNT] }), was = os.box.one('account', 'main')!
    expect(await says(os.write('cat', [edit('account', was, { ...was, alone: true }, 'cat')]))).not.toBe('yes'); expect(await says(os.write('zoe', [edit('account', was, { ...was, alone: true }, 'zoe')]))).toBe('yes'); expect(os.box.one('account', 'main')!.alone).toBe(true)
  })
  it('a yes has to come to what the bank says, and one payment stands beside one line', async () => {
    const os = await open(), box = await seat(os, 'ann'); bringIn(box, ACCOUNT, file([...LINES, { cents: 5000, words: 'again' }]), 'a.csv'); bookSure(box); await box.settled()
    const done = os.box.all('entry').find((one) => one.did && one.cents === 5000)!, twin = os.box.all('entry').find((one) => one.words === 'again')!, other = os.box.all('entry').find((one) => one.words === 'SPOTIFY P1')!, pay = done.did!.acts[0]!, yes = (one: Entry, acts: typeof done.did extends undefined ? never : NonNullable<Entry['did']>['acts']) => os.write('ann', [edit('entry', one, { ...one, did: { by: 'ann', at: 2, acts } }, 'ann')])
    expect(await says(yes(twin, [{ do: 'payment', id: pay.id }]))).not.toBe('yes'); expect(await says(yes(other, [{ do: 'payment', id: pay.id }]))).not.toBe('yes'); expect(await says(yes(other, []))).not.toBe('yes'); expect(await says(yes(other, [{ do: 'payment', id: 'none' }]))).not.toBe('yes'); expect(await says(yes(other, [{ do: 'move', id: twin.id }]))).not.toBe('yes')
  })
  it('two people at once: the second hears that it is done, and nothing is paid twice', async () => {
    const os = await open(), ann = await seat(os, 'ann'); bringIn(ann, ACCOUNT, file(LINES), 'a.csv'); await ann.settled()
    const zoe = await seat(os, 'zoe'), line = (box: Box) => box.all('entry').find((one) => one.cents === 5000)!, acts = [{ do: 'pay' as const, of: 'bill' as const, id: 'INV-1', cents: 5000 }]
    expect(book(ann, line(ann), acts)).toBeUndefined(); expect(book(zoe, line(zoe), acts)).toBeUndefined(); const kept = [await isKept(ann), await isKept(zoe)], late = kept[0] ? zoe : ann
    // Whichever of the two is heard first is the one that counts.
    expect(kept.filter(Boolean)).toHaveLength(1); expect(os.box.all('payment')).toHaveLength(1); expect(isDone(late, line(late))).toBe(false)
  })
  it('a rule is anybody’s who keeps the books', async () => { const os = await open(), cat = await seat(os, 'cat'); always(cat, { words: 'SPOTIFY', way: 'out', heap: 'Software' }); expect(await isKept(cat)).toBe(true); expect(os.box.all('habit')).toHaveLength(1); const bob = await seat(os, 'bob'); expect(bob.all('habit')).toEqual([]); always(bob, { words: 'x', way: 'out', heap: 'y' }); expect(await isKept(bob)).toBe(false) })
  it('only the linked bank entry is cleared and the sums stay', async () => {
    const row: Row = { ...base, id: 'linh', table: 'guests', order: 1, made: 1, values: { n: 'Nguyễn Thị Linh' } } as never, os = await open({ table: [GUESTS], row: [row], bill: [bill('INV-1', 5000, 'Nguyễn Thị Linh', { row: 'linh' }), bill('INV-2', 700, 'Bo Reed')] }), box = await seat(os, 'ann')
    bringIn(box, ACCOUNT, file([...LINES, { cents: 800, words: 'Tien NGUYEN THI LINH' }]), 'a.csv'); bookSure(box); await box.settled(); expect(waiting(box)).toHaveLength(2)
    const link = (await os.link('ann')).split('/').at(-1), cookie = (await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1')).headers.get('set-cookie')!.split(';')[0]!
    const { is } = await (await os.fetch(new Request(`${AT}/api/forget?of=row&id=linh`, { headers: { cookie } }), '10.0.0.1')).json() as { is: string }, gone = await os.fetch(new Request(`${AT}/api/forget`, { method: 'POST', headers: { cookie, origin: AT }, body: JSON.stringify({ of: 'row', id: 'linh', is }) }), '10.0.0.1'); expect(gone.status).toBe(200)
    const all = JSON.stringify([os.box.all('entry'), os.box.all('bill'), os.box.all('payment')]); expect(all).not.toMatch(/LINH INV-1|Linh|DE001/); expect(all).toContain('Tien NGUYEN THI LINH'); expect(all).toContain('Bo Reed'); expect(os.box.all('entry').map((one) => one.cents).sort()).toEqual([-999, 5000, 700, 800].sort())
    const since = await (await os.fetch(new Request(`${AT}/api/then?from=${Date.now() - 60_000}&until=${Date.now()}`, { headers: { cookie } }), '10.0.0.1')).text(); // The import predates the link. Its original side is independent.
    expect(since).toContain('NGUYEN THI LINH INV-1 CK')
  })
})
