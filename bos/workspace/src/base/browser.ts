// origin: siso build. A workspace kept in this browser: it stays when the page closes, and two tabs of it see each other's edits.
import { Asked, type Change, type Gate, type Held, type House, type Kind, type Row, type Source, type Table } from './model.ts'
import { limitIn, owers } from './credit.ts'
import { onto } from './merge.ts'
import type { Box } from './box.ts'
import { lean } from '../tables/past.ts'
import { thin } from '../then/stretch.ts'
import type { World } from './line.ts'
import { leaves, watched } from '../people/watched.ts'

const asked = <T,>(ask: IDBRequest<T>) => new Promise<T>((done, fail) => { ask.onsuccess = () => done(ask.result); ask.onerror = () => fail(ask.error) })
const ended = (work: IDBTransaction) => new Promise<void>((done, fail) => { work.oncomplete = () => done(); work.onerror = () => fail(work.error); work.onabort = () => fail(work.error) })

/** How many edits of rows a browser keeps, and how large a step may be to be kept one by one: a file brought in has no history yet, nor
 *  has a workspace that has just begun. */
const PAST = 30_000, STEP = 200
const pastOf = (kept: Change[]) => { if (kept.some((one) => one.of === 'house' && !one.was)) return []; const rows = kept.filter((one) => one.of === 'row' && one.now), made = rows.filter((one) => !one.was).length; return [...rows.filter((one) => one.was || made < STEP).map(lean), ...thin(kept)] }
const told = (one: Change) => (one.of === 'row' ? lean(one) : one)
/** What has to be read to know whether somebody has to say yes first. A sentence that looks at a row's fields may follow a link to another. */
const LOOKS: Kind[] = ['person', 'table', 'house', 'deed', 'job', 'bill', 'leave']
let yes: Promise<typeof import('../yes/hold.ts')> | undefined, right: Promise<typeof import('../people/refused.ts')> | undefined
/** A new version went up while this page stood open and took the old pieces away: the edit is not kept, and the words say what to do. */
const gone = (forget: () => void) => (error: unknown): never => { forget(); throw new Error('A newer version of this page is there. Load it again, then do this once more.', { cause: error }) }
/** Who may do what is asked with the first edit, not with the first page: it comes right after it (`follow`). */
const rights = () => (right ??= import('../people/refused.ts').catch(gone(() => { right = undefined })))
/** Whether an edit needs a yes first. */
const holding = () => (yes ??= import('../yes/hold.ts').catch(gone(() => { yes = undefined })))
/** Both come right after the page, so an edit made much later does not have to ask for a piece that is gone by then. */
const fetched = () => {
  const warm = () => { void rights().catch(() => undefined); void holding().catch(() => undefined) }
  if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) setTimeout(warm, 2_000)
  else warm()
}
/** Two customers put together: that may need a yes though nobody wrote a sentence for it (`yes/gate.ts`). */
const joins = (changes: Change[]) => changes.some((one) => one.of === 'row' && !!(one.now as Row | null)?.joined)
/** Somebody who may owe only so much could owe more by it: that may need a yes too, and what they owe has to be read for it. */
const OWED: Kind[] = ['order', 'bill', 'payment', 'row']
async function owes(changes: Change[], get: (key: string) => unknown): Promise<boolean> { for (const id of owers(changes)) { const row = (await get(`row/${id}`)) as Row | undefined; if (row && limitIn((await get(`table/${row.table}`)) as Table | undefined, row) !== undefined) return true } return false }
/** Words on their way out of a house that looks at them first may need a yes as well. */
const cares = async (changes: Change[], get: (key: string) => unknown): Promise<boolean> => leaves(changes) && !!((await get('house/house')) as House | undefined)?.guard?.on
const heeds = (gates: Gate[], owe: boolean, looks = false): Kind[] => [...new Set<Kind>(['gate', ...(looks ? (['guard', 'thread', 'turn'] as const) : []), ...LOOKS, ...(owe ? OWED : []), ...(gates.some((one) => one.tests?.length) ? (['row'] as const) : [])])]
export function browserSource(name: string): Source & { clear(): Promise<void> } {
  let base: Promise<IDBDatabase> | null = null, unkept: unknown
  const open = () => (base ??= new Promise((done, fail) => {
    const ask = indexedDB.open(name, 2)
    ask.onupgradeneeded = ({ oldVersion }) => { if (oldVersion < 1) { ask.result.createObjectStore('items'); ask.result.createObjectStore('files') } ask.result.createObjectStore('steps', { autoIncrement: true }).createIndex('item', 'item') }
    ask.onsuccess = () => { ask.result.onversionchange = () => { ask.result.close(); base = null }; done(ask.result) }
    // Refused once (a private window, a full disk) is not refused for good: the next edit asks again.
    ask.onerror = () => { base = null; fail(new Error('This browser would not open its storage')) }
  }))
  const air = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name)
  const everyOf = (kind: string) => IDBKeyRange.bound(`${kind}/`, `${kind}/\uffff`), heldOf = async (items: IDBObjectStore, kinds: Kind[]) => worldOf(Object.fromEntries(await Promise.all(kinds.map(async (of) => [of, await asked(items.getAll(everyOf(of)))]))) as Held)
  let hears: ((changes: Change[]) => void) | undefined
  return {
    installationId: name,
    async read() {
      const items = (await open()).transaction('items').objectStore('items'), [keys, values] = await Promise.all([asked(items.getAllKeys()), asked(items.getAll())]), held: Record<string, unknown[]> = {}
      keys.forEach((key, i) => (held[String(key).split('/')[0]!] ??= []).push(values[i]))
      return held as Held
    },
    // Nothing is there to lay it over, so it goes in as it is, a handful at a time, while the page is drawn. What is read or written next stands behind it by itself:
    // the storage takes one at a time, in the order they were asked for.
    async begin(changes, steps) {
      const work = (await open()).transaction(['items', 'steps'], 'readwrite'), items = work.objectStore('items'), past = work.objectStore('steps')
      const fill = async () => {
        for (const [all, put] of [[changes, ({ of, item, now }: Change) => items.put(now, `${of}/${item}`)], [steps, (one: Change) => past.add(told(one))]] as const) for (let at = 0; at < all.length; at += 100) await asked(all.slice(at, at + 100).map(put).at(-1)!)
      }
      void Promise.all([ended(work), fill()]).catch((error: unknown) => { unkept = error })
    },
    async write(changes) {
      if (unkept) throw new Error('This browser would not keep it')
      const gates = (await asked((await open()).transaction('items').objectStore('items').getAll(everyOf('gate')))) as Gate[], owe = await owes(changes, async (key) => asked((await open()).transaction('items').objectStore('items').get(key))), looks = await cares(changes, async (key) => asked((await open()).transaction('items').objectStore('items').get(key))), holds = gates.length || owe || looks || joins(changes) ? await holding() : undefined, wants = watched(changes), asks = wants ? await rights() : undefined
      const work = (await open()).transaction(['items', 'steps'], 'readwrite'), items = work.objectStore('items')
      const kept: Change[] = [], here = new Map<string, Change['now']>(), finished = ended(work)
      for (const change of changes) {
        const key = `${change.of}/${change.item}`, was = here.has(key) ? here.get(key)! : ((await asked(items.get(key))) as Change['now'] | undefined) ?? null, now = onto(change.was, change.now, was)
        here.set(key, now); kept.push({ ...change, was, now })
      }
      if (wants && asks) {
        // Read in the same breath as it is written: what another window did a moment ago counts.
        const world = await heldOf(items, wants), said = asks.again(world, kept) ?? asks.refused(world, kept)
        if (said) { finished.catch(() => undefined); work.abort(); throw typeof said === 'string' ? new Error(said) : said }
      }
      // What needs a yes first is not made: what is kept in its place is that it was asked.
      const waits = holds && kept[0] ? holds.hold(await heldOf(items, heeds(gates, owe, looks)), kept[0].by, kept, holds.yesIn(kept), Date.now(), true) : null
      if (waits) {
        for (const { of, item, now } of waits.keep) items.put(now, `${of}/${item}`)
        await finished; air?.postMessage(waits.keep); hears?.(waits.keep)
        throw new Asked(waits.words, waits.deed)
      }
      for (const [key, now] of here) if (now) items.put(now, key); else items.delete(key)
      const past = work.objectStore('steps'), told = pastOf(kept)
      for (const one of told) past.add(one)
      // The oldest go when it grows past what a browser should hold for one page.
      if (told.length) { const many = past.count(); many.onsuccess = () => { let over = many.result - PAST; if (over <= 0) return; const walk = past.openKeyCursor(); walk.onsuccess = () => { const at = walk.result; if (at && over-- > 0) { past.delete(at.primaryKey); at.continue() } } } }
      await finished
      air?.postMessage(kept)
    },
    follow(hear) { hears = hear; fetched(); const run = (event: MessageEvent<Change[]>) => hear(event.data); air?.addEventListener('message', run); return () => { hears = undefined; air?.removeEventListener('message', run) } },
    async keepFile(id, file) { const work = (await open()).transaction('files', 'readwrite'); work.objectStore('files').put(file, id); await ended(work) },
    async openFile(id) { return (await asked((await open()).transaction('files').objectStore('files').get(id))) ?? null },
    async steps(row) { return (await asked((await open()).transaction('steps').objectStore('steps').index('item').getAll(row))) as Change[] },
    async byHand() { const now = Date.now(), log = (await asked((await open()).transaction('steps').objectStore('steps').getAll())) as Change[], { handWork, WEEK } = await import('../rules/hand.ts'); return handWork(worldOf(await this.read()) as Box, log.filter((one) => one.at > now - WEEK && one.at <= now)) },
    async stretch(from, until) { const log = (await asked((await open()).transaction('steps').objectStore('steps').getAll())) as Change[]; return (await import('../then/local.ts')).localStretch(await this.read(), log, from, until) },
    async keepSteps(changes) { const work = (await open()).transaction('steps', 'readwrite'); for (const one of changes) work.objectStore('steps').add(told(one)); await ended(work) },
    async clear() { const work = (await open()).transaction(['items', 'files', 'steps'], 'readwrite'); work.objectStore('steps').clear(); work.objectStore('items').clear(); work.objectStore('files').clear(); await ended(work) },
  }
}
/** Lists as something to ask (people/line.ts). */
export const worldOf = (held: Held): World => ({ all: ((of: Kind) => held[of] ?? []) as World['all'], one: ((of: Kind, id: string) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id)) as World['one'] })
/** Kept nowhere: for a test, or a look around. */
export function memorySource(held: Held = {}): Source {
  const files = new Map<string, Blob>(), items = new Map<string, { of: Kind; now: unknown }>()
  let past: Change[] = [], hears: ((changes: Change[]) => void) | undefined
  for (const [of, list] of Object.entries(held)) for (const now of list ?? []) items.set(`${of}/${now.id}`, { of: of as Kind, now })
  return {
    async read() { const out: Record<string, unknown[]> = {}; for (const { of, now } of items.values()) (out[of] ??= []).push(now); return out as Held },
    async write(changes) {
      // Fetched first: from reading what is there to writing it nothing may wait, or a second writer loses the first one's words.
      const gated = [...items.keys()].some((key) => key.startsWith('gate/')), holds = gated || joins(changes) || (await cares(changes, (key) => items.get(key)?.now)) || (await owes(changes, (key) => items.get(key)?.now)) ? await holding() : undefined, asks = watched(changes) ? await rights() : undefined
      const here = new Map<string, Change['now']>(), kept = changes.map((change) => { const key = `${change.of}/${change.item}`, was = here.has(key) ? here.get(key)! : ((items.get(key)?.now as Change['now']) ?? null), now = onto(change.was, change.now, was); here.set(key, now); return { ...change, was, now } })
      if (asks || holds) {
        const held: Record<string, unknown[]> = {}; for (const { of, now } of items.values()) (held[of] ??= []).push(now)
        const world = worldOf(held as Held), why = asks?.again(world, kept) ?? asks?.refused(world, kept) ?? null, waits = !why && kept[0] ? holds?.hold(world, kept[0].by, kept, holds.yesIn(kept), Date.now(), true) : null
        if (why) throw typeof why === 'string' ? new Error(why) : why
        if (waits) { for (const { of, item, now } of waits.keep) items.set(`${of}/${item}`, { of, now }); hears?.(waits.keep); throw new Asked(waits.words, waits.deed) }
      }
      for (const { of, item, now } of kept) if (now) items.set(`${of}/${item}`, { of, now }); else items.delete(`${of}/${item}`)
      past = [...past, ...pastOf(kept)].slice(-PAST)
    },
    follow(hear) { hears = hear; fetched(); return () => { hears = undefined } },
    async steps(row) { return past.filter((one) => one.item === row) },
    async byHand() { const now = Date.now(), { handWork, WEEK } = await import('../rules/hand.ts'); return handWork(worldOf(await this.read()) as Box, past.filter((one) => one.at > now - WEEK && one.at <= now)) },
    async stretch(from, until) { return (await import('../then/local.ts')).localStretch(await this.read(), past, from, until) },
    async keepSteps(changes) { past = [...changes.map(told), ...past] },
    async keepFile(id, file) { files.set(id, file) },
    async openFile(id) { return files.get(id) ?? null },
  }
}
