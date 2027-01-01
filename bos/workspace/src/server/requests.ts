// A module describes an exact signed-in request. It never gets the live Box, the store, the session or a write function.
import type { Box } from '../base/box.ts'
import type { Kind, Kinds, Pair, Person, Role, Row, Supply, Table } from '../base/model.ts'
import { workOf, type Work } from '../supply/work.ts'
import type { ModuleReply, ModuleRequest, ScopedFiles, ScopedSecrets, ServerHere } from '../base/server-kind.ts'
import type { ScopedKv } from '../own/sdk.ts'
import { gatheredRequests } from '../server-kinds.ts'
import { pagesOf } from '../customers/join.ts'
import { isIn } from '../trade/mine.ts'
import type { Latch } from './latch.ts'
import type { Seal } from './seal.ts'
import type { Keep } from './sql.ts'
import { asSeen, sees } from './sight.ts'
import { veiled } from './veil.ts'

export function requestsOf(requests = gatheredRequests()) {
  const byName = new Map<string, ModuleRequest>()
  for (const request of requests) {
    const name = `${request.method} ${request.path}`
    if (byName.has(name)) throw new Error(`Duplicate module request: ${name}`)
    byName.set(name, Object.freeze({ ...request }))
  }
  return (method: string, path: string) => byName.get(`${method} ${path}`)
}

/** The runtime default matters even when a module was shipped without a type check. */
export function mayRequest(request: ModuleRequest, me: Person | undefined): boolean {
  if (!me || me.left || me.access === 'guest' || (request.method !== 'GET' && request.method !== 'POST')) return false
  if ('customerPage' in request && (request.method !== 'POST' || request.who !== 'person')) return false
  switch (request.who) {
    case 'owner': return !me.agent && me.access === 'owner'
    case 'person': return !me.agent
    case 'agent': return !!me.agent && !me.off
    default: return false
  }
}

/** Only pay for kinds a request actually reads. Even nested values are detached from the live records.
 *  What it read stands until it next waits: until then nothing changes and nobody's rights do. A sheet weighed against five hundred products read all that
 *  ever came and went anew for each of them, and the whole shop stood still for minutes. */
export function recordsFor(box: ServerHere, who: string, shut: boolean): ServerHere {
  const read = new Map<string, unknown>()
  function once<T>(key: string, look: () => T): T {
    if (read.has(key)) return read.get(key) as T
    if (!read.size) queueMicrotask(() => read.clear())
    const found = look(); read.set(key, found); return found
  }
  const show = <K extends Kind>(of: K, item: Kinds[K] | undefined): Kinds[K] | undefined => !item || of === 'past' ? undefined : once(`${of}/${(item as { id: string }).id}`, () => {
    if (!sees(box, who, of, item)) return
    const shown = asSeen(box, who, of, item)
    return structuredClone(shut ? veiled(of, shown, shown) ?? undefined : shown)
  })
  return {
    one: (of, id) => show(of, box.one(of, id)),
    all: <K extends Kind>(of: K) => once(`${of}/`, () => box.all(of).flatMap((item): Kinds[K][] => { const seen = show(of, item); return seen ? [seen] : [] })),
  }
}

interface CachedSupplyView {
  dataGen: number | undefined
  house: Kinds['house'] | undefined
  people: readonly Person[]
  roles: readonly Role[]
  tables: readonly Table[]
  rows: readonly Row[]
  supplies: readonly Supply[]
  pairs: readonly Pair[]
  seenHouse: Kinds['house'] | undefined
  seenTables: Table[]
  seenRows: Row[]
  seenSupplies: Supply[]
  seenPairs: Pair[]
  seenRowById: Map<string, Row>
  seenSupplyById: Map<string, Supply>
  seenTableById: Map<string, Table>
  seenPairByRaw: Map<Pair, Pair | null>
  seenPairById: Map<string, Pair>
  reader: Box
}
const supplyViews = new WeakMap<ServerHere, Map<string, CachedSupplyView>>()
const sameRefs = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((one, i) => one === b[i])

/** Per-caller cached view for supplier matching so repeat match POSTs avoid re-cloning the whole catalogue and reuse incremental workOf state. */
export function supplierWorkFor(box: ServerHere, who: string, shut: boolean, now: number, dataGen?: number): Work {
  const key = `${who}:${shut ? 1 : 0}`
  let byCaller = supplyViews.get(box)
  if (!byCaller) supplyViews.set(box, byCaller = new Map())
  const show = <K extends Kind>(of: K, item: Kinds[K] | undefined): Kinds[K] | undefined => {
    if (!item || of === 'past' || !sees(box, who, of, item)) return undefined
    const shown = asSeen(box, who, of, item)
    return structuredClone(shut ? veiled(of, shown, shown) ?? undefined : shown)
  }
  const prev = byCaller.get(key)
  if (prev && dataGen !== undefined && prev.dataGen === dataGen) {
    const pairs = box.all('pair')
    if (!sameRefs(prev.pairs, pairs)) {
      const nextRawMap = new Map<Pair, Pair | null>(), nextById = new Map<string, Pair>(), nextPairs: Pair[] = []
      for (const pair of pairs) {
        let seen = prev.seenPairByRaw.get(pair)
        if (seen === undefined) seen = show('pair', pair) ?? null
        nextRawMap.set(pair, seen)
        if (seen) { nextPairs.push(seen); nextById.set(seen.id, seen) }
      }
      prev.pairs = pairs; prev.seenPairs = nextPairs; prev.seenPairByRaw = nextRawMap; prev.seenPairById = nextById
    }
    return workOf(prev.reader, now)
  }
  const house = box.one('house', 'house'), people = box.all('person'), roles = box.all('role'), tables = box.all('table'), rows = box.all('row'), supplies = box.all('supply'), pairs = box.all('pair')
  const accessChanged = !prev || prev.house !== house || !sameRefs(prev.people, people) || !sameRefs(prev.roles, roles)
  if (prev && !accessChanged && sameRefs(prev.tables, tables) && sameRefs(prev.rows, rows) && sameRefs(prev.supplies, supplies)) {
    prev.dataGen = dataGen
    if (!sameRefs(prev.pairs, pairs)) {
      const nextRawMap = new Map<Pair, Pair | null>(), nextById = new Map<string, Pair>(), nextPairs: Pair[] = []
      for (const pair of pairs) {
        let seen = prev.seenPairByRaw.get(pair)
        if (seen === undefined) seen = show('pair', pair) ?? null
        nextRawMap.set(pair, seen)
        if (seen) { nextPairs.push(seen); nextById.set(seen.id, seen) }
      }
      prev.pairs = pairs; prev.seenPairs = nextPairs; prev.seenPairByRaw = nextRawMap; prev.seenPairById = nextById
    }
    return workOf(prev.reader, now)
  }
  const seenHouse = accessChanged || !prev ? show('house', house) : prev.seenHouse
  const seenTables = accessChanged || !prev || !sameRefs(prev.tables, tables) ? tables.flatMap((one) => { const s = show('table', one); return s ? [s] : [] }) : prev.seenTables
  const seenRows = accessChanged || !prev || !sameRefs(prev.rows, rows) ? rows.flatMap((one) => { const s = show('row', one); return s ? [s] : [] }) : prev.seenRows
  const seenSupplies = accessChanged || !prev || !sameRefs(prev.supplies, supplies) ? supplies.flatMap((one) => { const s = show('supply', one); return s ? [s] : [] }) : prev.seenSupplies
  const nextRawMap = new Map<Pair, Pair | null>(), seenPairs: Pair[] = [], seenPairById = new Map<string, Pair>()
  for (const pair of pairs) {
    const seen = show('pair', pair) ?? null
    nextRawMap.set(pair, seen)
    if (seen) { seenPairs.push(seen); seenPairById.set(seen.id, seen) }
  }
  const state: CachedSupplyView = {
    dataGen,
    house, people, roles, tables, rows, supplies, pairs,
    seenHouse, seenTables, seenRows, seenSupplies, seenPairs,
    seenTableById: new Map(seenTables.map((one) => [one.id, one])),
    seenRowById: new Map(seenRows.map((one) => [one.id, one])),
    seenSupplyById: new Map(seenSupplies.map((one) => [one.id, one])),
    seenPairByRaw: nextRawMap, seenPairById,
    reader: prev?.reader ?? (null as unknown as Box),
  }
  if (!prev) {
    state.reader = {
      one: (of: Kind, id: string) => {
        if (of === 'house') return id === 'house' ? state.seenHouse : undefined
        if (of === 'table') return state.seenTableById.get(id)
        if (of === 'row') return state.seenRowById.get(id)
        if (of === 'supply') return state.seenSupplyById.get(id)
        if (of === 'pair') return state.seenPairById.get(id)
        return undefined
      },
      all: (of: Kind) => {
        if (of === 'house') return state.seenHouse ? [state.seenHouse] : []
        if (of === 'table') return state.seenTables
        if (of === 'row') return state.seenRows
        if (of === 'supply') return state.seenSupplies
        if (of === 'pair') return state.seenPairs
        return []
      },
    } as unknown as Box
  } else {
    // Rebind the reader closure to the refreshed snapshot by updating state in place.
    Object.assign(prev, state, { reader: prev.reader })
    return workOf(prev.reader, now)
  }
  byCaller.set(key, state)
  return workOf(state.reader, now)
}

const safeKey = (prefix: string, key: string) => {
  if (!key || key.startsWith('/') || key.includes('..') || key.includes('\0')) throw new Error('Invalid key')
  return prefix + key
}

export function scopedSecrets(prefix: string, keep: Pick<Keep, 'secrets'>, seal: Seal): ScopedSecrets {
  return {
    get ready() { return seal.ready },
    async get(key) {
      const name = safeKey(prefix, key)
      const raw = await keep.secrets.get(name)
      return raw ? await seal.open(name, raw) : null
    },
    async put(key, value) {
      const name = safeKey(prefix, key)
      await keep.secrets.put(name, await seal.shut(name, value))
    },
  }
}

export function scopedFiles(prefix: string, keep: Pick<Keep, 'file' | 'putFile'>): ScopedFiles {
  return {
    get: (key) => keep.file(safeKey(prefix, key)),
    put: (key, file) => keep.putFile(safeKey(prefix, key), file),
  }
}

export function scopedKv(prefix: string, secrets: Pick<Keep['secrets'], 'get' | 'put'>): ScopedKv {
  return {
    get: (key) => secrets.get(safeKey(prefix, key)),
    put: (key, value) => secrets.put(safeKey(prefix, key), value),
  }
}

export function ownRecord(box: ServerHere, who: string, allowed: Kind) {
  return <K extends Kind>(of: K, id: string): Kinds[K] | undefined => {
    if (of !== allowed) return undefined
    const item = box.one(of, id)
    return item && sees(box, who, of, item) ? structuredClone(item) : undefined
  }
}

/** A link to a customer's page hands over all of it: every order, bill and old debt, also of the pages that were joined to theirs. So only somebody who sees each of them may give one out. */
export function seesTheirPage(box: ServerHere, who: string, row: string): boolean {
  const pages = pagesOf(box, row)
  const all = (of: 'order' | 'bill' | 'openingDebt') => box.all(of).every((one) => !one.row || !pages.has(one.row) || sees(box, who, of, one))
  return all('order') && all('bill') && all('openingDebt')
}
export const notAll = (say: (en: string, vi: string) => string, No: new (status: number, message: string) => Error) =>
  new No(403, say('You do not see everything that is on their page.', 'Bạn không xem được mọi thứ trên trang của họ.'))

// A customer link discloses their entire page. Only this guard can operate the latch, never a module handler.
export async function customerPage(action: 'in' | 'shut' | 'link', box: ServerHere, latch: Latch, who: string, row: string, origin: string,
  say: (en: string, vi: string) => string, gone: () => Error, No: new (status: number, message: string) => Error, person?: string): Promise<ModuleReply> {
  const buyer = box.one('buyer', row), record = box.one('row', row)
  if (!buyer || !record || !sees(box, who, 'buyer', buyer) || !sees(box, who, 'row', record)) throw gone()
  if (!seesTheirPage(box, who, row)) throw notAll(say, No)
  if (action === 'in') return { value: { in: latch.inside(row) } }
  if (action === 'shut') { await latch.shut(row); return { value: {} } }
  if (action !== 'link') throw gone()
  if (!isIn(box, row)) throw new No(409, say('Their page is not open.', 'Trang của họ chưa mở.'))
  if (person !== undefined && !buyer.people?.some((one) => one.id === person && !one.off))
    throw new No(400, say('That person is not active at this company.', 'Người này không còn hoạt động tại công ty này.'))
  const made = await latch.link(row, who, person)
  return { value: { link: `${origin}/t/in/${made.token}`, until: made.until } }
}
