// origin: siso build. What was changed here and has not reached the server yet, kept on this device for every part of the workspace. While the page is
// open the box waits for a connection by itself (`base/box.ts`). This is for a phone that went flat, a browser that was shut, a page that was thrown
// out of memory: the next time they open it, it is laid over things as they stand by then and sent. The till has a queue of its own (`till/kept.ts`),
// because a sale needs a receipt; its steps never come here.
import type { Box } from '../base/box.ts'
import { onto, slim } from '../base/merge.ts'
import { newId, type Alike, type Change, type Order, type Payment, type Row } from '../base/model.ts'

export interface Scope { installationId: string; house: string; person: string }
export interface KeptStep { key: string; scope: Scope; /** The page it was made in. While that one is open nobody else takes it up. */ page: string; at: number; step: Change[]; /** Somebody has changed the same since: it waits for whoever made it to say which counts. */ moved?: true; /** When it was made, where `at` is when it was written down again. */ typed?: number; /** The server would not take it, and said why: it is never sent again by itself. */ why?: string; /** It looks like this money, which is in already. */ first?: Alike }
export interface StepStore { put(one: KeptStep): Promise<void>; drop(key: string): Promise<void>; all(): Promise<KeptStep[]> }

/** Quicker than this and the server has it before it is worth writing down. After `LATE` whoever typed it has gone on to something else. */
const SOON = 400, LATE = 10_000, LASTS = 30 * 86_400_000, MOST = 8_000_000
export function indexedSteps(name = 'ws-kept'): StepStore {
  let opening: Promise<IDBDatabase> | undefined
  const open = () => opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const ask = indexedDB.open(name, 1)
    ask.onupgradeneeded = () => { ask.result.createObjectStore('steps', { autoIncrement: true }).createIndex('key', 'key', { unique: true }) }
    ask.onerror = () => reject(ask.error); ask.onblocked = () => reject(new Error('Storage upgrade blocked'))
    ask.onsuccess = () => { const db = ask.result; db.onclose = () => { opening = undefined }; db.onversionchange = () => { db.close(); opening = undefined }; resolve(db) }
  }).catch((error) => { opening = undefined; throw error })
  const run = async <T>(mode: IDBTransactionMode, work: (steps: IDBObjectStore, done: (value: T) => void) => void) => { const db = await open(); return new Promise<T>((resolve, reject) => { const tx = db.transaction('steps', mode, { durability: 'strict' }); let out: T; tx.oncomplete = () => resolve(out); tx.onabort = () => reject(tx.error ?? new Error('Not kept')); work(tx.objectStore('steps'), (value) => { out = value }) }) }
  return {
    put: (one) => run<void>('readwrite', (steps, done) => { const had = steps.index('key').getKey(one.key); had.onsuccess = () => { if (had.result === undefined) steps.add(one); else steps.put(one, had.result); done() } }),
    drop: (key) => run<void>('readwrite', (steps, done) => { const had = steps.index('key').getKey(key); had.onsuccess = () => { if (had.result !== undefined) steps.delete(had.result); done() } }),
    // The numbers it gives out itself are the order they were made in.
    all: () => run<KeptStep[]>('readonly', (steps, done) => { const all = steps.getAll(); all.onsuccess = () => done(all.result as KeptStep[]) }),
  }
}

export interface Left { /** Sent now, from a page that is gone. */ back: number; /** Waits for a word: which counts. */ moved: KeptStep[]; /** Not taken over: the server said no when its form was gone. */ refused: KeptStep[] }
export interface Waits { many: number; /** All of it is written down on this device. */ safe: boolean }
export interface Unsent { now(): Left; hear(run: () => void): () => void; /** Mine counts, or it is tried again. */ mine(key: string): Promise<void>; /** The paper in it opens as a draft, to be put right and confirmed again. */ asDraft(key: string): Promise<void>; away(key: string): Promise<void>; /** Told once. */ seen(): void; /** What of theirs has not gone: on this page, or left on this device by another. */ waits(): Promise<Waits>; /** None of it is sent any more, and nothing of it stays on this device. `everywhere`: their other open pages here let go of theirs as well. */ giveUp(everywhere?: boolean): Promise<void>; /** Everything begun is written. For a test. */ quiet(): Promise<void> }
type Locks = { request(name: string, how: { ifAvailable?: boolean }, run: (lock: unknown) => Promise<void> | void): Promise<void>; query(): Promise<{ held?: { name?: string }[] }> }
interface Held { key: string; told: () => void; typed: number; /** It could not go when it was made. */ waited?: true; timer?: ReturnType<typeof setTimeout>; begun?: true; /** The disk has it. */ kept?: true }
const nameOf = ({ of, item }: Change) => `${of}/${item}`
/** A damaged one names nothing. */
const namesOf = ({ step }: KeptStep) => (Array.isArray(step) ? step.flatMap((change) => (change ? [nameOf(change)] : [])) : [])
/** As it goes to the server: what was changed of a thing and nothing else of it, so a shared computer holds no whole customer for the sake of one word. A row says of which table it is. */
const cut = (one: Change): Change => { const less = slim(one.was, one.now); return one.of === 'row' && one.was && one.now ? { ...one, was: { table: (one.was as Row).table, ...less.was } as Row, now: { table: (one.now as Row).table, ...less.now } as Row } : { ...one, ...less } }

/** What is new in a step, each thing once and as it was left: a form writes an order down and confirms it in the same step. */
export function made(step: Change[]): Change[] {
  const out = new Map<string, Change>()
  for (const one of step) { const had = out.get(nameOf(one)); if (had) out.set(nameOf(one), { ...had, now: onto(one.was, one.now, had.now) }); else if (!one.was) out.set(nameOf(one), one) }
  return [...out.values()].filter((one) => one.now)
}
/** Money that was written down in the step. */
export const moneyIn = (step: Change[]) => made(step).some((one) => one.of === 'payment')
/** A new order with something in it: its form is empty again as soon as it is pressed, so even a no that comes at once finds nothing to put right. */
const letGo = (step: Change[]) => made(step).some((one) => one.of === 'order' && (one.now as Order).lines.some((line) => line.words.trim()))
/** Tried again by hand, money that looked like what is in already is one more: they have seen that question. */
const oneMore = ({ step, first }: KeptStep): Change[] => (first ? step.map((one) => (one.of === first.of && one.now && !one.was ? { ...one, now: { ...one.now, again: first.id } as Change['now'] } : one)) : step)
/** A new order that was refused, as the draft it can be put right in, with the customer who was new as well. What follows from an order (goods, entries) comes when it is confirmed.
 *  Money that was written down with it is not in the draft either: the list says so (`moneyIn`). */
export function draftIn(box: Box, { step }: Pick<KeptStep, 'step'>): Change[] | undefined {
  const some = made(step), one = some.find((change) => change.of === 'order'), now = one?.now as Order | undefined
  if (!one || !now || box.one('order', one.item) || some.some((change) => change.of === 'bill' || (change.of === 'payment' && (change.now as Payment).order !== one.item))) return undefined
  return [...some.filter((change) => change.of === 'row'), { ...one, now: { ...now, state: 'draft', steps: [] } }]
}

const unsents = new WeakMap<Box, Unsent>()
export async function keepUnsent(box: Box, { store = indexedSteps(), page = newId(), locks = globalThis.navigator?.locks as unknown as Locks | undefined, now = Date.now, line = typeof BroadcastChannel === 'function' ? new BroadcastChannel('ws-kept') : null, begin = () => location.reload() }: { store?: StepStore; page?: string; locks?: Locks | null; now?: () => number; /** To their other open pages in this browser. */ line?: BroadcastChannel | null; /** This page starts anew. */ begin?: () => void } = {}): Promise<Unsent | undefined> {
  const { installationId } = box.source, house = box.one('house', 'house')?.id
  if (!box.source.rules || !installationId || !house || !box.me || box.still) return undefined
  const scope: Scope = { installationId, house, person: box.me }, keys = new Map<Change[], Held>(), hears = new Set<() => void>()
  let left: Left = { back: 0, moved: [], refused: [] }, last: Promise<unknown> = Promise.resolve(), over = false
  // One after the other: a step that is let go is never written after that. A browser that keeps nothing works as it did before, and `box.kept` says so.
  const turn = (run: () => Promise<unknown>) => { last = last.then(run).catch((error) => { console.warn('Not kept on this device', error) }) }
  const tell = (part: Partial<Left>) => { left = { ...left, ...part }; for (const run of hears) run() }
  const mark = (id: string) => `ws-kept ${id}`
  // Held for as long as this page lives, and let go by the browser itself when it does not.
  void locks?.request(mark(page), {}, () => new Promise<void>(() => {})).catch(() => {})
  const write = (step: Change[]) => {
    const one = keys.get(step); if (!one || one.begun || over) return
    one.begun = true; clearTimeout(one.timer); const copy = structuredClone(step.map(cut))
    if (JSON.stringify(copy).length <= MOST) turn(async () => { if (over) return; await store.put({ key: one.key, scope, page, at: now(), typed: one.typed, step: copy }); one.kept = true; one.told() })
  }
  /** All that is waiting, oldest first: the order on the disk is the order it is sent in. */
  const writeAll = () => { for (const step of [...keys.keys()]) write(step) }
  box.outbox = {
    hold(step, told, typed) { if (box.me !== scope.person || box.still || over) return; const one: Held = { key: newId(), told, typed: typed ?? now(), ...(typed !== undefined || box.saving.state === 'waiting' ? { waited: true as const } : {}) }; keys.set(step, one); if (box.unsaved > 1 || box.saving.state === 'waiting' || globalThis.navigator?.onLine === false) writeAll(); else one.timer = setTimeout(writeAll, SOON) },
    free(step) { const one = keys.get(step); if (!one) return; keys.delete(step); clearTimeout(one.timer); if (one.begun) turn(() => store.drop(one.key)) },
    refuse(step, why, first) {
      const one = keys.get(step); if (!one || over || !(one.waited || now() - one.typed > LATE || (!first && letGo(step)))) return false
      keys.delete(step); clearTimeout(one.timer)
      // It has its place on the disk since it was typed. A page that ends before this is written sends it once more, and hears the same.
      const no: KeptStep = { key: one.key, scope, page, at: now(), typed: one.typed, why, ...(first ? { first } : {}), step: structuredClone(step.map(cut)) }
      turn(() => store.put(no)); tell({ refused: [...left.refused, no] }); return true
    },
    kept: (step) => !!keys.get(step)?.kept,
  }
  // Nobody answers, or the page is put away (a phone may end it without another word): then nothing waits to be written.
  box.subscribe(() => { if (box.saving.state === 'waiting') { for (const one of keys.values()) one.waited = true; writeAll() } })
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') writeAll() })
  const mine = (one: Pick<KeptStep, 'scope'>) => one.scope?.installationId === installationId && one.scope.house === house && one.scope.person === scope.person
  const stop = () => { over = true; for (const one of keys.values()) clearTimeout(one.timer); keys.clear(); waits = [] }
  // They signed out on another page and threw away all that waits, this page's too: what it still holds may not go out when they are back.
  line?.addEventListener('message', ({ data }) => { if (!mine({ scope: data })) return; stop(); box.dispose(); void last.then(begin) })
  // What is taken up is this page's from then on, so of two that come back together one sends it. Over plain http a browser has no locks: there both may, and the server
  // knows the second one by its ids.
  let waits: KeptStep[] = [], busy: Promise<unknown> = Promise.resolve()
  const claim = async () => {
    const open = new Set((await locks?.query().catch(() => undefined))?.held?.map((one) => one.name) ?? []), found: KeptStep[] = []
    for (const one of await store.all().catch(() => [])) {
      if (now() - one.at > LASTS) turn(() => store.drop(one.key))
      else if (mine(one) && !keyed(one.key) && !open.has(mark(one.page))) { const ours = { ...one, page }; found.push(ours); turn(() => store.put(ours)) }
    }
    waits = found.filter((one) => !one.why); left = { ...left, refused: found.filter((one) => one.why) }; await last
  }
  const keyed = (key: string) => [...keys.values()].some((one) => one.key === key)
  await (locks ? locks.request('ws-kept', {}, claim).catch(claim) : claim())
  /** What still waits, in the order it was made. A step on a thing that an earlier one waits with stays behind that one: it was made on top of it. */
  const send = async () => {
    const some = waits, held = new Set<string>(); let back = 0; waits = []
    for (let one of some) {
      let how: Awaited<ReturnType<Box['comeBack']>> | undefined
      // One this page cannot read (an update took its part out, or it is damaged) stays where it is, and holds up nothing but what was made on top of it.
      try { if (!one.moved && !namesOf(one).some((name) => held.has(name))) how = await box.comeBack(one.step, false, one.typed ?? one.at) } catch (error) { console.warn('Left on this device, not sent', error) }
      if (how === 'sent') { back += 1; writeAll() }
      // Let go only once what stands in its place is written.
      if (how === 'sent' || how === 'in') { const { key } = one; turn(() => store.drop(key)); continue }
      if (how === 'moved') { const asks = one = { ...one, moved: true }; turn(() => store.put(asks)) }
      waits.push(one); for (const name of namesOf(one)) held.add(name)
    }
    tell({ back: left.back + back, moved: waits.filter((one) => one.moved) })
  }
  await send()
  /** Out of what waits, once: pressed again there is nothing left to say. */
  const take = (key: string) => { const one = [...left.moved, ...left.refused].find((each) => each.key === key), rest = (some: KeptStep[]) => some.filter((each) => each !== one); if (one) { waits = rest(waits); left = { ...left, moved: rest(left.moved), refused: rest(left.refused) } } return one }
  /** Laid again as they say, and let go once what stands in its place is written. */
  const lay = async (one: KeptStep, step: Change[]) => { await box.comeBack(step, true, one.typed ?? one.at); writeAll(); turn(() => store.drop(one.key)); await send() }
  const next = (run: () => Promise<void>) => { const mine = busy.then(run); busy = mine.catch(() => {}); return mine }
  const unsent: Unsent = {
    now: () => left, hear(run) { hears.add(run); return () => { hears.delete(run) } }, seen() { tell({ back: 0 }) },
    mine: (key) => next(async () => { const one = take(key); if (one) await lay(one, oneMore(one)) }),
    asDraft: (key) => next(async () => { const paper = left.refused.find((each) => each.key === key), draft = paper && draftIn(box, paper); if (draft && take(key)) await lay(paper, draft) }),
    away: (key) => next(async () => { if (!take(key)) return; turn(() => store.drop(key)); await send() }),
    async waits() {
      writeAll(); await last
      const here = [...keys.values()], known = new Set(here.map((one) => one.key))
      return { many: here.length + (await store.all().catch(() => [])).filter((one) => mine(one) && !known.has(one.key)).length, safe: here.every((one) => one.kept) }
    },
    async giveUp(everywhere) { stop(); if (everywhere) line?.postMessage(scope); await last; for (const one of await store.all()) if (mine(one)) await store.drop(one.key) },
    async quiet() { await last },
  }
  unsents.set(box, unsent)
  return unsent
}

/** Signs out. When something of theirs has not gone and they have not said what becomes of it, they stay signed in and this says how much it is. `keep`: it stays on this
 *  device until they are back. `drop`: it is given up, and nothing of it stays here. */
export async function signOut(box: Box, how?: 'keep' | 'drop'): Promise<Waits | null> {
  const unsent = unsents.get(box)
  if (!how) {
    // Most of the time it is a moment away.
    box.retry(); await Promise.race([box.settled(), new Promise((done) => setTimeout(done, 3_000))])
    const waits = await unsent?.waits() ?? { many: box.unsaved, safe: false }
    if (waits.many) return waits
  }
  await box.source.leave!()
  // They are out by now, whatever the disk says to this: the page goes on to the door.
  if (how !== 'keep') await unsent?.giveUp(how === 'drop').catch((error) => { console.warn('Not cleared from this device', error) })
  // They have said what becomes of it: the browser need not ask as well.
  box.dispose()
  return null
}
