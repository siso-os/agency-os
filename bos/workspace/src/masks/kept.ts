// origin: siso build. Whom this business knows, kept beside its records instead of read out of all of them before every answer. What counts as a name, a
// phone, a place or a number is said in `book.ts` and `accounts.ts` and nowhere else: here each record's share of it is counted in, and out again
// when the record changes. It is the book of the whole business, not of what somebody may see.
// It may hide too much and never too little. So it speaks only when it is certain to be complete (`certain`). Else it says nothing, and whoever
// asks reads everything the old way.
import type { Kind, Kinds, Row, Table } from '../base/model.ts'
import { bare, fieldsOf, frontsOf, longIn, saidIn, type Accounts } from './accounts.ts'
import { FROM, none, readAs, rowsOf, type Known, type Reads, type TablesRead } from './book.ts'
import { endsOf, Halves, marksOf, nameOf, placeOf, type Name, type Shelf, type Word } from './shelf.ts'
import { isEveryday } from './words.ts'

const BIG = ['row', 'order', 'bill'] as const
type Big = (typeof BIG)[number]
/** What the disk is asked. */
export interface Disk {
  /** The number of the last change on it. */
  last(): number
  /** Another one as soon as anybody else wrote in the file, or it was opened anew. */
  hand(): string
  /** What changed after `n`, oldest first. Nothing: too much. `of` is `erased` where somebody was taken out of all of it. */
  since(n: number, most: number): readonly { n: number; of: string; item: string }[] | undefined
  page(of: Big, after: string, many: number): Kinds[Big][]
  /** As it stands on the disk, past everything that is held at hand. */
  one(of: Big, id: string): Kinds[Big] | undefined
  rowsIn(table: string, most: number): string[] | undefined
  /** The world in memory and the disk say the same, and nothing waits to be written. */
  settled(): boolean
}

/** Counted by how many say it. At nothing it is gone. */
class Bit { n = 0; readonly on?: () => void; readonly off?: () => void; constructor(on?: () => void, off?: () => void) { this.on = on; this.off = off } }
class Counted extends Set<string> {
  private readonly bits = new Map<string, Bit>()
  private readonly turned: ((one: string) => void) | undefined
  constructor(turned?: (one: string) => void) { super(); this.turned = turned }
  bit(one: string): Bit {
    let bit = this.bits.get(one)
    if (!bit) this.bits.set(one, bit = new Bit(() => { this.add(one); this.turned?.(one) }, () => { this.delete(one); this.bits.delete(one); this.turned?.(one) }))
    return bit
  }
}
/** Where a name stands first, in the order in which everything is read: of which kind, the how manieth of it, which place in it. */
interface Place { kind: number; at: string | number; n: number }
const before = (a: Place, z: Place) => (a.kind - z.kind || (a.at === z.at ? a.n - z.n : a.at < z.at ? -1 : 1)) < 0
/** One way of writing a name. */
class Said extends Bit { readonly name: Called; readonly said: string; readonly person: boolean; readonly cell: boolean; /** Not known: it is looked for when it counts. */ first: Place | undefined; constructor(name: Called, said: string, person: boolean, cell: boolean) { super(); this.name = name; this.said = said; this.person = person; this.cell = cell } }
class Called { readonly key: string; readonly words: string[]; readonly ways = new Map<string, Said>(); /** As the shelf shows it. */ shown: Name | undefined; halves: string[] = []; constructor(key: string, words: string[]) { this.key = key; this.words = words } }

const wayOf = (person: boolean, cell: boolean, said: string) => `${person ? 1 : cell ? 2 : 0}${said}`
const MANY = 400, SOME = 5_000, BITE = 6
const pause = () => new Promise<void>((done) => { setImmediate(done) })
/** For a save to be through. Most are at once; after a few looks it sleeps in between, so waiting costs nothing. */
const rest = (looks: number) => (looks < 20 ? pause() : new Promise<void>((done) => { setTimeout(done, 10) }))

export class Book {
  readonly items = new Map<Kind, Map<string, readonly Bit[]>>()
  readonly known: Known[] = []
  private readonly by = new Map<Kind, Known & { phones: Counted; numbers: Counted; free: Counted; goods: Counted }>()
  private readonly order = new Map<Kind, number>()
  private readonly names = new Map<string, Called>()
  /** By the first word of it: how many words long, and how many such. */
  private readonly lengths = { name: new Map<string, Map<number, number>>(), place: new Map<string, Map<number, number>>() }
  private readonly half = new Halves<Called>()
  private readonly where = new Map<string, Bit>()
  private readonly moved = new Set<Called>()
  private readonly seqs = new Map<Kind, Map<string, number>>()
  private seq = 0
  // Account numbers: said to be one, or a long number a bank wrote that is none of our own papers.
  private readonly said = new Counted((one) => this.weigh(one))
  private readonly runs = new Counted((one) => this.weigh(one))
  private readonly ours = new Counted((one) => this.weigh(one))
  readonly numbers = new Set<string>()
  /** Long numbers that are let through because a paper of ours has the same. Whoever does not see all papers is not told them. */
  readonly spared = new Set<string>()
  version = 0
  constructor() {
    for (const [n, of] of (['row', ...Object.keys(FROM)] as Kind[]).entries()) {
      this.order.set(of, n)
      const one = { names: [], places: [], phones: new Counted(), numbers: new Counted(), free: new Counted(), goods: new Counted() }
      this.by.set(of, one); this.known.push(one)
    }
  }
  private weigh(one: string) {
    const run = this.runs.has(one), hides = this.said.has(one) || (run && !this.ours.has(one)), spares = run && !hides
    if (this.numbers.has(one) !== hides) { this.version += 1; if (hides) this.numbers.add(one); else this.numbers.delete(one) }
    if (this.spared.has(one) !== spares) { this.version += 1; if (spares) this.spared.add(one); else this.spared.delete(one) }
  }
  private long(which: 'name' | 'place', first: string, many: number, by: 1 | -1) {
    const all = this.lengths[which]; let had = all.get(first); if (!had) all.set(first, had = new Map())
    const n = (had.get(many) ?? 0) + by; if (n) had.set(many, n); else had.delete(many)
    if (!had.size) all.delete(first)
  }
  private bitsOf(of: Kind, id: string, known: Known, accounts: { said: string[]; runs: string[]; ours: string[] }): readonly Bit[] {
    const out: Bit[] = [], by = this.by.get(of)
    if (by) {
      const at = BIG.includes(of as Big) ? id : (this.seqs.get(of)!.get(id)!), kind = this.order.get(of)!
      for (const { name, person, cell = false } of known.names) {
        const one = nameOf(name); if (!one) continue
        let called = this.names.get(one.key); if (!called) this.names.set(one.key, called = new Called(one.key, one.words))
        const way = wayOf(person, cell, one.said); let said = called.ways.get(way); if (!said) called.ways.set(way, said = new Said(called, one.said, person, cell))
        const place: Place = { kind, at, n: out.length }
        if (!said.n || (said.first && before(place, said.first))) said.first = place
        out.push(said)
      }
      for (const each of known.places) {
        const words = placeOf(each); if (!words) continue
        const key = words.join(' '); let bit = this.where.get(key)
        if (!bit) this.where.set(key, bit = new Bit(() => { this.long('place', words[0]!, words.length, 1) }, () => { this.long('place', words[0]!, words.length, -1); this.where.delete(key) }))
        out.push(bit)
      }
      for (const set of ['phones', 'numbers', 'free', 'goods'] as const) for (const each of known[set]) out.push(by[set].bit(each))
    }
    for (const each of accounts.said) out.push(this.said.bit(each))
    for (const each of accounts.runs) out.push(this.runs.bit(each))
    for (const each of accounts.ours) out.push(this.ours.bit(each))
    return out
  }
  /** The same for what is known of somebody without a record that says it now. */
  lay(of: Kind, id: string, said: Known | undefined) {
    this.turn(of, id, this.placeIn(of, id, !!said), said ? this.bitsOf(of, id, said, { said: [], runs: [], ours: [] }) : [])
  }
  /** What this record says from now on, instead of what it said. */
  put(of: Kind, id: string, one: Kinds[Kind] | undefined, box: Reads, tables: TablesRead) {
    this.turn(of, id, this.placeIn(of, id, !!one), one ? this.bitsOf(of, id, of === 'row' ? rowsOf([one as Row], box, tables) : sharedBy(of, one), accountsOf(of, one, tables)) : [])
  }
  private placeIn(of: Kind, id: string, there: boolean): string | number | undefined {
    if (BIG.includes(of as Big)) return id
    let seqs = this.seqs.get(of); if (!seqs) this.seqs.set(of, seqs = new Map())
    let at = seqs.get(id); if (!there) seqs.delete(id); else if (at === undefined) seqs.set(id, at = ++this.seq)
    return at
  }
  private turn(of: Kind, id: string, at: string | number | undefined, next: readonly Bit[]) {
    let mine = this.items.get(of); if (!mine) this.items.set(of, mine = new Map())
    const had = mine.get(id)
    // The new first and the old after it: what stands in both never goes to nothing in between.
    for (const bit of next) { if (!bit.n++) this.came(bit); if (bit instanceof Said) this.moved.add(bit.name) }
    for (const bit of had ?? []) {
      if (bit instanceof Said) { this.moved.add(bit.name); if (bit.first && bit.first.kind === this.order.get(of) && bit.first.at === at) { const n = next.indexOf(bit); bit.first = n < 0 ? undefined : { ...bit.first, n } } }
      if (!--bit.n) this.went(bit)
    }
    if (next.length) mine.set(id, next); else mine.delete(id)
  }
  private came(bit: Bit) { bit.on?.() }
  private went(bit: Bit) {
    bit.off?.()
    if (bit instanceof Said) { bit.first = undefined; bit.name.ways.delete(wayOf(bit.person, bit.cell, bit.said)) }
  }
  /** Names that were touched stand on the shelf as they are now. */
  settle() {
    const lost = new Set<Said>()
    for (const one of this.moved) if (one.ways.size > 1) for (const way of one.ways.values()) if (!way.first) lost.add(way)
    // Rare: somebody is written in two ways, and the one who was first was changed.
    if (lost.size) for (const [of, all] of this.items) {
      const kind = this.order.get(of); if (kind === undefined) continue
      for (const [id, bits] of all) for (const [n, bit] of bits.entries()) if (bit instanceof Said && lost.has(bit)) { const place: Place = { kind, at: BIG.includes(of as Big) ? id : this.seqs.get(of)!.get(id)!, n }; if (!bit.first || before(place, bit.first)) bit.first = place }
    }
    for (const one of this.moved) {
      for (const word of one.halves) this.half.drop(one, word)
      one.halves = []
      const was = one.shown
      if (!one.ways.size) { if (was) this.long('name', one.words[0]!, one.words.length, -1); one.shown = undefined; if (this.names.get(one.key) === one) this.names.delete(one.key); continue }
      let first: Said | undefined, person = false
      for (const way of one.ways.values()) { person ||= way.person; if (!first || (way.first && first.first && before(way.first, first.first))) first = way }
      one.shown = { key: one.key, said: first!.said, words: one.words, person, ways: new Set(one.words.length === 1 ? [...one.ways.values()].map((way) => marksOf(way.said)) : []), rare: one.words.length === 1 && [...one.ways.values()].some((way) => !isEveryday(way.said)), cell: [...one.ways.values()].every((way) => way.cell) }
      if (!was) this.long('name', one.words[0]!, one.words.length, 1)
      // Of every way it is written, and not only of the one that was first.
      if (person) for (const way of one.ways.values()) for (const [part, word] of endsOf(way.said)) { this.half.put(one, part, word); one.halves.push(word) }
    }
    this.moved.clear()
  }
  readonly shelf: Shelf = {
    named: (words, n, near) => {
      const lengths = this.lengths.name.get(words[n]!.key); if (!lengths) return undefined
      for (const many of [...lengths.keys()].sort((a, z) => z - a)) { const one = n + many <= words.length ? this.names.get(run(words, n, many))?.shown : undefined; if (one && near(many)) return one }
      return undefined
    },
    half: (word) => { const had = this.half.find(word); return had && { of: had.of.shown!, part: had.part } },
    placed: (words, n) => { const lengths = this.lengths.place.get(words[n]!.key); if (lengths) for (const many of [...lengths.keys()].sort((a, z) => z - a)) if (n + many <= words.length && this.where.has(run(words, n, many))) return many; return 0 },
    places: () => this.where.size > 0,
  }
}
const run = (words: readonly Word[], n: number, many: number) => { let out = words[n]!.key; for (let m = 1; m < many; m += 1) out += ` ${words[n + m]!.key}`; return out }
export const sharedBy = (of: Kind, one: Kinds[Kind]): Known => { const out = none(); FROM[of]?.(one as never, out); return out }
/** One from the history holds only what was changed, so nothing of it is certain to be there: not even the number of an order. */
export const accountsOf = (of: Kind, one: Kinds[Kind], tables: TablesRead) => {
  const out = { said: saidIn(of, one), runs: longIn(of, one), ours: [] as string[] }
  if (of === 'order' || of === 'bill') { const number = bare((one as Partial<Kinds['order']>).number ?? ''); if (/^\d+$/.test(number)) out.ours.push(number) }
  if (of === 'row') for (const field of tables.accounts?.get((one as Row).table) ?? []) { const said = (one as Row).values[field]; if (typeof said === 'string') { const number = bare(said); if (number.replace(/\D/g, '').length >= 5) out.said.push(number) } }
  return out
}

/** What of a table says how its rows are read. */
const looks = (table: Table) => JSON.stringify([!!table.sell, table.fields.map(({ id, type, name }) => [id, type, name])])
const SMALL = ['person', 'thread', 'visit', 'claim', 'errand', 'buyer', 'account', 'entry', 'payee', 'house', 'buy', 'statement'] as const

export interface KeptBook {
  /** Reads what is missing, a few milliseconds at a time, and comes back when the book is complete or it took too long. */
  ready(): Promise<void>
  /** Nothing: it is not certain to be complete. */
  known(): Known[] | undefined
  accounts(theirs?: Reads): Accounts | undefined
  /** How often it could speak, had to be made, and had to say nothing. No word of what is in it. */
  readonly count: { spoke: number; made: number; silent: number; failed: number }
}
export function keepBook({ box, disk, wait = 30_000, now = () => performance.now() }: { box: Reads; disk: Disk; wait?: number; now?: () => number }): KeptBook {
  let book: Book | undefined, pos = -1, hand = '', tables: TablesRead = new Map(), tableList: readonly Table[] | undefined, shapes = new Map<string, string>(), making: Promise<void> | undefined
  const lists = new Map<Kind, readonly { id: string }[]>(), count = { spoke: 0, made: 0, silent: 0, failed: 0 }
  let told: { version: number; sites: readonly unknown[]; accounts: Accounts } | undefined, theirs = new WeakMap<object, { version: number; accounts: Accounts }>()
  const drop = () => { book = undefined; tableList = undefined; lists.clear(); told = undefined; theirs = new WeakMap() }
  const readTables = () => { tableList = box.all('table'); shapes = new Map(tableList.map((one) => [one.id, looks(one)])); /* All of them now: one that is changed and changed back while rows are read is never seen as it was in between. */ tables = Object.assign(new Map(tableList.map((one) => [one.id, readAs(one)])), { accounts: fieldsOf(tableList) }) as TablesRead }
  /** Which rows are read in another way now. Nothing: too many, so all of it is made anew. */
  function tablesNow(): string[] | undefined {
    const all = box.all('table'); if (all === tableList) return []
    const next = new Map(all.map((one) => [one.id, looks(one)])), out: string[] = []
    for (const id of new Set([...next.keys(), ...shapes.keys()])) if (next.get(id) !== shapes.get(id)) { const rows = disk.rowsIn(id, SOME); if (!rows || out.length + rows.length > SOME) return undefined; for (const row of rows) out.push(row) }
    readTables(); return out
  }
  /** The kinds that lie in memory: a list is another one as soon as anything in it changed. */
  function* smallNow(on: Book) {
    for (const of of SMALL) {
      const list = box.all(of) as readonly Kinds[Kind][], had = lists.get(of); if (had === list) continue
      const was = new Map((had ?? []).map((one) => [one.id, one])), is = new Set<string>()
      for (const one of list) { is.add(one.id); if (was.get(one.id) !== one) { on.put(of, one.id, one, box, tables); yield } }
      for (const id of was.keys()) if (!is.has(id)) on.put(of, id, undefined, box, tables)
      lists.set(of, list)
    }
  }
  /** A disk that cannot be asked is not settled. */
  const still = () => { try { return disk.settled() } catch { return false } }
  /** Brings the book to where the disk and the memory are now. False: it cannot be, and it is let go. */
  function certain(most = SOME): Book | undefined {
    if (!book) return undefined
    // Somebody writes just now: the book may be good, and it is not known whether it is.
    if (!still()) return undefined
    try {
      const last = disk.last()
      if (disk.hand() !== hand || last < pos) { drop(); return undefined }
      const since = last === pos ? [] : disk.since(pos, most)
      if (!since) return undefined
      const again = new Map<string, readonly [Big, string]>()
      for (const [n, one] of since.entries()) {
        if (one.n !== pos + 1 + n || one.of === 'erased') { drop(); return undefined }
        if ((BIG as readonly string[]).includes(one.of)) again.set(`${one.of}/${one.item}`, [one.of as Big, one.item])
      }
      if (since.length !== last - pos) { drop(); return undefined }
      const rows = tablesNow()
      if (!rows) { drop(); return undefined }
      for (const id of rows) again.set(`row/${id}`, ['row', id])
      for (const [of, id] of again.values()) book.put(of, id, disk.one(of, id), box, tables)
      for (const _ of smallNow(book)) { /* Few: at once. */ }
      book.settle()
      pos = last
      return book
    } catch { count.failed += 1; drop(); return undefined }
  }
  async function make(until: number) {
    for (;;) {
      for (let looks = 0; !still(); looks += 1) { if (now() > until) return; await rest(looks) }
      const next = new Book(), from = disk.last(), by = disk.hand()
      drop(); readTables()
      const list = tableList
      let bite = now() + BITE
      for (const of of BIG) for (let after = ''; ;) {
        const some = disk.page(of, after, MANY)
        for (const [n, one] of some.entries()) { next.put(of, one.id, one, box, tables); if (n % 50 === 49) { next.settle(); if (now() > bite) { await pause(); bite = now() + BITE } } }
        next.settle()
        if (some.length < MANY) break
        after = some.at(-1)!.id
        if (now() > bite) { await pause(); bite = now() + BITE }
      }
      for (const _ of smallNow(next)) if (now() > bite) { next.settle(); await pause(); bite = now() + BITE }
      next.settle()
      // A table that was changed meanwhile: some rows were read in the old way and some in the new.
      if (box.all('table') !== list) { const is = new Map(box.all('table').map((one) => [one.id, looks(one)])); if (is.size !== shapes.size || [...is].some(([id, said]) => shapes.get(id) !== said)) { if (now() > until) return; continue } }
      book = next; pos = from; hand = by; count.made += 1
      return
    }
  }
  return {
    count,
    async ready() {
      const until = now() + wait
      for (let tries = 0; tries < 200 && now() < until; tries += 1) {
        for (let looks = 0; !still(); looks += 1) { if (now() > until) return; await rest(looks) }
        if (certain()) return
        if (book && !still()) continue
        // Far behind: made anew. One makes it for all who wait.
        try { making ??= make(until).finally(() => { making = undefined }); await making } catch { count.failed += 1; drop(); return }
      }
    },
    known() { const on = certain(); if (on) count.spoke += 1; else count.silent += 1; return on?.known && Object.assign(on.known, { shelf: on.shelf }) },
    accounts(whose) {
      const on = certain(); if (!on) { count.silent += 1; return undefined }
      count.spoke += 1
      const sites = box.all('site')
      if (!told || told.version !== on.version || told.sites !== sites) told = { version: on.version, sites, accounts: { numbers: new Set(on.numbers), fronts: frontsOf(sites) } }
      if (!whose) return told.accounts
      // Somebody who does not see every paper: a number is not spared for one they do not know, and only pages they see are open to all.
      const had = theirs.get(whose), open = whose.all('site')
      if (had?.version === on.version && fronts.get(had.accounts) === open) return had.accounts
      const accounts: Accounts = { numbers: new Set([...on.numbers, ...on.spared]), fronts: frontsOf(open) }
      fronts.set(accounts, open); theirs.set(whose, { version: on.version, accounts }); return accounts
    },
  }
}
const fronts = new WeakMap<Accounts, readonly unknown[]>()

/** Which box has one. A box of somebody's own is told whose business it is of. */
const books = new WeakMap<object, { book: KeptBook; theirs: boolean }>()
export const lend = (box: object, book: KeptBook, theirs = false) => { books.set(box, { book, theirs }) }
export const lentTo = (box: object) => books.get(box)
