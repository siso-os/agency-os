// What was changed without a connection outlives the page it was changed on. A made-up server that can be out of reach, and pages that come and go.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { onto } from '../workspace/src/base/merge.ts'
import { Asked, Away, KINDS, Twice, type Change, type Held, type Order, type Payment, type Row, type Source, type Table } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { draftIn, keepUnsent, signOut, type KeptStep, type StepStore } from '../workspace/src/sync/kept.ts'
import { saidOf } from '../workspace/src/sync/left-said.ts'

/** A disk that only keeps what was written to it, and copies as a disk does. */
function disk(): StepStore & { rows: KeptStep[] } { const rows: KeptStep[] = []; return { rows, async put(one) { const at = rows.findIndex((each) => each.key === one.key); if (at < 0) rows.push(structuredClone(one)); else rows[at] = structuredClone(one) }, async drop(key) { const at = rows.findIndex((each) => each.key === key); if (at >= 0) rows.splice(at, 1) }, all: async () => structuredClone(rows) } }
const table: Table = { id: 'goods', name: 'Goods', icon: 'Package', by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'number' }, { id: 'stock', name: 'Stock', type: 'number' }, { id: 'note', name: 'Note', type: 'text' }] } as unknown as Table
const row = (id: string, values: Record<string, unknown>): Row => ({ id, table: 'goods', values, by: 'ann', at: 1 }) as unknown as Row
class Server {
  held: Map<string, unknown> = new Map(); away = false; lostAnswer = false; rule?: (changes: Change[]) => Error | undefined; wrote: Change[][] = []; known = new Set<string>()
  constructor() { const all: Held = { ...bare({ name: 'Shop', lang: 'en' }, { id: 'ann', name: 'Ann' }), table: [table], row: [row('r1', { name: 'Cup', price: 100 }), row('r2', { name: 'Bowl', price: 200 })] }; for (const kind of KINDS) for (const one of all[kind] ?? []) this.held.set(`${kind}/${one.id}`, one) }
  read = (): Held => Object.fromEntries(KINDS.map((kind) => [kind, [...this.held].flatMap(([key, one]) => (key.startsWith(`${kind}/`) ? [structuredClone(one)] : []))])) as Held
  /** As the real one: a change it knows by its id is done already. */
  take(asked: Change[]) { const changes = asked.filter((one) => !this.known.has(one.id)); if (!changes.length) return; for (const { id } of changes) this.known.add(id); this.wrote.push(structuredClone(changes)); for (const { of, item, was, now } of changes) { const key = `${of}/${item}`, next = onto(was, now, this.held.get(key) ?? null); if (next) this.held.set(key, structuredClone(next)); else this.held.delete(key) } }
  source(): Source { return { installationId: 'here', rules: true, read: async () => this.read(), write: async (changes: Change[]) => { if (this.away) throw new Away('away'); const no = this.rule?.(changes); if (no) throw no; this.take(changes); if (this.lostAnswer) throw new Away('the answer was lost') } } as unknown as Source }
  row = (id: string) => this.held.get(`row/${id}`) as Row | undefined
}
/** Every page before this one is gone. */
const GONE = { request: async (name: string, _: object, run: (lock: unknown) => unknown) => { if (name === 'ws-kept') await run(null) }, query: async () => ({ held: [] }) }
/** The locks of one browser, for all its pages: one at a time under a name, in the order they asked. */
function browser() {
  const held = new Set<string>(), line = new Map<string, Promise<unknown>>()
  return { held, request: async (name: string, _: object, run: (lock: unknown) => unknown) => { const mine = (line.get(name) ?? Promise.resolve()).then(async () => { held.add(name); try { await run(null) } finally { held.delete(name) } }); line.set(name, mine); await mine }, query: async () => ({ held: [...held].map((name) => ({ name })) }) }
}
const visit = async (server: Server, store: StepStore, who = 'ann', more: Parameters<typeof keepUnsent>[1] = {}) => { const box = new Box(server.source(), server.read()); box.me = who; const unsent = await keepUnsent(box, { store, locks: GONE, line: null, ...more }); return { box, unsent: unsent! } }
const price = (box: Box, id: string, price: number) => box.patch('row', id, { values: { ...box.one('row', id)!.values, price } })
const settle = async ({ box, unsent }: Awaited<ReturnType<typeof visit>>, ms = 450) => { await box.settled(); await new Promise((done) => setTimeout(done, ms)); await unsent.quiet() }

describe('what was changed without a connection', () => {
  it('is sent by the next page when the one it was made on is gone, in the order it was made, and once', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true
    price(one.box, 'r1', 110); price(one.box, 'r1', 120); one.box.put('row', row('r3', { name: 'Plate', price: 300 })); await settle(one)
    expect(store.rows).toHaveLength(3); expect(server.row('r1')!.values.price).toBe(100)
    one.box.dispose(); server.away = false
    const two = await visit(server, store); await settle(two)
    expect(two.unsent.now()).toEqual({ back: 3, moved: [], refused: [] }); expect(server.row('r1')!.values.price).toBe(120); expect(server.row('r3')!.values.name).toBe('Plate'); expect(store.rows).toEqual([])
    const many = server.wrote.length, three = await visit(server, store); await settle(three); expect(three.unsent.now().back).toBe(0); expect(server.wrote.length).toBe(many)
  })
  it('is not made twice when it had got there and only the answer was lost', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.lostAnswer = true
    one.box.put('row', row('r3', { name: 'Plate', price: 300 })); price(one.box, 'r1', 130); await settle(one); one.box.dispose(); server.lostAnswer = false
    server.take([{ id: 'x', of: 'row', item: 'r1', by: 'ann', at: 2, was: server.row('r1')!, now: { ...server.row('r1')!, values: { name: 'Cup', price: 130 } } } as Change])
    const many = server.wrote.length, two = await visit(server, store); await settle(two)
    expect(two.unsent.now()).toEqual({ back: 0, moved: [], refused: [] }); expect(server.wrote.length).toBe(many); expect(store.rows).toEqual([]); expect([...server.held.keys()].filter((key) => key === 'row/r3')).toHaveLength(1)
  })
  it('keeps what somebody else changed beside it, and never writes over the same part without being told to', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true
    price(one.box, 'r1', 150); price(one.box, 'r2', 250); await settle(one); one.box.dispose(); server.away = false
    const theirs = (id: string, values: Record<string, unknown>) => server.take([{ id: `t${id}`, of: 'row', item: id, by: 'bob', at: 5, was: server.row(id)!, now: { ...server.row(id)!, values: { ...server.row(id)!.values, ...values } } } as Change])
    theirs('r1', { name: 'Big cup' }); theirs('r2', { price: 999 })
    const two = await visit(server, store); await settle(two)
    expect(server.row('r1')!.values).toEqual({ name: 'Big cup', price: 150 }); expect(server.row('r2')!.values.price).toBe(999)
    const { moved } = two.unsent.now(); expect(moved).toHaveLength(1); expect(store.rows).toHaveLength(1)
    // It waits through another visit too, and nothing is lost by looking.
    two.box.dispose(); const three = await visit(server, store); expect(three.unsent.now().moved).toHaveLength(1)
    await three.unsent.mine(moved[0]!.key); await settle(three); expect(server.row('r2')!.values).toEqual({ name: 'Bowl', price: 250 }); expect(store.rows).toEqual([]); expect(three.unsent.now().moved).toEqual([])
  })
  it('leaves it as it stands when they say so', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true; price(one.box, 'r2', 250); await settle(one); server.away = false
    server.take([{ id: 't', of: 'row', item: 'r2', by: 'bob', at: 5, was: server.row('r2')!, now: { ...server.row('r2')!, values: { name: 'Bowl', price: 999 } } } as Change])
    const two = await visit(server, store), [moved] = two.unsent.now().moved; await two.unsent.away(moved!.key); await settle(two); expect(server.row('r2')!.values.price).toBe(999); expect(store.rows).toEqual([])
  })
  it('is nobody else’s: another person on the same machine neither sends nor sees it', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true; price(one.box, 'r1', 170); await settle(one); server.away = false
    const bob = await visit(server, store, 'bob'); await settle(bob); expect(bob.unsent.now()).toEqual({ back: 0, moved: [], refused: [] }); expect(server.row('r1')!.values.price).toBe(100); expect(store.rows).toHaveLength(1)
  })
  it('does not take up what a page that is still open is about to send', async () => {
    const server = new Server(), store = disk(), held = new Set<string>(), locks = { request: async (name: string, _: object, run: (lock: unknown) => unknown) => { if (name === 'ws-kept') await run(null); else held.add(name) }, query: async () => ({ held: [...held].map((name) => ({ name })) }) }
    const first = new Box(server.source(), server.read()); first.me = 'ann'; const one = (await keepUnsent(first, { store, locks, page: 'a' }))!; server.away = true; price(first, 'r1', 180); await first.settled(); await new Promise((done) => setTimeout(done, 450)); await one.quiet(); expect(store.rows).toHaveLength(1)
    const second = new Box(server.source(), server.read()); second.me = 'ann'; const two = (await keepUnsent(second, { store, locks, page: 'b' }))!; expect(two.now().back).toBe(0)
    held.delete('ws-kept a'); const third = new Box(server.source(), server.read()); third.me = 'ann'; expect((await keepUnsent(third, { store, locks, page: 'c' }))!.now().back).toBe(1)
  })
  it('writes nothing down while the server answers, and stays out of a workspace without one', async () => {
    const server = new Server(), store = disk(); let puts = 0; const counted: StepStore = { ...store, put: async (one) => { puts += 1; await store.put(one) } }, one = await visit(server, counted)
    for (let n = 0; n < 20; n += 1) { price(one.box, 'r1', 500 + n); await one.box.settled() } await settle(one); expect(puts).toBe(0); expect(server.row('r1')!.values.price).toBe(519)
    const alone = new Box({ read: async () => ({}), write: async () => {} } as unknown as Source, server.read()); expect(await keepUnsent(alone, { store })).toBeUndefined(); expect(alone.outbox).toBeUndefined()
  })
  const theirs = (server: Server, id: string, values: Record<string, unknown>, by = 'bob') => server.take([{ id: `t${Math.random()}`, of: 'row', item: id, by, at: 5, was: server.row(id)!, now: { ...server.row(id)!, values: { ...server.row(id)!.values, ...values } } } as Change])
  it('changes only what they changed when theirs counts: what somebody else did beside it stays', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true; price(one.box, 'r1', 150); await settle(one); one.box.dispose(); server.away = false
    theirs(server, 'r1', { price: 200, name: 'Ceramic cup', stock: 5 })
    const two = await visit(server, store), [moved] = two.unsent.now().moved; await two.unsent.mine(moved!.key); await settle(two)
    expect(server.row('r1')!.values).toEqual({ name: 'Ceramic cup', price: 150, stock: 5 }); expect(two.box.one('row', 'r1')!.values).toEqual({ name: 'Ceramic cup', price: 150, stock: 5 }); expect(store.rows).toEqual([])
  })
  it('keeps what others put into something they made, when theirs counts, and does not bring back what was thrown away', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.lostAnswer = true; one.box.put('row', row('r3', { name: 'Plate', price: 300 })); await settle(one); one.box.dispose(); server.lostAnswer = false
    theirs(server, 'r3', { price: 310, note: 'Chipped' })
    const two = await visit(server, store), [made] = two.unsent.now().moved; await two.unsent.mine(made!.key); await settle(two); expect(server.row('r3')!.values).toEqual({ name: 'Plate', price: 300, note: 'Chipped' })
    server.away = true; price(two.box, 'r2', 5); await settle(two); two.box.dispose(); server.away = false; server.held.delete('row/r2')
    const three = await visit(server, store), [gone] = three.unsent.now().moved; expect(saidOf(three.box, gone!.step[0]!, 'Something')).toMatchObject({ gone: true, parts: [{ name: 'Price', yours: '5', now: '–' }] })
    await three.unsent.mine(gone!.key); await settle(three); expect(server.row('r2')).toBeUndefined(); expect(store.rows).toEqual([])
  })
  it('writes down what was changed of a thing and nothing else of it', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); theirs(server, 'r1', {}); server.away = true; price(one.box, 'r1', 150); await settle(one)
    expect(JSON.stringify(store.rows)).not.toContain('Cup'); expect(store.rows[0]!.step[0]).toMatchObject({ was: { values: { price: 100 } }, now: { values: { price: 150 } } })
  })
  it('is taken up by one of two pages that come back together, under the ids it was made with', async () => {
    const server = new Server(), store = disk(), locks = browser(), one = await visit(server, store); server.away = true; price(one.box, 'r1', 180); one.box.put('row', row('r3', { name: 'Plate' })); await settle(one); one.box.dispose(); server.away = false
    const made = store.rows.flatMap((each) => each.step.map((change) => change.id)), open = (page: string) => { const box = new Box(server.source(), server.read()); box.me = 'ann'; return keepUnsent(box, { store, locks, page }).then((unsent) => ({ box, unsent: unsent! })) }
    const [a, b] = await Promise.all([open('a'), open('b')]); await settle(a); await settle(b)
    expect([a.unsent.now().back, b.unsent.now().back].sort()).toEqual([0, 2]); expect(server.wrote.flat().map((change) => change.id)).toEqual(made); expect(store.rows).toEqual([])
  })
  it('reaches the server once where a browser has no locks, however many pages send it', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true; price(one.box, 'r1', 180); await settle(one); server.away = false
    const open = () => { const box = new Box(server.source(), server.read()); box.me = 'ann'; return keepUnsent(box, { store, locks: null }).then((unsent) => ({ box, unsent: unsent! })) }, [a, b] = await Promise.all([open(), open()])
    one.box.retry(); await settle(a); await settle(b); await settle(one); expect(server.wrote).toHaveLength(1); expect(server.row('r1')!.values.price).toBe(180); expect(store.rows).toEqual([])
  })
  it('holds back what was done to a thing after a change that waits for a word, and sends it once that is said', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true
    price(one.box, 'r1', 150); one.box.patch('row', 'r1', { values: { ...one.box.one('row', 'r1')!.values, note: 'Now 150' } }); price(one.box, 'r2', 260); await settle(one); one.box.dispose(); server.away = false
    theirs(server, 'r1', { price: 120 })
    const two = await visit(server, store); await settle(two); expect(two.unsent.now()).toMatchObject({ back: 1, moved: [{ moved: true }] }); expect(two.unsent.now().moved).toHaveLength(1)
    expect(server.row('r1')!.values).toEqual({ name: 'Cup', price: 120 }); expect(server.row('r2')!.values.price).toBe(260); expect(store.rows).toHaveLength(2); two.box.dispose()
    // The next visit finds it as it was left.
    const three = await visit(server, store); expect(three.unsent.now().moved).toHaveLength(1); await three.unsent.mine(three.unsent.now().moved[0]!.key); await settle(three)
    expect(server.row('r1')!.values).toEqual({ name: 'Cup', price: 150, note: 'Now 150' }); expect(three.unsent.now()).toMatchObject({ back: 1, moved: [] }); expect(store.rows).toEqual([])
  })
  it('says that it is kept only when it is: not on a full disk, not when it is too much, not before anybody keeps it', async () => {
    const full = async () => { throw new DOMException('full', 'QuotaExceededError') }, warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const server = new Server(), good = await visit(server, disk()), bad = await visit(server, { ...disk(), put: full }), big = await visit(server, disk()), none = new Box(server.source(), server.read()); server.away = true
    price(good.box, 'r1', 1); price(bad.box, 'r1', 2); big.box.patch('row', 'r1', { values: { note: 'x'.repeat(8_100_000) } }); none.patch('row', 'r1', { values: {} }); let told = 0; good.box.subscribe(() => { told += good.box.kept ? 1 : 0 })
    await Promise.all([settle(good), settle(bad), settle(big), none.settled()]); expect([good.box.kept, bad.box.kept, big.box.kept, none.kept]).toEqual([true, false, false, false]); expect(told).toBeGreaterThan(0); expect(warned).toHaveBeenCalled(); warned.mockRestore()
  })
  it('keeps what was changed before the part that keeps it had come, and at once when nobody answers or the page is put away', async () => {
    const server = new Server(), store = disk(), box = new Box(server.source(), server.read()); box.me = 'ann'; server.away = true; price(box, 'r1', 130); await box.settled()
    const unsent = (await keepUnsent(box, { store, locks: GONE }))!; await unsent.quiet(); expect(store.rows).toHaveLength(1); expect(box.kept).toBe(true)
    price(box, 'r1', 131); await box.settled(); await unsent.quiet(); expect(store.rows).toHaveLength(2)
    // A server that is slow to say anything: the page is put away before it does.
    const hides = new EventTarget(); vi.stubGlobal('document', Object.assign(hides, { visibilityState: 'visible' })); const slow = new Box({ ...server.source(), write: () => new Promise(() => {}) } as unknown as Source, server.read()), other = disk(); slow.me = 'ann'; const kept = (await keepUnsent(slow, { store: other, locks: GONE }))!
    price(slow, 'r1', 140); await kept.quiet(); expect(other.rows).toHaveLength(0); Object.assign(hides, { visibilityState: 'hidden' }); hides.dispatchEvent(new Event('visibilitychange')); await kept.quiet(); expect(other.rows).toHaveLength(1); vi.unstubAllGlobals()
  })
  it('sends the rest when one of them cannot be read, and keeps that one with what was made on top of it', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store), warned = vi.spyOn(console, 'warn').mockImplementation(() => {}); server.away = true; price(one.box, 'r1', 110); price(one.box, 'r2', 210); await settle(one); server.away = false
    // Two that no page can lay: of a part that is not there any more, and one the disk gave back broken.
    const good = structuredClone(store.rows[0]!); store.rows.unshift({ ...good, key: 'old', step: [{ ...good.step[0]!, of: 'taken-out' as Change['of'] }] }, { ...good, key: 'broken', step: null as unknown as Change[] })
    const two = await visit(server, store); await settle(two); expect(server.row('r1')!.values.price).toBe(110); expect(server.row('r2')!.values.price).toBe(210)
    expect(store.rows.map((each) => each.key).sort()).toEqual(['broken', 'old']); expect(two.unsent.now()).toMatchObject({ back: 2, moved: [] }); expect(await two.unsent.waits()).toMatchObject({ many: 2 }); expect(warned).toHaveBeenCalled(); warned.mockRestore()
  })
  it('lets go of it on their other open page too when they throw it away, and of nobody else’s', async () => {
    const server = new Server(), store = disk(), lines = [1, 2, 3].map(() => new BroadcastChannel('ws-kept-test')), again = vi.fn(), not = vi.fn()
    try {
      const other = await visit(server, store, 'ann', { line: lines[0], begin: again }), bob = await visit(server, store, 'bob', { line: lines[1], begin: not }), here = await visit(server, store, 'ann', { line: lines[2] })
      Object.assign(here.box.source, { leave: async () => {} }); server.away = true; price(other.box, 'r1', 130); price(bob.box, 'r2', 7); await settle(other); await settle(bob)
      expect(await signOut(here.box)).toEqual({ many: 1, safe: true }); expect(again).not.toHaveBeenCalled()
      expect(await signOut(here.box, 'drop')).toBeNull(); await vi.waitFor(() => expect(again).toHaveBeenCalledTimes(1)); expect(not).not.toHaveBeenCalled(); expect(store.rows.map((each) => each.scope.person)).toEqual(['bob'])
      // The page that starts anew has nothing to bring back.
      server.away = false; const next = await visit(server, store); await settle(next); expect(server.row('r1')!.values.price).toBe(100)
    } finally { for (const line of lines) line.close() }
  })
  it('asks before somebody signs out with changes that wait, and leaves nothing of theirs behind when they give them up', async () => {
    const server = new Server(), store = disk(), bob = await visit(server, store, 'bob'); server.away = true; price(bob.box, 'r2', 7); await settle(bob); let left = 0
    const ann = await visit(server, store); Object.assign(ann.box.source, { leave: async () => { left += 1 } }); price(ann.box, 'r1', 130); await settle(ann)
    expect(await signOut(ann.box)).toEqual({ many: 1, safe: true }); expect(left).toBe(0); expect(store.rows).toHaveLength(2)
    expect(await signOut(ann.box, 'keep')).toBeNull(); expect(left).toBe(1); expect(store.rows).toHaveLength(2)
    expect(await signOut(ann.box, 'drop')).toBeNull(); expect(left).toBe(2); expect(store.rows.map((one) => one.scope.person)).toEqual(['bob'])
    price(ann.box, 'r1', 131); await settle(ann); expect(store.rows).toHaveLength(1)
    // Nothing waits: nobody is asked anything.
    server.away = false; const cy = await visit(server, store, 'cy'); Object.assign(cy.box.source, { leave: async () => { left += 1 } }); price(cy.box, 'r1', 90); expect(await signOut(cy.box)).toBeNull(); expect(left).toBe(3); expect(server.row('r1')!.values.price).toBe(90)
  })
  it('names what differs in a thing that is no row, and shows a switch too', () => {
    const server = new Server(), box = new Box(server.source(), server.read()), house = box.one('house', 'house')!, said = (lang: 'en' | 'vi') => { box.patch('house', 'house', { lang }); return saidOf(box, { id: 'x', of: 'house', item: 'house', by: 'ann', at: 1, was: house, now: { ...house, line: 'Mine', board: true, payto: { holder: 'Shop', number: '123' } } } as Change, 'Something').parts }
    expect(said('en')).toEqual([{ name: 'Line under the name', yours: 'Mine', now: '–' }, { name: 'Weekly board', yours: 'Yes', now: '–' }, { name: 'Account to pay into: Account holder', yours: 'Shop', now: '–' }, { name: 'Account to pay into: Number', yours: '123', now: '–' }])
    expect(said('vi').map((one) => one.name)).toEqual(['Dòng dưới tên', 'Bảng tuần', 'Tài khoản nhận tiền: Chủ tài khoản', 'Tài khoản nhận tiền: Số'])
  })
})

describe('what was typed without a connection and is refused later', () => {
  const sale = (id: string) => ({ id, number: 'S0001', who: 'Lan', lines: [{ id: 'l1', words: 'Cup', count: 2, price: 100, tax: '0' }], currency: 'GBP', state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 5 }], by: 'ann', at: 5 }) as unknown as Order
  const strict = (changes: Change[]) => (changes.some((one) => one.of === 'order' && (one.now as Order | null)?.state === 'confirmed') ? new Error('Every sale needs a phone number') : undefined)
  it('stays on the list with its reason, is not in the books, and is still there after a reload', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true
    one.box.put('order', sale('o1')); await settle(one); expect(store.rows).toHaveLength(1); const typed = store.rows[0]!.typed
    server.rule = strict; server.away = false; one.box.retry(); await settle(one)
    expect(server.held.has('order/o1')).toBe(false); expect(one.box.one('order', 'o1')).toBeUndefined()
    expect(store.rows).toHaveLength(1)
    expect(one.unsent.now().refused).toMatchObject([{ why: 'Every sale needs a phone number', typed }])
    one.box.dispose()
    // It is asked about, not sent again by itself: not even when the rule is gone.
    server.rule = undefined; const two = await visit(server, store); await settle(two)
    expect(two.unsent.now().refused).toMatchObject([{ why: 'Every sale needs a phone number', typed }]); expect(two.unsent.now().back).toBe(0); expect(server.wrote).toEqual([])
    // The next one who signs in here sees nothing of it.
    const bob = await visit(server, store, 'bob'); expect(bob.unsent.now().refused).toEqual([]); bob.box.dispose()
    // Put in again it is in the books once, and off the list.
    await two.unsent.mine(two.unsent.now().refused[0]!.key); await settle(two)
    expect(server.held.get('order/o1')).toMatchObject({ who: 'Lan', state: 'confirmed' }); expect(two.unsent.now().refused).toEqual([]); expect(store.rows).toEqual([])
  })
  it('is on the list too when the page that typed it is gone, and again when it is refused again', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true
    one.box.put('order', sale('o1')); await settle(one); const typed = store.rows[0]!.typed; one.box.dispose()
    server.away = false; server.rule = strict; const two = await visit(server, store); await settle(two)
    expect(two.unsent.now().refused).toMatchObject([{ typed }]); expect(store.rows).toHaveLength(1)
    await two.unsent.mine(two.unsent.now().refused[0]!.key); await settle(two)
    expect(two.unsent.now().refused).toMatchObject([{ typed, why: 'Every sale needs a phone number' }]); expect(store.rows).toHaveLength(1)
    await two.unsent.away(two.unsent.now().refused[0]!.key); await settle(two)
    expect(two.unsent.now().refused).toEqual([]); expect(store.rows).toEqual([])
  })
  it('holds up nothing that was typed after it', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true
    one.box.put('order', sale('o1')); price(one.box, 'r1', 130); await settle(one)
    server.rule = strict; server.away = false; one.box.retry(); await settle(one)
    expect(server.row('r1')!.values.price).toBe(130); expect(one.unsent.now().refused).toHaveLength(1); expect(store.rows).toHaveLength(1)
  })
  it('opens as a draft that is put right and confirmed again', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.away = true
    one.box.put('order', sale('o1')); await settle(one); server.rule = strict; server.away = false; one.box.retry(); await settle(one)
    const [no] = one.unsent.now().refused; expect(draftIn(one.box, no!)).toMatchObject([{ of: 'order', item: 'o1' }])
    await one.unsent.asDraft(no!.key); await settle(one)
    expect(server.held.get('order/o1')).toMatchObject({ who: 'Lan', state: 'draft', steps: [], lines: [{ words: 'Cup', count: 2 }] })
    expect(one.unsent.now().refused).toEqual([]); expect(store.rows).toEqual([])
  })
  it('asks about it before they sign out, and throws it away with the rest when they say so', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); Object.assign(one.box.source, { leave: async () => {} }); server.away = true
    one.box.put('order', sale('o1')); await settle(one); server.rule = strict; server.away = false; one.box.retry(); await settle(one)
    expect(await signOut(one.box)).toEqual({ many: 1, safe: true }); expect(store.rows).toHaveLength(1)
    expect(await signOut(one.box, 'drop')).toBeNull(); expect(store.rows).toEqual([])
  })
  it('is not for what is refused at once, or waits for a yes', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.rule = () => new Error('No')
    price(one.box, 'r1', 130); await settle(one)
    expect(one.box.saving).toMatchObject({ state: 'refused' }); expect(one.unsent.now().refused).toEqual([]); expect(store.rows).toEqual([])
    server.rule = undefined; server.away = true; one.box.put('order', sale('o2')); await settle(one)
    server.rule = () => new Asked('Waits for An', 'deed1'); server.away = false; one.box.retry(); await settle(one)
    expect(one.box.saving).toMatchObject({ state: 'refused', deed: 'deed1' }); expect(one.unsent.now().refused).toEqual([]); expect(store.rows).toEqual([])
  })
  it('has a new order that is refused at once too: its form is empty by then', async () => {
    const server = new Server(), store = disk(), one = await visit(server, store); server.rule = strict
    one.box.put('order', sale('o1')); await settle(one); expect(server.wrote).toEqual([]); one.box.dispose()
    const two = await visit(server, store); await settle(two); const [no] = two.unsent.now().refused
    expect(no).toMatchObject({ why: 'Every sale needs a phone number' })
    await two.unsent.asDraft(no!.key); await settle(two)
    expect(server.held.get('order/o1')).toMatchObject({ who: 'Lan', state: 'draft' }); expect(store.rows).toEqual([])
    // An order nobody has written in yet is nothing to keep.
    server.rule = () => new Error('No'); two.box.put('order', { ...sale('o2'), lines: [{ id: 'l', words: '', count: 1, price: 0, tax: '0' }] } as Order); await settle(two); expect(two.unsent.now().refused).toEqual([])
  })
  it('keeps two payments that look like ones already in, each on the list', async () => {
    const server = new Server(); server.held.set('order/o9', sale('o9')); const money = (id: string) => ({ id, dir: 'in', way: 'cash', for: 'rest', amount: 10, currency: 'GBP', order: 'o9', by: 'ann', at: 5 }) as unknown as Payment; server.held.set('payment/p0', money('p0'))
    const store = disk(), one = await visit(server, store); server.away = true
    const pay = (id: string) => one.box.put('payment', money(id))
    pay('p1'); price(one.box, 'r1', 130); pay('p2'); await settle(one)
    server.rule = (changes) => { const paid = changes.find((each) => each.of === 'payment'); return paid && !(paid.now as Payment).again ? new Twice('The same again?', { of: 'payment', id: 'p0' } as never) : undefined }
    server.away = false; one.box.retry(); await settle(one)
    expect(one.unsent.now().refused.map((each) => each.step[0]!.item)).toEqual(['p1', 'p2'])
    // Put in by hand, it is said to be another one: the same question does not come back.
    await one.unsent.mine(one.unsent.now().refused[0]!.key); await settle(one)
    expect(one.unsent.now().refused.map((each) => each.step[0]!.item)).toEqual(['p2']); expect([...server.held.keys()].filter((key) => key.startsWith('payment/'))).toEqual(['payment/p0', 'payment/p1'])
  })
})

describe('a computer that two people share', () => {
  const folders: string[] = [], opened: { close(): Promise<unknown> }[] = []
  afterEach(async () => { vi.unstubAllGlobals(); for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
  it('never writes down as Bob what Ann changed before he signed in', async () => {
    const data = mkdtempSync(join(tmpdir(), 'os-shared-')); folders.push(data); const held = bare({ name: 'Shop', lang: 'en' }, { id: 'ann', name: 'Ann' }), bob = { ...held.person![0]!, id: 'bob', name: 'Bob', email: 'bob@shop.test' }
    const os = await serve({ keep: sqliteKeep(data), first: () => ({ ...held, person: [...held.person!, bob], table: [table], row: [row('r1', { name: 'Cup', price: 100 })] }) }); opened.push(os)
    const at = 'http://shop.test', ask = (cookie: string, path: string, how: RequestInit = {}) => os.fetch(new Request(at + path, { ...how, headers: { ...(how.headers as Record<string, string>), ...(cookie ? { cookie } : {}), origin: at } }))
    const enter = async (who: string) => { const link = (await os.link(who)).split('/').at(-1); return (await ask('', '/api/door', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ link }) })).headers.get('set-cookie')!.split(';')[0]! }
    let cookie = await enter('ann'); vi.stubGlobal('location', { protocol: 'http:', hash: '#/home', origin: at, pathname: '/' }); vi.stubGlobal('fetch', (path: string, how?: RequestInit) => ask(cookie, path, how))
    const source = serverSource('/api', { ask: false, doors: true, who: 'ann' }), box = await Box.open(source, () => { throw new Error('the server has it already') }); expect(box.me).toBe('ann'); const ann = cookie; cookie = await enter('bob')
    const out = new Promise<string>((done) => { source.out!.hear(() => done('asked to come in again')) }); price(box, 'r1', 150); expect(await Promise.race([out, box.settled()])).toBe('asked to come in again'); expect(os.box.one('row', 'r1')!.values.price).toBe(100); expect(box.unsaved).toBe(1)
    // She comes back in, and it is hers.
    cookie = ann; source.out!.back('ann', true); expect(await box.settled()).toEqual({ state: 'saved' }); expect(os.box.one('row', 'r1')!.values.price).toBe(150); expect(os.box.changes.at(-1)!.by).toBe('ann')
  })
})
