// origin: a partner's screen, taken over as code and set on the box.
// What the pages of the products share: the list as it stands now, how it was left, and whether this person may change it.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe, type Box } from '../base/box.ts'
import type { Row, Table } from '../base/model.ts'
import { go } from '../base/words.ts'
import { useTurn } from './clock.ts'
import { readHashQuery, writeHashQuery } from '../base/url-state.ts'
import { hiddenSupplier, limitsOf, stopped } from '../roles/api.ts'
import type { SupplierAvailability } from '../supply/api.ts'
import { GOODS_URL_KEYS, filterRightsOf, parseGoodsQuery, sanitizeSavedPicks, serializeGoodsPicks, thingsOf, type FilterRights, type Picks, type Sort, type Thing, type View } from './list.ts'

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
export function useGoodsUrlFilters(
  saved?: { hasSaved: boolean; filters: Record<string, string | string[]>; sort: { by: string; down?: boolean } | null; update: (next: Record<string, string | string[] | undefined>, nextSort?: { by: string; down?: boolean } | null) => void },
  extra?: { check?: 'no_cost' | 'under_cost' | ''; onCheck?: (next: 'no_cost' | 'under_cost' | '') => void },
) {
  const box = useBox(), rights = useFilterRights(), { words, view, picks, sort } = useLeft()
  const hydrated = useRef<string | null>(null), readySave = useRef(false)
  useEffect(() => {
    if (hydrated.current === box.me) return
    hydrated.current = box.me
    const uq = readHashQuery()
    const uCheck = uq.get('check')
    if (uCheck === 'no_cost' || uCheck === 'under_cost') extra?.onCheck?.(uCheck)
    const hasUrl = GOODS_URL_KEYS.some((k) => uq.has(k)) || uq.has('check')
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
    writeHashQuery({ ...serialized, ...(extra?.check ? { check: extra.check } : {}) })
  }, [words, view, picks, sort, rights.hideSuppliers, rights.hideCost, extra?.check])
  return rights
}

/** Every product, anew when something of it moves: a sale at the counter, a price, a batch, an import file, or a supplier list. */
export function useThings(): Thing[] {
  const box = useBox(), rows = useAll('row'), tables = useAll('table'), house = useHouse(), trips = useAll('trip'), batches = useAll('batch'), hauls = useAll('haul')
  const supplies = useAll('supply'), pairs = useAll('pair'), buys = useAll('buy'), rates = useAll('rate'), roles = useAll('role'), people = useAll('person')
  const turn = useTurn(rows), now = useNow(600_000), availability = useSupplierAvailability()
  return useMemo(() => thingsOf(box, undefined, { now, ...(availability ? { availability } : {}) }), [box, rows, tables, house, trips, batches, hauls, supplies, pairs, buys, rates, roles, people, turn, now, availability])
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
/** A long list is drawn as far as somebody looks: `end` is the row that asks for more. */
export function useMore<T extends HTMLElement = HTMLTableRowElement>(many: number, key: unknown, /** So many stand there at once. */ first = 0) {
  const [to, setTo] = useState(STEP + first), end = useRef<T>(null), was = useRef(key)
  useEffect(() => { if (was.current !== key) { was.current = key; setTo(STEP) } }, [key])
  useEffect(() => {
    const mark = end.current; if (!mark || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver((all) => { if (all.some((one) => one.isIntersecting)) setTo((n) => n + STEP) }, { rootMargin: '600px' })
    seen.observe(mark); return () => seen.disconnect()
  }, [to, many])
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
