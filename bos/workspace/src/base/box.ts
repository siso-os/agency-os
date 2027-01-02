// origin: siso build. The workspace as every page sees it: read a kind, change an item, undo it. An edit shows at once, is sent to
// the source behind it, and comes back out if the source refuses.
import { createContext, use, useMemo, useState, useSyncExternalStore } from 'react'
import type { PackSummary } from './country-pack.ts'
import { packSummary } from './pack-summary.ts'
import { markSearchDirty } from './alike.ts'
import { holdLeave } from './hold.ts'
import { insist, onto, stands } from './merge.ts'
import type { Sieve } from './bites.ts'
import { PRIVATE, seenBy } from './seen.ts'
import { pause } from './pause.ts'
import { anyFar, brought, kept, TEXTS, told } from './far.ts'
import { Asked, Away, Taken, Twice, type Alike, KINDS, PAGED, newId, type Bill, type Change, type Held, type Kind, type Kinds, type Order, type Payment, type Row, type Source, type Start, type TakenNumber } from './model.ts'
import { dressed, hearTried, triedOn } from './trying.ts'
import { settle } from '../stock/stock.ts'
import { isDone } from '../fields/values.ts'
import type { App } from '../apps/names.ts'

/** `waiting`: there is no connection. The edits stand on the page and are sent, in order, as soon as there is one. */
export type Saving = { state: 'saved' } | { state: 'saving' } | { state: 'waiting'; many: number } | { state: 'refused'; why: string; /** It waits for a yes instead: this deed. */ deed?: string; /** The same money was written down a moment ago: that one, and the step that was asked for, to send again when it is one more. */ again?: { first: Alike; step: Change[] } }
/** Optional disk backing for large kinds: single-item lookups stay O(1) and full lists load lazily. */
export interface BoxBacking {
  /** It shows what the person of this box may see and nothing else, as it stands now, so nothing of it is kept here. Without this it is the whole. */
  readonly mine?: true
  /** Nothing done in this box ever reaches it (a trial), so what was changed here goes on standing over it. */
  readonly apart?: true
  has(kind: Kind): boolean
  one<K extends Kind>(kind: K, id: string): Kinds[K] | undefined
  all<K extends Kind>(kind: K): Kinds[K][]
  count(kind: Kind): number
  /** Who has a number, and the highest that begins like this, without reading all of them. */
  numbers?(kind: Kind): Numbers | undefined
  /** Those that name this one in this field, in the order `all` has them. */
  linked?<K extends Kind>(kind: K, field: string, value: string): Kinds[K][] | undefined
  /** All that stands in this field, each once, as it was written. */
  values?(kind: Kind, field: string): string[] | undefined
  /** Those of this stretch of time, both ends in it, in no order that counts. */
  between?<K extends Kind>(kind: K, from: number, until: number): Kinds[K][] | undefined
  /** The few of which a new one takes its number, its tax and its currency: from them it gets what it would from all. */
  begins?<K extends 'order' | 'bill'>(kind: K): Kinds[K][] | undefined
  /** All of them, some at a time. */
  pages?<K extends Kind>(kind: K, sieve: Sieve): Iterable<readonly Kinds[K][]>
  /** What is still open among the papers (`openPapers` in bites.ts). */
  stillOpen?(): StillOpen | undefined
}
export interface StillOpen { order: Order[]; bill: Bill[]; payment: Payment[] }
export interface Numbers { has(number: string): readonly string[]; highest(head: string): number | undefined }
type Step = Change[]
/** Where a step is kept on this device until the source has it, or refused it (`sync/kept.ts`). */
export interface Outbox { /** `told`: whether it is written down may be another now. `typed`: when it was made, for one from a page that is gone. */ hold(step: Change[], told: () => void, typed?: number): void; free(step: Change[]): void; /** The source said no. True: its form is gone, so it stays on this device until whoever typed it says what becomes of it. */ refuse(step: Change[], why: string, first?: Alike): boolean; /** It is written down. */ kept(step: Change[]): boolean }
const KEPT = 400, AGAIN = 4000, BACKED_LIST_TTL = 250

/** The same step with the numbers that are `free`, everywhere it says the old ones. What was handed in stays as it is. */
export async function renumbered(step: readonly Change[], free: readonly TakenNumber[]): Promise<Change[]> {
  const { renumber } = await import('./renumber.ts'), next = structuredClone([...step])
  renumber(free, next, next, () => undefined)
  return next
}
export class Box {
  private held = Object.fromEntries(KINDS.map((kind) => [kind, new Map()])) as { [K in Kind]: Map<string, Kinds[K]> }
  private staged = Object.fromEntries(KINDS.map((kind) => [kind, new Map()])) as { [K in Kind]: Map<string, Kinds[K] | null> }
  private backing?: BoxBacking
  private listEvict?: ReturnType<typeof setTimeout>
  private lists = new Map<Kind, unknown[]>()
  private hears = new Set<() => void>()
  private overs = new Set<(step: Step) => void>()
  private heeds = new Map<(step: Step) => void, boolean>()
  private leaves = new Set<(of: Kind, was: Kinds[Kind] | undefined, now: Kinds[Kind] | null) => void>()
  /** A toast follows the write it describes, even when another one has queued up behind it. */
  private failures = new WeakMap<Change, () => void>()
  onRefusal(change: Change, run: () => void) { this.failures.set(change, run) }
  private done: Step[] = []
  private undone: Step[] = []
  private open: Step | null = null
  private separate = new WeakSet<Step>()
  private aside = false
  /** What has not reached the source yet, oldest first. One at a time, so an edit never overtakes the one it was made on. */
  private queue: Step[] = []
  private envelopes = new WeakMap<Step, () => Promise<void>>()
  /** Publish a durably staged step in FIFO order. Replay still needs a receipt
   * even when the server snapshot already contains all its changes. */
  publish(step: Step, deliver: () => Promise<void>) {
    // Other edits may have arrived while IndexedDB was committing. Lay the
    // draft over them without altering the frozen payload sent to the server.
    for (const change of step) this.need(change.of)
    const applied = step.map(change => {
      const was = this.raw(change.of, change.item) ?? null
      const edit = { ...change, was, now: onto(change.was, change.now, was) }
      this.hold([edit], true)
      return edit
    })
    this.envelopes.set(applied, deliver)
    this.commit(applied, false)
  }
  /** The same change objects as the FIFO, in insertion order (including in-place renumbering). */
  private pending = new Map<string, Set<Change>>()
  // A connector can confirm a document over the live stream before its HTTP reply.
  // Its server-side postings then replace the optimistic movements, including on subsequent snapshots.
  private posted = new WeakSet<Step>()
  private *queuedEdits() { for (const step of this.queue) if (!this.posted.has(step)) yield* step }
  private keeps?: Outbox
  /** Not for a step with a delivery of its own: the till keeps those. It comes a moment after the page does (`os.tsx`), so what was changed until then is handed to it as well. */
  get outbox() { return this.keeps }
  set outbox(one: Outbox | undefined) { this.keeps = one; for (const step of this.queue) this.keep(step) }
  private typed = new WeakMap<Step, number>()
  private keep(step: Step) { if (!this.envelopes.has(step)) this.keeps?.hold(step, () => this.tell(), this.typed.get(step)) }
  /** Is all that waits here written down on this device? Only then may a page say that it is kept. */
  get kept() { return this.queue.every((step) => this.envelopes.has(step) || !!this.keeps?.kept(step)) }
  /** A step from before the page went away, laid over things as they stand now. `in`: it had reached the source after all. `moved`: somebody has changed the
   *  same part since, so nothing of it is laid, unless `mine` says that this one counts. It goes under the ids it was made with, so a source that has it already does
   *  not take it twice. What counts by their word is another change than the one that was made: that one may be in already, so it has an id of its own. */
  async comeBack(step: Change[], mine = false, typed?: number): Promise<'sent' | 'in' | 'moved'> {
    // A list that is not here yet is waited for: laid over nothing, an edit would look like something new.
    for (const kind of new Set(step.map((one) => one.of))) for (;;) try { this.need(kind); break } catch (wait) { if (typeof (wait as Promise<void> | undefined)?.then !== 'function') throw wait; await wait }
    const over = new Map<string, Kinds[Kind] | null>(), left: Change[] = []
    for (const one of step) {
      const key = `${one.of}/${one.item}`, here = over.has(key) ? over.get(key)! : (this.raw(one.of, one.item) ?? null)
      if (stands(one.was, one.now, here)) continue
      const free = stands(one.now, one.was, here)
      if (!free && !mine) return 'moved'
      // Thrown away since: there is nothing left to lay it over, and it does not come back by this.
      if (!free && !here && one.was) continue
      const next = free ? one : { ...one, id: newId(), was: here, now: insist(one.was, one.now, here) }
      over.set(key, onto(next.was, next.now, here) as Kinds[Kind] | null); left.push(next)
    }
    if (!left.length) return 'in'
    const laid = left.map((one) => this.lay(one, true, one.id)).filter((one) => !!one)
    if (typed !== undefined) this.typed.set(laid, typed)
    this.commit(laid, false)
    return 'sent'
  }
  private releaseLeave: (() => void) | null = null
  private cancelLater: (() => void) | null = null
  private syncLeave() {
    if (this.queue.length > 0 && !this.releaseLeave) this.releaseLeave = holdLeave()
    else if (this.queue.length === 0 && this.releaseLeave) { this.releaseLeave(); this.releaseLeave = null }
  }
  /** Has something of this one not reached the source yet? */
  waitsWith(of: Kind, item: string) { return this.pending.has(`${of}/${item}`) }
  /** How many steps are still queued or waiting to reach the source. */
  get unsaved() { return this.queue.length }
  /** Whether something of this one is still here and has not reached the source. */
  isWaiting(of: Kind, id: string) { return this.pending.has(`${of}/${id}`) }
  /** Optional authority check run right before each queued step goes out; return a plain reason to refuse. */
  maySave?: (step: Change[]) => string | null
  private retire(step: Step) {
    this.queue.shift()
    this.outbox?.free(step)
    this.edits += 1
    for (const change of step) {
      const key = `${change.of}/${change.item}`, edits = this.pending.get(key)!
      edits.delete(change)
      if (!edits.size) {
        this.pending.delete(key)
        if (this.backing?.has(change.of) && !this.backing.apart) { this.staged[change.of].delete(change.item); this.lists.delete(change.of) }
      }
    }
    this.tries = 0
    this.syncLeave()
  }
  private going = false
  private ends: (() => void)[] = []
  saving: Saving = { state: 'saved' }
  /** Every edit since the page opened, newest last. */
  changes: Change[] = []
  /** Another one after every edit, whoever made it, and when one reached the disk. */
  edits = 0
  // A projection has a lifetime distinct from the Box that holds it.
  private visibility = {}
  get projection() { return this.visibility }
  private who = ''
  get me() { return this.who }
  /** Set where the past is shown: nothing is written in it, and it says when somebody tried to. */
  still: (() => void) | null = null
  /** A demo workspace: background jobs and timers do not write behind the person's back on open. */
  demo = false
  /** Somebody's own app works here, as them. Whatever is done in it is held to what the app may, whoever hands the box on. */
  app?: App
  /** A server keeps everything, and asks who may see a thing before it sends it. */
  whole = false
  /** Another person sees other things. */
  set me(who: string) { this.visibility = {}; this.who = who; for (const kind of PRIVATE) this.lists.delete(kind) }
  /** Server-rendered pages use the live mount. A browser may still hold a previous currency's hello. */
  regional?: () => PackSummary | undefined
  get localPack() {
    const pack = this.source.countryPack
    return !this.regional && !this.source.pack && pack?.currency === this.one('house', 'house')?.currency ? pack : undefined
  }
  get pack() {
    const summary = this.regional ? this.regional() : this.source.pack?.summary ?? packSummary(this.localPack)
    return summary && summary.currency === this.one('house', 'house')?.currency ? summary : undefined
  }
  readonly source: Source
  constructor(source: Source, held: Held) {
    this.source = source
    for (const kind of KINDS) for (const item of held[kind] ?? []) (this.held[kind] as Map<string, unknown>).set(item.id, item)
    this.me = this.one('house', 'house')?.me ?? ''
  }
  static async open(source: Source, first: () => Start | Promise<Start>): Promise<Box> {
    const held = await source.read()
    if (held.house?.length) {
      const box = new Box(source, held)
      const later = source.deferred
      if (later) for (const kind of PAGED) {
        const count = later.counts[kind] ?? 0
        if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid collection size')
        if (count) box.missing.set(kind, { later, count, edits: [] })
      }
      return box
    }
    const start = await first(), box = new Box(source, start)
    const all = KINDS.flatMap((of) => (start[of] ?? []).map((now) => ({ id: newId(), of, item: now.id, now, was: null, by: box.me, at: Date.now() })))
    if (source.begin) { await source.begin(all, start.steps ?? []); return box }
    await source.write(all)
    if (start.steps?.length) await source.keepSteps?.(start.steps)
    return box
  }
  /** The edits made here, once they stand: not somebody else's, and not one that undo took back. `rules/` listens to it.
   *  With `all` those too, for whoever writes down how a thing stood (docs/past.ts). */
  heed = (hear: (step: Step) => void, all = false) => { this.heeds.set(hear, all); return () => { this.heeds.delete(hear) } }
  /** Whatever a record said before it is changed or gone, however that comes about. `was` is missing where that cannot be said: all of it was laid down anew, or
   *  somebody was erased. */
  leaving = (tell: (of: Kind, was: Kinds[Kind] | undefined, now: Kinds[Kind] | null) => void) => { this.leaves.add(tell); return () => { this.leaves.delete(tell) } }
  /** What others did, as it comes in. */
  overhear = (hear: (step: Step) => void) => { this.overs.add(hear); return () => { this.overs.delete(hear) } }
  subscribe = (hear: () => void) => { this.hears.add(hear); return () => { this.hears.delete(hear) } }
  /** Goes up with everything that is told: whoever works something out from all of this keeps it until then. */
  beat = 0
  private tell() { this.beat++; for (const hear of this.hears) hear() }

  // A page never sees a partial list. A single promise per kind lets React retry the
  // render once all its pages and subsequent stream edits are installed together.
  private missing = new Map<Kind, { later: NonNullable<Source['deferred']>; count: number; edits: Step; ready?: Promise<void>; resume?: () => void }>()
  /** Waits for these. They are asked for side by side: one after the other, the last one waited for all the others. */
  require(kinds: readonly Kind[] = PAGED) {
    const coming = this.ahead(kinds)
    if (coming.length) throw Promise.all(coming)
  }
  /** One of these is not here yet. */
  away(kinds: readonly Kind[] = PAGED): boolean { return kinds.some((kind) => this.missing.has(kind)) }
  /** Asks for these and waits for none of them. Gives those that are still on their way. */
  ahead(kinds: readonly Kind[] = PAGED): Promise<void>[] { return kinds.flatMap((kind) => this.start(kind) ?? []) }
  /** Attach a disk backing for large kinds and drop any in-memory copies of those kinds. */
  attachBacking(backing: BoxBacking) {
    this.backing = backing
    for (const kind of KINDS) if (backing.has(kind)) { this.held[kind].clear(); this.staged[kind].clear(); this.lists.delete(kind) }
  }
  /** Whether a backed kind has any uncommitted local edits in flight. */
  hasStaged(kind: Kind): boolean { return this.staged[kind].size > 0 }
  /** Is this kind looked up for the person of this box, and not held in it? Whoever makes a copy of the box looks it up through this one then. */
  looksUp(kind: Kind): boolean { return !!this.backing?.mine && this.backing.has(kind) }
  private scheduleBackedEvict() {
    if (this.listEvict) clearTimeout(this.listEvict)
    this.listEvict = setTimeout(() => {
      this.listEvict = undefined
      if (!this.backing) return
      for (const kind of KINDS) if (this.backing.has(kind)) this.lists.delete(kind)
    }, BACKED_LIST_TTL)
    ;(this.listEvict as { unref?: () => void }).unref?.()
  }
  hasAny(kind: Kind) {
    const pending = this.missing.get(kind)
    if (pending && !pending.edits.length) return pending.count > 0
    if (this.backing?.has(kind)) {
      for (const one of this.staged[kind].values()) if (one) return true
      if (!this.staged[kind].size) return this.backing.count(kind) > 0
    }
    return this.all(kind).length > 0
  }
  private need(kind: Kind) { const coming = this.start(kind); if (coming) throw coming }
  private start(kind: Kind): Promise<void> | undefined {
    const pending = this.missing.get(kind)
    if (!pending) return undefined
    return pending.ready ??= pending.later.load(kind).then(held => {
      if (this.missing.get(kind) !== pending) return
      const items = new Map<string, Change['now']>()
      for (const item of held[kind] ?? []) items.set(item.id, item)
      if (items.size !== pending.count) throw new Error('Incomplete workspace collection')
      for (const { item, was, now } of pending.edits) {
        const next = told({ of: kind, was, now }, onto(was, now, items.get(item) ?? null))
        if (next) items.set(item, next)
        else items.delete(item)
      }
      // What is not sent yet was made before these came, and stands on them.
      for (const { of, item, was, now } of this.queuedEdits()) if (of === kind) { const next = onto(was, now, items.get(item) ?? null); if (next) items.set(item, next); else items.delete(item) }
      const target = this.held[kind] as Map<string, unknown>
      for (const [id, item] of items) target.set(id, item)
      this.missing.delete(kind)
      this.lists.delete(kind)
      this.tell()
    }).catch(() => {
      if (this.missing.get(kind) !== pending) return
      // Expired or revoked cursor. Rejoin with a fresh, authorised stream snapshot.
      return new Promise<void>(resume => { pending.resume = resume; pending.later.refresh() })
    })
  }

  // The long texts that were left out of the products (`far.ts`), by the product they are on their way for.
  private coming = new Map<string, Promise<void>>()
  private unread = new Set<string>()
  private bring(ids: readonly string[]): Promise<void> {
    const some = ids.slice(0, TEXTS), go = this.source.texts!(some).then((texts) => {
      // The search keeps what it read of a product: it reads it again.
      this.edits += 1; markSearchDirty(this.visibility)
      for (const id of some) {
        this.unread.delete(id)
        const row = this.held.row.get(id); if (row?.far) this.held.row.set(id, brought(row, texts[id]))
      }
    }, () => { for (const id of some) this.unread.add(id) }).then(() => { for (const id of some) this.coming.delete(id); this.lists.delete('row'); this.tell() })
    for (const id of some) this.coming.set(id, go)
    return go
  }
  /** Waits for the long texts of one product. False: they could not be read, and the page says so. */
  text(id: string): boolean {
    const row = this.source.texts && !this.backing?.has('row') ? this.held.row.get(id) : undefined
    if (!row || !anyFar(row)) return true
    const coming = this.coming.get(id)
    if (!coming && this.unread.has(id)) return false
    throw coming ?? this.bring([id])
  }
  /** Once more, after that. */
  textAgain(id: string) { if (!this.coming.has(id)) void this.bring([id]) }
  private reading: Promise<void> | undefined
  /** Starts reading the long texts of everything, for a page or a search that looks through them. Nothing: they are all here. */
  bringTexts(): Promise<void> | undefined {
    if (this.reading || !this.source.texts || this.backing?.has('row')) return this.reading
    const left = () => [...this.held.row.values()].flatMap((one) => (anyFar(one) && !this.coming.has(one.id) ? [one.id] : []))
    if (!this.held.row.size || !(left().length || [...this.coming.keys()].length)) return undefined
    const run = async () => {
      for (let tries = 0; ; tries++) {
        const ids = left(), parts = Array.from({ length: Math.ceil(ids.length / TEXTS) }, (_, n) => ids.slice(n * TEXTS, (n + 1) * TEXTS))
        const line = async () => { for (let part; (part = parts.shift());) await this.bring(part) }
        await Promise.all([...this.coming.values(), line(), line(), line(), line()])
        if (!left().length) return
        await new Promise((done) => setTimeout(done, pause(AGAIN, tries, undefined)))
      }
    }
    return this.reading = run().finally(() => { this.reading = undefined; this.tell() })
  }
  /** Waits until all of them are here. */
  texts() { const ready = this.bringTexts(); if (ready) throw ready }

  /** A kind that stays on the disk, seen whole or as its person sees it, with nothing waiting to be written: then the disk says what a look at all of them would. */
  private asKept(of: Kind) { return this.backing?.has(of) && (this.whole || this.backing.mine) && !this.staged[of].size ? this.backing : undefined }
  /** Each of these is nothing when it cannot be said without reading all of them: whoever asks does that then. */
  numbers(of: Kind): Numbers | undefined { return this.asKept(of)?.numbers?.(of) }
  /** Where the long lists are looked up: what is changed here and not handed on yet lies over them. */
  private under(of: Kind) { return this.backing?.has(of) && (this.whole || this.backing.mine) ? this.backing : undefined }
  linked<K extends Kind>(of: K, field: string, value: string): Kinds[K][] | undefined {
    const some = this.under(of)?.linked?.(of, field, value), over = this.staged[of] as Map<string, Kinds[K] | null>
    if (!some || !over.size) return some
    const says = (one: Kinds[K]) => field.split('.').reduce<unknown>((at, name) => (at as Record<string, unknown> | undefined)?.[name], one) === value, fresh: Kinds[K][] = [], held = some.filter((one) => !over.has(one.id))
    for (const [id, one] of over) if (one && says(one)) (this.backing!.one(of, id) ? held : fresh).push(one)
    return [...held.sort((a, z) => (a.id < z.id ? -1 : 1)), ...fresh]
  }
  begins<K extends 'order' | 'bill'>(of: K): Kinds[K][] | undefined {
    const some = this.under(of)?.begins?.(of), over = this.staged[of] as Map<string, Kinds[K] | null>
    if (!some || !over.size) return some
    const old = new Set(some.map((one) => one.id))
    return [...some.flatMap((one) => (over.has(one.id) ? over.get(one.id) ?? [] : one)), ...[...over.values()].flatMap((one) => (one && !old.has(one.id) ? one : []))]
  }
  /** What is changed here of a list that is looked up. */
  changed<K extends Kind>(of: K): ReadonlyMap<string, Kinds[K] | null> { return this.under(of) ? this.staged[of] as Map<string, Kinds[K] | null> : new Map() }
  values(of: Kind, field: string): string[] | undefined { return this.asKept(of)?.values?.(of, field) }
  between<K extends Kind>(of: K, from: number, until: number): Kinds[K][] | undefined { return this.asKept(of)?.between?.(of, from, until) }
  /** `kept`: as they are kept, without what is `changed` here. */
  pages<K extends Kind>(of: K, sieve: Sieve, kept = false): Iterable<readonly Kinds[K][]> | undefined {
    const pages = this.under(of)?.pages?.(of, sieve), over = new Map(this.staged[of] as Map<string, Kinds[K] | null>)
    if (!pages || kept || !over.size) return pages
    return (function* () { for (const some of pages) yield some.filter((one) => !over.has(one.id)); yield [...over.values()].flatMap((one) => one ?? []) })()
  }
  stillOpen(): StillOpen | undefined { return (['bill', 'payment'] as const).every((of) => this.asKept(of)) ? this.asKept('order')?.stillOpen?.() : undefined }
  /** The thing, or nothing when it is not there or not for this person: to the page that is the same. */
  one<K extends Kind>(of: K, id: string | null | undefined): Kinds[K] | undefined { if (id) this.need(of); const item = this.raw(of, id); return item && (this.whole || !PRIVATE.has(of) || seenBy(this.raw, this.who, of, item)) ? item : undefined }
  private raw = <K extends Kind>(of: K, id: string | null | undefined): Kinds[K] | undefined => {
    if (!id) return undefined
    if (this.backing?.has(of)) {
      const over = this.staged[of] as Map<string, Kinds[K] | null>
      if (over.has(id)) return over.get(id) ?? undefined
      return this.backing.one(of, id)
    }
    return this.held[of].get(id)
  }
  all<K extends Kind>(of: K): Kinds[K][] {
    this.need(of)
    if (this.looksUp(of) && !this.staged[of].size) {
      const all = this.backing!.all(of)
      return of === 'row' ? all.filter(item => !(item as Kinds['row']).erased) : all
    }
    const had = this.lists.get(of)
    if (had) return had as Kinds[K][]
    let every: Kinds[K][]
    if (this.backing?.has(of)) {
      const over = this.staged[of] as Map<string, Kinds[K] | null>
      const base = this.backing.all(of)
      if (over.size) {
        // What was changed stays where it was, as in a list that is held. What is new comes last.
        const left = new Map(over)
        every = []
        for (const one of base) { if (!left.has(one.id)) { every.push(one); continue } const now = left.get(one.id); left.delete(one.id); if (now) every.push(now) }
        for (const one of left.values()) if (one) every.push(one)
      } else {
        every = base
      }
      this.scheduleBackedEvict()
    } else {
      every = [...this.held[of].values()]
    }
    if (of === 'row') every = every.filter(item => !(item as Kinds['row']).erased)
    const list = !this.whole && PRIVATE.has(of) ? every.filter((item) => seenBy(this.raw, this.who, of, item)) : every
    this.lists.set(of, list)
    return list
  }
  /** Several edits as one step of undo. */
  together<T>(run: () => T, options?: { separate?: boolean }): T {
    if (this.open) return run()
    const step: Step = this.open = [], keep = !this.aside
    try { return run() } finally { this.open = null; this.commit(step, keep, true, options?.separate) }
  }
  /** What reading leaves behind (seen up to here, told already): kept like any edit, and never the step that undo takes back. */
  quietly(run: () => void) { const was = this.aside; this.aside = true; try { this.together(run) } finally { this.aside = was } }
  // Audit records belong to the same atomic write. Keyboard undo must never delete the evidence.
  private receipts = new WeakSet<Change>()
  receipt<K extends Kind>(of: K, item: Kinds[K]) {
    if (!this.open) throw new Error('Record the receipt inside its step')
    this.put(of, item)
    const last = this.open.at(-1)
    if (last?.of === of && last.item === item.id) this.receipts.add(last)
  }
  put<K extends Kind>(of: K, item: Kinds[K]): Kinds[K] { this.edit(of, item.id, item); return item }
  patch<K extends Kind>(of: K, id: string, part: Partial<Kinds[K]>) { const was = this.one(of, id); if (was) this.edit(of, id, { ...was, ...part }) }
  drop(of: Kind, id: string) { if (this.one(of, id)) this.edit(of, id, null) }
  private edit(of: Kind, item: string, now: Kinds[Kind] | null) {
    if (this.still) { if (!this.aside) this.still(); return }
    this.need(of)
    const was = this.raw(of, item) ?? null, change: Change = { id: newId(), of, item, now: of === 'row' && now ? this.finished(was as Row | null, kept(was as Row | null, now as Row)) : now, was, by: this.me, at: Date.now() }
    this.hold([change], true)
    if (this.open) this.open.push(change); else this.commit([change], !this.aside)
  }
  /** The moment a row is finished stands on it, however it came to be so. */
  private finished(was: Row | null, now: Row): Row {
    const table = was?.values === now.values ? undefined : this.raw('table', now.table), next = table?.stock ? settle(this, was, now) : now, done = !!table && !!was && isDone(table, next)
    return !table || !was || done === isDone(table, was) ? next : { ...next, done: done ? Date.now() : undefined }
  }
  /** Says nothing to the page by itself: a thousand rows pasted in are drawn once, when the step is whole. */
  private hold(step: Step, staged = false) {
    // On a disk it may stand there changed already: then whoever changed it says what it was, whole. Somebody who is erased is not said (`had` is there, and empty).
    if (this.leaves.size) for (const one of step) {
      const { of, item, now } = one, had = 'had' in one ? (one as { had?: Kinds[Kind] | null }).had : this.backing?.has(of) && !staged && !(this.staged[of] as Map<string, unknown>).has(item) ? (!one.was || 'id' in one.was ? (one.was as Kinds[Kind] | null) : undefined) : (this.raw(of, item) ?? null)
      if (had !== null) for (const tell of this.leaves) tell(of, had, now as Kinds[Kind] | null)
    }
    if (step.some(({ of }) => of === 'person' || of === 'role' || of === 'house' || of === 'room' || of === 'table')) this.visibility = {}
    else if (step.length) markSearchDirty(this.visibility)
    this.edits += 1
    for (const { of, item, now } of step) {
      if (this.backing?.has(of)) {
        const over = this.staged[of] as Map<string, Kinds[Kind] | null>
        if (staged || over.has(item)) over.set(item, now ?? null)
      } else {
        const at = this.held[of] as Map<string, unknown>
        if (now) at.set(item, now); else at.delete(item)
      }
      this.lists.delete(of)
      if (of === 'doc') { this.lists.delete('remark'); this.lists.delete('past'); this.lists.delete('amend') }
      if (of === 'list') this.lists.delete('round')
      if (of === 'table' || of === 'person' || of === 'list') { this.lists.delete('card'); this.lists.delete('goal') }
      if (of === 'goal') this.lists.delete('card')
    }
  }
  private commit(step: Step, keep = true, told = true, separate = false) {
    if (!step.length && !this.envelopes.has(step)) return
    if (keep) {
      // Typing in one place is one step: an edit of the same item within a second joins the ones before.
      const last = this.done.at(-1), one = step.length === 1 ? step[0]! : null, end = last?.at(-1)
      if (!separate && one?.now && end?.now && !this.separate.has(last!) && one.at - end.at < 1000 && last!.every((other) => other.of === one.of && other.item === one.item)) last!.push(one)
      else { const entry = step.filter(change => !this.receipts.has(change)); this.done.push(entry); if (separate) this.separate.add(entry) }
      this.undone = []
      if (this.done.length > 100) this.done.shift()
    }
    this.changes = [...this.changes, ...step].slice(-KEPT)
    this.queue.push(step)
    this.keep(step)
    this.syncLeave()
    for (const change of step) {
      const key = `${change.of}/${change.item}`
      let edits = this.pending.get(key)
      if (!edits) this.pending.set(key, edits = new Set())
      edits.add(change)
    }
    this.tell()
    void this.send()
    for (const [hear, all] of [...this.heeds]) if (told || all) hear(step)
  }
  private async send() {
    if (this.going) return
    this.cancelLater?.()
    this.going = true
    let turned = 0
    for (let step = this.queue[0]; step; step = this.queue[0]) {
      this.saving = { state: 'saving' }; this.tell()
      const deliver = this.envelopes.get(step)
      try {
        const denied = !deliver && this.maySave?.(step)
        if (denied) throw new Error(denied)
        await (deliver ? deliver() : this.source.write(step)); this.retire(step); turned = 0; if (!this.queue.length) this.saving = { state: 'saved' }
      }
      catch (error) {
        if (error instanceof Away) { this.saving = { state: 'waiting', many: this.queue.length }; this.later(error); break }
        // Its number is somebody else's: it takes the free one and goes again. Whoever wrote it hears nothing of it. A step with a delivery of its own counts for itself, and says something else than `Taken` when it has had enough.
        if (error instanceof Taken && (deliver || turned++ < 5)) { const { renumber } = await import('./renumber.ts'); for (const { of, item, now } of renumber(error.free, step, [...this.queuedEdits(), ...this.done.flat(), ...this.undone.flat(), ...this.changes], this.raw)) { if (this.backing?.has(of)) (this.staged[of] as Map<string, Kinds[Kind] | null>).set(item, now); else (this.held[of] as Map<string, unknown>).set(item, now); this.lists.delete(of) } this.tell(); continue }
        const why = error instanceof Error ? error.message : String(error)
        // What waits for a yes is not lost. A new order is, and anything else that was typed a while ago: nobody has its form open any more.
        const listed = !deliver && !(error instanceof Asked) && !!this.outbox?.refuse(step, why, error instanceof Twice ? error.first : undefined)
        this.retire(step); turned = 0
        const sent = new Set(step.map((change) => change.id))
        for (const change of back(step)) this.lay(change, false)
        this.done = this.done.map((one) => one.filter((change) => !sent.has(change.id))).filter((one) => one.length)
        for (const change of step) this.failures.get(change)?.()
        this.saving = { state: 'refused', why, ...(error instanceof Asked ? { deed: error.deed } : {}), ...(error instanceof Twice && !listed ? { again: { first: error.first, step } } : {}) }
      }
      this.tell()
    }
    this.going = false; for (const end of this.ends.splice(0)) end(); this.tell()
  }
  /** When all that was changed here has reached the source, been refused, or has to wait for a connection. */
  async settled(): Promise<Saving> { while (this.going) await new Promise<void>((done) => { this.ends.push(done) }); return this.saving }
  /** Try sending waiting edits right away. */
  retry() { if (this.queue.length && !this.going) { this.cancelLater?.(); void this.send() } }
  /** Release retry timers and leave guards held by this box. */
  dispose() { this.cancelLater?.(); if (this.listEvict) { clearTimeout(this.listEvict); this.listEvict = undefined } if (this.releaseLeave) { this.releaseLeave(); this.releaseLeave = null } }
  private tries = 0
  private later(error: unknown) {
    if (typeof window === 'undefined') return
    this.cancelLater?.()
    const again = () => { this.cancelLater?.(); void this.send() }, timer = setTimeout(again, pause(AGAIN, this.tries++, error))
    window.addEventListener('online', again)
    this.cancelLater = () => { clearTimeout(timer); window.removeEventListener('online', again); this.cancelLater = null }
  }
  /** One edit laid over the item as it stands, when nobody has touched the same part since. */
  private lay(change: Change, staged = true, id = newId()): Change | null {
    const here = this.raw(change.of, change.item) ?? null
    // `change` goes back from `was` to `now`: what it takes away has to be there still.
    if (!stands(change.now, change.was, here)) return null
    const done: Change = { ...change, id, at: Date.now(), was: here, now: onto(change.was, change.now, here) }
    this.hold([done], staged)
    return done
  }
  get undoId() { return this.done.at(-1)?.at(-1)?.id }
  get canUndo() { return this.done.length > 0 }
  /** `moved`: somebody has changed the same thing since, so it was left as they have it. */
  undo(): 'done' | 'moved' | null {
    const aim = this.aim
    if (!aim) return this.turn(this.done, this.undone)
    const at = this.done.findIndex((step) => step.some((one) => one.id === aim.id)), before = this.done[at - 1]?.at(-1)?.id
    const how = at < 0 ? null : this.turn(this.done, this.undone, at)
    aim.id = before; aim.how ??= how ?? 'gone'
    return how
  }
  private aim: { id: string | undefined; how?: 'done' | 'moved' | 'gone' } | null = null
  /** What a message offers, bound to the change it tells of: its `undo()` takes back that one, whatever was done since. Says how that went, if it did. */
  aimed(run: () => void) {
    let id = this.undoId
    // A handler may show its message before it makes its change: both have happened once it is over.
    queueMicrotask(() => { id = this.undoId })
    return () => { const aim = this.aim = { id } as NonNullable<typeof this.aim>; try { run() } finally { this.aim = null } return aim.how }
  }
  /** Undo a particular action, even after typing elsewhere. Its ids alone leave the normal undo stack. */
  undoChanges(original: Change[], edits: Change[]): boolean {
    if (this.still || !edits.length || !edits.every(one => stands(one.was, one.now, this.one(one.of, one.item) ?? null))) return false
    const ids = new Set(original.map(one => one.id))
    this.done = this.done.map(step => step.filter(one => !ids.has(one.id))).filter(step => step.length)
    return this.takeBack(edits).length === edits.length
  }
  redo(): 'done' | 'moved' | null { return this.turn(this.undone, this.done) }
  private turn(from: Step[], to: Step[], at = from.length - 1) {
    const step = from.splice(at, 1)[0]
    if (!step || this.still) return null
    const turned = back(step).map((change) => this.lay(change)).filter((change) => !!change)
    if (!turned.length) return 'moved'
    to.push(turned); this.commit(turned, false, false)
    return 'done'
  }
  /** An agent's edits, laid over things as they stand: one step, and not one that undo here takes back (hands/answer.ts does). What
   *  somebody has changed since is left out. `also` is what is written down about it: kept with it or, if the source refuses, not at all. */
  take(step: Step, also?: (laid: Step) => void, told = true): Step {
    if (this.still) { this.still(); return [] }
    for (const change of step) this.need(change.of)
    const laid = step.map((change) => this.lay(change)).filter((change) => !!change), whole = [...laid]
    if (also) { const outer = this.open; this.open = whole; try { also(laid) } finally { this.open = outer } }
    this.commit(whole, false, told)
    return laid
  }
  takeBack(step: Step, also?: (laid: Step) => void): Step { return this.take(back(step), also, false) }
  /** The whole workspace as it is now, for somebody who was away for long or whose rights have changed. What they have not sent yet stands on it. */
  again(held: Held, posted?: string) {
    // A server reset may span an erasure. Never replay pre-reset undo data
    // over a clean snapshot, even when both versions of a field are empty.
    if (this.source.foresee) { this.done = []; this.undone = []; this.changes = [] }
    this.visibility = {}
    this.edits += 1
    for (const tell of this.leaves) tell('row', undefined, null)
    for (const pending of this.missing.values()) pending.resume?.()
    this.missing.clear()
    const writing = this.queue[0]
    if (posted && writing?.[0]?.id === posted) this.posted.add(writing)
    for (const kind of KINDS) { const at = this.held[kind] as Map<string, unknown>; at.clear(); this.staged[kind].clear(); this.lists.delete(kind); if (!this.backing?.has(kind)) for (const item of held[kind] ?? []) at.set(item.id, item) }
    // A list the page had not opened yet stays to be read when somebody asks for it.
    const later = this.source.deferred
    if (later) for (const kind of PAGED) { const count = later.counts[kind] ?? 0; if (count && !held[kind]) this.missing.set(kind, { later, count, edits: [] }) }
    for (const { of, item, was, now } of this.queuedEdits()) {
      if (this.missing.has(of)) continue
      const next = onto(was, now, this.raw(of, item) ?? null)
      if (this.backing?.has(of)) (this.staged[of] as Map<string, Kinds[Kind] | null>).set(item, next)
      else { const at = this.held[of] as Map<string, unknown>; if (next) at.set(item, next); else at.delete(item) }
    }
    this.tell()
  }
  /** Somebody else's edits: shown under what we have not sent yet, and never ours to undo. `hushed`: nobody is told who did it. */
  hear(step: Step, hushed = false) {
    for (const change of step) {
      const pending = this.missing.get(change.of)
      if (pending) { pending.edits.push(change); continue }
      const ours = this.pending.get(`${change.of}/${change.item}`), here = this.raw(change.of, change.item) ?? null
      let laid = told(change, onto(change.was, change.now, here)) as typeof here
      if (ours) for (const one of ours) laid = onto(one.was, one.now, laid)
      // It began from what we wrote (the server sent our message on, a rule answered): it came after ours, though the word that ours is
      // kept comes later. Then theirs is the newer one.
      const after = !!ours && !!change.was && !!change.now && !!laid && stands(change.now, change.was, laid)
      this.hold([{ ...change, now: after ? onto(change.was, change.now, laid) : laid }])
    }
    this.changes = [...this.changes, ...step].slice(-KEPT); this.tell()
    if (!hushed) for (const over of this.overs) over(step)
  }
}
export const back = (step: Step): Step => [...step].reverse().map((change) => ({ ...change, now: change.was, was: change.now }))

export const BoxContext = createContext<Box | null>(null)
export function useBox(): Box { const box = use(BoxContext); if (!box) throw new Error('This page stands outside a workspace: put it inside <Workspace>'); return box }
/** Every item of a kind, new each time one changes. */
export function useAll<K extends Kind>(of: K): Kinds[K][] { const box = useBox(); return useSyncExternalStore(box.subscribe, () => box.all(of)) }
export function useOne<K extends Kind>(of: K, id: string | null | undefined): Kinds[K] | undefined { const box = useBox(); return useSyncExternalStore(box.subscribe, () => box.one(of, id)) }
export function useSaving(): Saving { const box = useBox(); return useSyncExternalStore(box.subscribe, () => box.saving) }
/** Is all that waits written down on this device? */
export function useKept(): boolean { const box = useBox(); return useSyncExternalStore(box.subscribe, () => box.kept) }
/** How often something was heard since this stands: for words that are worked out anew whenever anything changed. */
export function useHeard(): number { const box = useBox(), [ear] = useState(() => { let n = 0; return { on: (told: () => void) => box.subscribe(() => { n += 1; told() }), at: () => n } }); return useSyncExternalStore(ear.on, ear.at) }
/** The house as this screen shows it: with the look somebody tries on over it (trying.ts). */
export function useHouse(): Kinds['house'] { const box = useBox(), house = useOne('house', 'house')!, part = useSyncExternalStore(hearTried, () => triedOn(box)); return dressed(house, part) }
export const useMe = () => { const { me } = useHouse(); return useOne('person', me)! }
export function usePeople() { const all = useAll('person'); return useMemo(() => new Map(all.map((one) => [one.id, one])), [all]) }
