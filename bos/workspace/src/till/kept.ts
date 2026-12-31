// origin: siso build. A sale is never lost. While the page is open the workspace waits for a connection by itself and sends what waits, in order
// (`base/box.ts`). This is for a page that is closed or loaded again before that: each step of the till is written down in the browser first and
// crossed out once it is in the book. What is found here later is sent then, once: a sale keeps its id, so the same one cannot be there twice.
import { Box, renumbered } from '../base/box.ts'
import { Asked, Away, KINDS, Taken, type TakenNumber, type TillId, type TillReceipt, type Change, type Drawer, type Errand, type Kind, type Order } from '../base/model.ts'
import { countFrom, numbersApart, TURNS } from './number.ts'

export interface Kept { scope?: TillId; id: string; by: string; at: number; step: Change[]; /** Why the book did not take it. */ why?: string }
export type Sale = Kept & { idempotencyKey: string }
export interface TillStore {
  append(one: Sale): Promise<boolean>
  pending(): Promise<Sale[]>
  ack(key: string, receipt?: TillReceipt): Promise<void>
  amend(one: Sale): Promise<void>
}
const keyOf = (one: Kept) => one.scope ? JSON.stringify([one.scope.installationId, one.scope.house, one.scope.principal, one.id]) : one.id
function checkIdentity(one: Sale) {
  const scope = one.scope
  if (!one.id || one.idempotencyKey !== keyOf(one) || (scope && (!scope.installationId || !scope.house || !scope.principal || scope.id !== one.id || scope.principal !== one.by)))
    throw new Error('Invalid till sale identity')
}
function sale(one: Kept): Sale {
  // Capture the exact payload before the first await, including while the database is opening.
  const copy = structuredClone({ ...one, idempotencyKey: keyOf(one) })
  checkIdentity(copy)
  return copy
}
function checkReceipt(one: Kept, receipt: TillReceipt | void) {
  if (receipt?.id !== one.id || !Number.isSafeInteger(receipt.at) || receipt.at < 0 || !/^[a-f0-9]{64}$/.test(receipt.fingerprint))
    throw new Away('Missing or mismatched till receipt')
}
type Deliver = (one: Sale) => Promise<TillReceipt | void>
export function tillQueue(store: TillStore) {
  const pending = async () => {
    const rows = await store.pending()
    for (const one of rows) checkIdentity(one)
    return rows
  }
  const markSynced = (key: string, receipt?: TillReceipt) => store.ack(key, receipt)
  let replaying: Promise<void> | undefined
  async function drain(deliver: Deliver) {
    for (const one of await pending()) {
      if (one.why) continue
      const receipt = await deliver(structuredClone(one))
      if (one.scope || receipt) checkReceipt(one, receipt)
      await markSynced(one.idempotencyKey, receipt || undefined)
    }
  }
  return {
    enqueue: async (one: Kept) => store.append(sale(one)), pending, markSynced,
    replay: (deliver: Deliver) => replaying ??= drain(deliver).finally(() => { replaying = undefined }),
  }
}

/** The auto-increment key is commit order. Acknowledgements keep only the receipt and fingerprint,
 * so a retry cannot resurrect a sale or retain its customer details forever. */
export function indexedTill(name = 'ws-till-kept'): TillStore {
  let opening: Promise<IDBDatabase> | undefined
  function open() {
    return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('sales', { autoIncrement: true }).createIndex('key', 'idempotencyKey', { unique: true })
        request.result.createObjectStore('acks')
      }
      let blocked = false
      request.onblocked = () => { blocked = true; reject(new Error('Till storage upgrade blocked')) }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        if (blocked) { db.close(); return }
        db.onclose = () => { opening = undefined }
        db.onversionchange = () => { db.close(); opening = undefined }
        resolve(db)
      }
    }).catch(error => { opening = undefined; throw error })
  }
  async function transact<T>(mode: IDBTransactionMode, work: (sales: IDBObjectStore, acks: IDBObjectStore, done: (value: T) => void) => void) {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['sales', 'acks'], mode, { durability: 'strict' })
      let result: T, finished = false
      tx.onabort = () => reject(tx.error ?? new Error('Till transaction aborted'))
      tx.oncomplete = () => finished ? resolve(result) : reject(new Error('Till transaction incomplete'))
      try {
        work(tx.objectStore('sales'), tx.objectStore('acks'), value => { result = value; finished = true })
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  }
  return {
    append: one => transact<boolean>('readwrite', (sales, acks, done) => {
      const known = acks.getKey(one.idempotencyKey), pending = sales.index('key').getKey(one.idempotencyKey)
      pending.onsuccess = () => {
        if (known.result !== undefined || pending.result !== undefined) return done(false)
        sales.add(one)
        done(true)
      }
    }),
    pending: () => transact<Sale[]>('readonly', (sales, _, done) => {
      const all = sales.getAll()
      all.onsuccess = () => done(all.result as Sale[])
    }),
    ack: (key, receipt) => transact<void>('readwrite', (sales, acks, done) => {
      const found = sales.index('key').getKey(key)
      found.onsuccess = () => {
        if (found.result !== undefined) { acks.put(receipt ?? true, key); sales.delete(found.result) }
        done()
      }
    }),
    amend: one => transact<void>('readwrite', (sales, _, done) => {
      const found = sales.index('key').getKey(one.idempotencyKey)
      found.onsuccess = () => {
        if (found.result === undefined) { sales.transaction.abort(); return }
        sales.put(one, found.result)
        done()
      }
    }),
  }
}

export const tillStorage = indexedTill()
const queue = tillQueue(tillStorage)
const hears = new Set<() => void>(), loose = new Set<string>()
let mine: Kept[] = []
export const keptAll = () => mine
export const heard = (hear: () => void) => { hears.add(hear); return () => { hears.delete(hear) } }
export const looseMany = () => loose.size
const stay = (event: BeforeUnloadEvent) => { event.preventDefault() }
function notify() {
  if (typeof window !== 'undefined') window[loose.size ? 'addEventListener' : 'removeEventListener']('beforeunload', stay as EventListener)
  for (const hear of hears) hear()
}
const belongs = (one: Kept, box: Box) => !!one.scope && one.scope.installationId === box.source.installationId
  && one.scope.house === box.one('house', 'house')?.id && one.scope.principal === box.me && one.by === box.me
export const keptFor = (box: Box, all: Kept[]) => all.filter(one => belongs(one, box))

const MINE = new Set<Kind>(['order', 'payment', 'drawer', 'errand'])
/** Of a visit: how far it is, each answer as it was given last, the parts and the name under it. */
const visitParts = ({ trail, answers, parts, sign, did }: Errand) => [...trail.map((one) => one.id), ...Object.entries(answers).map(([id, one]) => `${id} ${one.at}`), ...(parts ?? []).map((one) => `${one.id} ${one.back?.at ?? ''}`), ...(sign ? [`sign ${sign.at}`] : []), ...(did ? [`did ${did}`] : [])]
const orderParts = (order: Order) => [...order.steps, ...(order.back ?? []), ...(order.web ? [{ id: 'web/' + order.web.key }] : [])].map(one => one.id)
const partsOf = (of: Kind, item: unknown): string[] => (of === 'order' ? orderParts(item as Order) : of === 'drawer' ? [...(item as Drawer).moves.map((one) => one.id), ...((item as Drawer).closed ? ['closed'] : [])] : of === 'errand' ? visitParts(item as Errand) : [])
/** Everything it did is there: the sale, each of its payments, each move of the drawer. */
export const isIn = (box: Pick<Box, 'one'>, step: Change[]): boolean => step.every(({ of, item, now }) => { if (!MINE.has(of) || !now) return true; const there = box.one(of, item); return !!there && partsOf(of, now).every((id) => partsOf(of, there).includes(id)) })

/** Sales of this page that were made under another number than they have now, with the one they had first: a receipt may say that one. */
const were = new Map<string, string>()
export const numberWas = (order: string) => were.get(order)
/** The book did not take it. What becomes of it is on the disk before anything else happens: the same sale under the number that is `free`, or why it is
 *  not in. Nothing at all: another page of this browser had it too, and has brought it in. */
async function notTaken(one: Kept, error: unknown, turns: number): Promise<{ kept: Kept; free?: TakenNumber[] } | undefined> {
  try {
    const key = keyOf(one), there = (await tillStorage.pending()).find(each => each.idempotencyKey === key)
    if (!there) return undefined
    const more = turns < TURNS, theirs = more ? numbersApart(one.step, there.step) : []
    // That other page found it a number already, and may have sent it so: it goes as it lies there.
    if (theirs.length) return { kept: { ...there, why: undefined }, free: theirs }
    const free = more && error instanceof Taken ? error.free : undefined
    const kept = free ? { ...one, step: await renumbered(one.step, free) } : { ...there, why: error instanceof Error ? error.message : String(error) }
    await tillStorage.amend(sale(kept))
    return { kept, free }
  } catch { throw new Away('Could not store the till response') }
}
const sent = new WeakMap<Box, Set<string>>()
function publish(box: Box, one: Kept) {
  if (one.why || !one.scope || !belongs(one, box)) return
  const key = keyOf(one), ours = sent.get(box) ?? new Set<string>()
  if (ours.has(key)) return
  sent.set(box, ours)
  ours.add(key)
  // Never infer an ACK from a local snapshot. Even a fully visible sale is replayed
  // under its original ID to retrieve the receipt lost on the previous connection.
  const step = isIn(box, one.step) ? [] : structuredClone(one.step)
  // Counted apart from the times there was no connection.
  let turns = 0
  box.publish(step, async () => {
    if (!belongs(one, box) || !box.source.writeTill) throw new Error('Wrong till or operator')
    let receipt: TillReceipt
    try {
      receipt = await box.source.writeTill(one.scope!, one.step)
      checkReceipt(one, receipt)
    }
    catch (error) {
      if (error instanceof Away) throw error
      const next = await notTaken(one, error, turns)
      mine = next ? mine.map(each => keyOf(each) === key ? next.kept : each) : mine.filter(each => keyOf(each) !== key)
      if (next?.free) {
        turns++
        for (const { of, item } of next.free) { const had = of === 'order' && one.step.find(each => each.of === of && each.item === item)?.now as Order | undefined; if (had && !were.has(item)) were.set(item, had.number) }
        for (const { of, number } of next.free) if (of === 'order') countFrom(box, number)
        one = next.kept
        notify()
        // The box gives its own copy the same number and calls again.
        throw new Taken('', next.free)
      }
      ours.delete(key)
      notify()
      if (!next) return
      // Not `Taken` any more: the box would go on for ever.
      throw error instanceof Taken ? new Error(error.message) : error
    }
    try { await queue.markSynced(key, receipt) }
    catch { throw new Away('Could not store the till receipt') }
    mine = mine.filter(each => keyOf(each) !== key)
    ours.delete(key)
    notify()
    if (receipt.asked) throw new Asked(receipt.asked.words, receipt.asked.deed)
  })
}

/** Sent while the page waits. Nothing is kept or printed yet, so another number is taken without a word. */
async function online(box: Box, scope: TillId, step: Change[]) {
  for (let went = step, turns = 0; ; turns++) {
    try { return { receipt: await box.source.writeTill!(scope, went), went } }
    catch (error) {
      if (!(error instanceof Taken) || turns >= TURNS) throw error
      went = await renumbered(went, error.free)
      for (const { of, number } of error.free) if (of === 'order') countFrom(box, number)
    }
  }
}
const staging = new WeakSet<Box>()
/** Nothing escapes the draft before IndexedDB commits. A failed transaction
 * leaves the live basket, drawer, stock and navigation untouched. */
export async function checkout<T>(box: Box, run: (draft: Box) => T, mode: 'queue' | 'online' = 'queue'): Promise<T> {
  if (staging.has(box)) throw new Error('A till transaction is already being saved')
  if (box.still) throw new Error('The till is read-only')
  staging.add(box)
  const principal = box.me
  try {
    const draft = new Box({ read: async () => ({}), write: async () => {} }, Object.fromEntries(KINDS.map(kind => [kind, box.all(kind)])))
    draft.me = principal
    const step: Change[] = []
    draft.heed(changes => step.push(...changes), true)
    const result = run(draft)
    if (!step.length) return result
    if (!box.source.rules) {
      await box.source.write(step)
      box.hear(step)
      return result
    }
    const installationId = box.source.installationId, house = box.one('house', 'house')?.id
    if (!installationId || !house || !box.source.writeTill) throw new Error('Till storage is not connected')
    const first = step[0]!, order = first.of === 'order' ? first.now as Order : undefined
    const back = order?.back?.at(-1)
    const id = order?.state === 'confirmed' ? 'sale/' + first.item : back?.counter ? 'return/' + back.id : first.id
    const scope = { installationId, house, principal, id }
    const one = sale({ id, by: principal, at: Date.now(), step, scope })
    // Exclusive actions need the book's answer before the screen can proceed.
    if (mode === 'online') {
      const { receipt, went } = await online(box, scope, step)
      checkReceipt(one, receipt)
      if (receipt.asked) throw new Asked(receipt.asked.words, receipt.asked.deed)
      if (!belongs(one, box)) throw new Error('The till operator changed')
      box.hear(went)
      return result
    }
    const key = one.idempotencyKey
    loose.add(key)
    notify()
    try {
      if (!await tillStorage.append(one)) throw new Error('Sale already queued')
    } finally { loose.delete(key); notify() }
    if (!belongs(one, box)) throw new Error('The till operator changed')
    mine = [...mine.filter(each => keyOf(each) !== key), one]
    publish(box, one)
    notify()
    return result
  } finally { staging.delete(box) }
}
export const keepStep = checkout

/** Legacy, unscoped records stay on disk for manual recovery. Guessing their
 * installation from the current login could send them to the wrong business. */
export async function sendKept(box: Box) {
  const restored = await queue.pending()
  for (const one of restored) if (belongs(one, box) && !mine.some(each => keyOf(each) === keyOf(one))) mine = [...mine, one]
  for (const one of keptFor(box, mine)) publish(box, one)
  notify()
}
const named = (value: unknown, from: string, to: string, drawers: Map<string, string>): unknown => (Array.isArray(value) ? value.map((one) => named(one, from, to, drawers)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, key === 'by' && one === from ? to : key === 'drawer' && drawers.has(one as string) ? drawers.get(one as string) : named(one, from, to, drawers)])) : value)
/** A refused entry can be reassigned to the operator's new drawer only after that change is durable. */
export async function putIn(box: Box, id: string, drawer: Drawer | undefined) {
  const one = keptFor(box, mine).find(each => each.id === id)
  if (!one?.why) return
  const closed = new Map(one.step.flatMap(({ of, now }) => {
    const at = (now as Order | null)?.drawer
    return (of === 'order' || of === 'payment') && at && drawer && at !== drawer.id && box.one('drawer', at)?.closed !== undefined ? [[at, drawer.id] as const] : []
  }))
  const step = one.step.map(each => ({ ...each, was: named(each.was, one.by, box.me, closed) as Change['was'], now: named(each.now, one.by, box.me, closed) as Change['now'] }))
  const next = { ...one, why: undefined, step }
  await tillStorage.amend(sale(next))
  mine = mine.map(each => each === one ? next : each)
  publish(box, next)
  notify()
}
export async function throwAway(scope: TillId) {
  const one = mine.find(each => each.id === scope.id && each.scope?.installationId === scope.installationId
    && each.scope.house === scope.house && each.scope.principal === scope.principal)
  if (!one) return
  await queue.markSynced(keyOf(one))
  mine = mine.filter(each => each !== one)
  notify()
}
