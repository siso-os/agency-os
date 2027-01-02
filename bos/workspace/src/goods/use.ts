// origin: a partner's screen, taken over as code and set on the box.
// What the pages of the products share: the list as it stands now, how it was left, and whether this person may change it.
import { startTransition, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe, type Box } from '../base/box.ts'
import type { Row, Table } from '../base/model.ts'
import { go } from '../base/words.ts'
import { hasWorked, worked } from '../base/worked.ts'
import { useTurn } from './clock.ts'
import { readHashQuery, writeHashQuery } from '../base/url-state.ts'
import { hiddenSupplier, limitsOf, stopped } from '../roles/api.ts'
import type { SupplierAvailability } from '../supply/api.ts'
import { GOODS_URL_KEYS, filterRightsOf, parseGoodsQuery, firstThings, sanitizeSavedPicks, serializeGoodsPicks, thingsIn, thingsOf, type FilterRights, type Picks, type Sort, type Thing, type View } from './list.ts'

const availCache = new WeakMap<Box, { me: string; at: number; value: SupplierAvailability | undefined; pending?: Promise<void> }>()
/** Fetches anonymized supplier availability when the caller cannot see supplier records directly (`hiddenSupplier`). */
export function useSupplierAvailability(): SupplierAvailability | undefined {
  const box = useBox(), me = useMe(), roles = useAll('role'), now = useNow(600_000)
  const hideNames = useMemo(() => hiddenSupplier(limitsOf(box, me)), [box, me, roles])
  const [, bump] = useState(0)
  const fetchFn = box.source.supplierAvailability
  useEffect(() => {
    if (!hideNames || !fetchFn) return
    const cached = availCache.get(box)
    if (cached && cached.me === box.me && (cached.pending || now - cached.at < 300_000)) return
    const entry: { me: string; at: number; value: SupplierAvailability | undefined; pending?: Promise<void> } = { me: box.me, at: now, value: cached?.me === box.me ? cached.value : undefined }
    entry.pending = fetchFn().then((value) => {
      entry.value = value; entry.at = Date.now(); entry.pending = undefined; bump((n) => n + 1)
    }).catch(() => { entry.pending = undefined })
    availCache.set(box, entry)
  }, [box, box.me, hideNames, fetchFn, now])
  if (!hideNames) return undefined
  const cached = availCache.get(box)
  return cached?.me === box.me ? cached.value : undefined
}

export function useFilterRights(): FilterRights {
  const box = useBox(), me = useMe(), roles = useAll('role'), tables = useAll('table')
  return useMemo(() => filterRightsOf(box), [box, me, roles, tables])
}

/** Hydrates and syncs `/goods` and `/goods/prices` filters with the URL hash query so links can be shared. */
export function useGoodsUrlFilters(saved?: { hasSaved: boolean; filters: Record<string, string | string[]>; sort: { by: string; down?: boolean } | null; update: (next: Record<string, string | string[] | undefined>, nextSort?: { by: string; down?: boolean } | null) => void }) {
  const box = useBox(), rights = useFilterRights(), { words, view, picks, sort } = useLeft()
  const hydrated = useRef<string | null>(null), readySave = useRef(false)
  useEffect(() => {
    if (hydrated.current === box.me) return
    hydrated.current = box.me
    const uq = readHashQuery()
    const hasUrl = GOODS_URL_KEYS.some((k) => uq.has(k))
    if (hasUrl) {
      readySave.current = false
      const parsed = parseGoodsQuery(uq, rights)
      setLeft({ words: parsed.words, view: parsed.view, picks: parsed.picks })
      return
    }
    if (!saved?.hasSaved) { readySave.current = true; return }
    readySave.current = false
    setLeft({
      view: (typeof saved.filters.view === 'string' ? saved.filters.view : 'all') as View,
      picks: sanitizeSavedPicks(saved.filters, rights),
      sort: saved.sort ? { by: saved.sort.by, down: !!saved.sort.down } : null,
    })
  }, [box.me, saved?.hasSaved, rights.hideSuppliers, rights.hideCost])
  useEffect(() => {
    if (!readySave.current) { readySave.current = true; return }
    const serialized = serializeGoodsPicks(words, view, picks, rights)
    const { q: _, ...prefsOnly } = serialized
    const nextSort = sort ? { by: sort.by, ...(sort.down ? { down: true } : {}) } : null
    saved?.update(prefsOnly, nextSort)
    writeHashQuery(serialized)
  }, [words, view, picks, sort, rights.hideSuppliers, rights.hideCost])
  return rights
}

/** All that a product is made from, and when that is another. */
function useMakings() {
  const box = useBox(), rows = useAll('row'), tables = useAll('table'), house = useHouse(), trips = useAll('trip'), batches = useAll('batch'), hauls = useAll('haul')
  const supplies = useAll('supply'), pairs = useAll('pair'), buys = useAll('buy'), rates = useAll('rate'), roles = useAll('role'), people = useAll('person')
  const turn = useTurn(rows), now = useNow(600_000), availability = useSupplierAvailability()
  // The clock only says how old a supplier's list is: ten minutes are soon enough, and two pages that opened a moment apart read the same.
  const by = [box.me, rows, tables, house, trips, batches, hauls, supplies, pairs, buys, rates, roles, people, turn, Math.floor(now / 600_000), availability]
  return { box, by, rows, opts: { now, ...(availability ? { availability } : {}) } }
}
/** Every product, anew when something of it moves: a sale at the counter, a price, a batch, an import file, or a supplier list. */
export function useThings(): Thing[] {
  const { box, by, opts } = useMakings()
  return useMemo(() => worked(box, 'things', by, () => thingsOf(box, undefined, opts)), [box, ...by])
}
/** So many products are worked out before anybody notices. */
const AT_ONCE = 300
/** The same for a long list somebody only looks at. The first time `all` is no more than its first lines (`part`), and the rest is worked out behind them, a little at a time, so a finger is
 *  answered in between. When something moves later the list stays as it was until the new one is done. `calm`: nobody searches, sorts, picks or ticks; whoever does gets the whole list at once. */
export function useThingsSoon(calm: boolean, few = FEW): { all: Thing[]; part?: true } {
  const { box, by, rows, opts } = useMakings(), last = useRef<{ box: Box; me: string; all: Thing[] }>(undefined), [, done] = useState(0)
  const soon = calm && rows.length > AT_ONCE && !hasWorked(box, 'things', by)
  const way = useMemo(() => {
    if (!soon) return
    const made = new Map<string, Thing | undefined>(), { rows: sold, make: fresh } = thingsIn(box, undefined, opts)
    return { sold, make: (row: Row) => { if (!made.has(row.id)) made.set(row.id, fresh(row)); return made.get(row.id) } }
  }, [soon, box, ...by])
  const had = last.current?.box === box && last.current.me === box.me ? last.current.all : undefined, first = useMemo(() => (way && !had ? firstThings({ rows: way.sold, make: way.make }, few) : undefined), [way, !had, few])
  const all = useMemo(() => (way && (had || first) ? undefined : worked(box, 'things', by, () => (way ? way.sold.flatMap((row) => way.make(row) ?? []) : thingsOf(box, undefined, opts)))), [way, !had && !first, box, ...by])
  useEffect(() => {
    if (all) { last.current = { box, me: box.me, all }; return }
    if (!way) return
    let at = 0, stop: () => void
    const bite = () => { const till = performance.now() + 12; while (at < way.sold.length && performance.now() < till) way.make(way.sold[at++]!)
      if (at < way.sold.length) { stop = whenFree(bite); return }
      worked(box, 'things', by, () => way.sold.flatMap((row) => way.make(row) ?? [])); startTransition(() => done((n) => n + 1)) }
    stop = whenFree(bite); return () => stop()
  }, [way, all])
  return all ? { all } : had ? { all: had } : { all: first!, part: true }
}
/** Labels for these: they are printed table by table, so for those of the first one's. Said short when it is all of them. */
export function toLabels(some: readonly Thing[], all: readonly Thing[]) {
  const table = (some[0] ?? all[0])?.table.id, of = (list: readonly Thing[]) => list.filter((one) => one.table.id === table), ids = of(some).map((one) => one.id); if (!table) return
  go('print', 'labels', table, ids.length && ids.length < of(all).length ? ids.join(',') : undefined)
}
/** Whether this person may change a column of a row, or add a row; without a role they may. */
export function useMayChange(): (table: Table, row?: Row, field?: string) => boolean {
  const box = useBox(), me = useMe(); useAll('role')
  const limits = limitsOf(box, me)
  if (me.access === 'guest') return () => false
  return (table, row, field) => { const now: Row = { ...(row ?? { id: '', table: table.id, order: 0, by: me.id, at: 0, made: 0, values: {} }), values: { ...row?.values, ...(field ? { [field]: '\u0000' } : {}) } }; return !stopped(box, me, limits, 'row', row ?? null, now, () => true) }
}
/** Whether this person may change what columns a table has. */
export function useMayShape(): (table: Table) => boolean {
  const box = useBox(), me = useMe(); useAll('role')
  const limits = limitsOf(box, me)
  return (table) => me.access !== 'guest' && !stopped(box, me, limits, 'table', table, { ...table, fields: [...table.fields, { id: '\u0000', name: '', type: 'text' }] }, () => true)
}

// ---- how the list was left, for as long as the window is open, and the chosen columns for longer

export interface Left { words: string; view: View; picks: Picks; sort: Sort; ticked: ReadonlySet<string> }
const START: Left = { words: '', view: 'all', picks: {}, sort: null, ticked: new Set() }
const ears = new Set<() => void>(), hear = (run: () => void) => { ears.add(run); return () => { ears.delete(run) } }, tell = () => { for (const one of ears) one() }
let left = START
export const setLeft = (next: Partial<Left>) => { left = { ...left, ...next }; tell() }
export const useLeft = (): Left => useSyncExternalStore(hear, () => left)

const keyOf = (box: Box, of: string) => `ws-goods-${of} ${box.one('house', 'house')?.name} ${box.me}`, had = new Map<string, unknown>()
function read<T>(key: string): T | undefined { if (!had.has(key)) { try { had.set(key, JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined) } catch { had.set(key, undefined) } } return had.get(key) as T | undefined }
/** Something this person chose, kept on this device. */
export function useKeep<T>(of: string): [T | undefined, (next: T | undefined) => void] {
  const box = useBox(), key = keyOf(box, of), now = useSyncExternalStore(hear, () => read<T>(key))
  return [now, (next) => { had.set(key, next); try { if (next === undefined) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(next)) } catch { /* it holds until the page is closed */ } tell() }]
}

/** How much room a part has, in whole pixels; nothing before it stands there. */
export function useRoom<T extends HTMLElement = HTMLDivElement>() {
  const at = useRef<T>(null), [room, setRoom] = useState(0)
  useEffect(() => {
    const box = at.current; if (!box) return
    const look = () => setRoom(Math.floor(box.clientWidth)); look()
    if (typeof ResizeObserver === 'undefined') return
    const seen = new ResizeObserver(look); seen.observe(box); return () => seen.disconnect()
  }, [])
  return [at, room] as const
}
const places = new Map<string, number>()
/** How far down somebody was in a list, so the way back from one of its lines leads to that line. */
export const downTo = (key: string) => places.get(key) ?? 0
export function useDown<T extends HTMLElement = HTMLDivElement>(key: string) {
  const at = useRef<T>(null)
  useEffect(() => {
    const box = at.current; if (!box) return
    box.scrollTop = downTo(key); const keep = () => { places.set(key, box.scrollTop) }
    box.addEventListener('scroll', keep, { passive: true }); return () => box.removeEventListener('scroll', keep)
  }, [key])
  return at
}
/** Rows of one height: only those in sight are drawn, and a few around them. */
export function useWindow(many: number, high: number, key: unknown) {
  const at = useRef<HTMLDivElement>(null), [top, setTop] = useState(0), [tall, setTall] = useState(800)
  useEffect(() => {
    const box = at.current; if (!box) return
    const look = () => setTall(box.clientHeight || 800); look()
    if (typeof ResizeObserver === 'undefined') return
    const seen = new ResizeObserver(look); seen.observe(box); return () => seen.disconnect()
  }, [])
  useEffect(() => { at.current?.scrollTo?.({ top: 0 }); setTop(0) }, [key])
  return { at, from: Math.max(0, Math.floor(top / high) - 4), to: Math.min(many, Math.ceil((top + tall) / high) + 4), onScroll: (event: { currentTarget: { scrollTop: number } }) => setTop(event.currentTarget.scrollTop) }
}
const STEP = 80
/** On a phone: what is in sight and a little more. */
export const FEW = 14
const whenFree = (run: () => void) => { if (typeof requestIdleCallback !== 'function') { const wait = setTimeout(run, 60); return () => clearTimeout(wait) } const wait = requestIdleCallback(run, { timeout: 1_000 }); return () => cancelIdleCallback(wait) }
/** A long list is drawn as far as somebody looks: `end` is the row that asks for more. */
export function useMore<T extends HTMLElement = HTMLTableRowElement>(many: number, key: unknown, /** So many stand there at once. */ first = 0, /** Drawn first. The rest of a step follows in bites of this, while nothing else happens, so a finger is answered in between. */ few = STEP) {
  const [want, setWant] = useState(STEP + first), [to, setTo] = useState(few + first), end = useRef<T>(null), was = useRef(key)
  useEffect(() => { if (was.current !== key) { was.current = key; setWant(STEP); setTo(few) } }, [key, few])
  useEffect(() => (to < Math.min(want, many) ? whenFree(() => startTransition(() => setTo((n) => n + few))) : undefined), [to, want, many, few])
  useEffect(() => {
    const mark = end.current; if (!mark || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver((all) => { if (all.some((one) => one.isIntersecting)) { setTo((n) => n + few); setWant((n) => (to >= n ? n + STEP : n)) } }, { rootMargin: '600px' })
    seen.observe(mark); return () => seen.disconnect()
  }, [to, many, few])
  return { to: typeof IntersectionObserver === 'undefined' ? many : to, end }
}
/** Something said for a moment beside a button: "Copied". */
export function useMoment(): [string, (say: string) => void] {
  const [now, setNow] = useState('')
  useEffect(() => { if (!now) return; const over = setTimeout(() => setNow(''), 2500); return () => clearTimeout(over) }, [now])
  return [now, setNow]
}
/** The box somebody asked for has the cursor. */
export function useCursor<T extends HTMLElement>(on: unknown) { const at = useRef<T>(null); useEffect(() => { if (on) { at.current?.focus(); at.current?.scrollIntoView?.({ block: 'nearest' }) } }, [on]); return at }
/** Lets go of a file made here for the browser to keep: it has it by the next frame. */
export const free = (href: string) => requestAnimationFrame(() => URL.revokeObjectURL(href))
