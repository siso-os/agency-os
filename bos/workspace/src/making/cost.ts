// origin: siso build. Pure cost and margin calculations for recipes, sub-assemblies, labour, and underwater products.
import type { Box } from '../base/box.ts'
import { sumOf } from '../base/order-sum.ts'
import type { Row } from '../base/model.ts'
import { costNow } from '../stock/goods.ts'
import { round3, worth } from '../stock/lots.ts'
import { batchesOf, homeOf, lotsOf, tripsOf } from '../stock/stock.ts'
import { listed } from '../till/cuts.ts'
import { goodAt } from '../till/goods.ts'
import { MAX_DEPTH, needQty } from './recipe.ts'

type Here = Pick<Box, 'one' | 'all'>

/** Unit cost (in whole cents) of a leaf part: `costNow` first, else the newest delivery batch. One truth, no contest by `row.at`. */
export function leafCostOf(here: Here, row: Row): number | undefined {
  const table = here.one('table', row.table)
  if (!table) return undefined
  const colCents = costNow(here as Box, table, row)
  if (colCents !== undefined) return colCents
  const shelf = lotsOf(here, table, row)
  if (shelf) {
    const latestIn = new Map<string, number>()
    for (const tr of tripsOf(here, row)) {
      if (tr.do === 'in') latestIn.set(tr.batch, Math.max(latestIn.get(tr.batch) ?? 0, tr.at))
    }
    const fromLots = [...shelf.lots]
      .filter((one) => one.cents !== undefined)
      .sort((a, z) => (latestIn.get(z.batch.id) ?? z.batch.at) - (latestIn.get(a.batch.id) ?? a.batch.at) || z.batch.at - a.batch.at)[0]?.cents
    if (fromLots !== undefined) return fromLots
  }
  return [...batchesOf(here, row)]
    .reverse()
    .filter((one) => one.cents !== undefined)
    .sort((a, z) => z.at - a.at)[0]?.cents
}

export interface UnitCost {
  /** Parts cost in whole cents per unit. */
  parts: number
  /** Labour cost in whole cents per unit. */
  labour: number
  /** Total unit cost (parts + labour) in whole cents. */
  total: number
  /** True when every leaf part had a known cost. */
  known: boolean
  /** Row ids of leaf parts with no known cost. */
  missing: string[]
}

/** Labour cost in whole cents for `minutes` at the house hourly wage (`house.making.wage`). */
export function labourCents(here: Here, minutes: number | undefined): number {
  const wage = here.one('house', 'house')?.making?.wage ?? 0
  if (!(wage > 0) || !minutes || !(minutes > 0)) return 0
  return Math.round((minutes * wage) / 60)
}

/** Unit cost of a product row, recursively expanding sub-assemblies (up to MAX_DEPTH) and adding labour. */
export function unitCostOf(here: Here, row: Row, depth = 0, seen = new Set<string>([row.id])): UnitCost {
  if (!row.make?.parts.length || depth >= MAX_DEPTH) {
    const leaf = leafCostOf(here, row)
    if (leaf === undefined) return { parts: 0, labour: 0, total: 0, known: false, missing: [row.id] }
    return { parts: leaf, labour: 0, total: leaf, known: true, missing: [] }
  }
  let partsCents = 0
  let known = true
  const missing: string[] = []
  for (const part of row.make.parts) {
    const home = homeOf(here, part.row)
    const child = here.one('row', home)
    const qty = needQty(part.n, part.loss)
    if (!child || child.bin || seen.has(home)) {
      known = false
      missing.push(home)
      continue
    }
    const nextSeen = new Set(seen)
    nextSeen.add(home)
    const childCost = unitCostOf(here, child, depth + 1, nextSeen)
    if (!childCost.known) {
      known = false
      for (const id of childCost.missing) if (!missing.includes(id)) missing.push(id)
    }
    partsCents += worth(qty, childCost.total)
  }
  const labour = labourCents(here, row.make.minutes)
  return { parts: partsCents, labour, total: partsCents + labour, known, missing }
}

export interface Margin {
  /** Selling price in whole cents (if listed). */
  price?: number
  /** The same without the tax that is passed on: what a sale brings in. */
  net?: number
  /** Cost breakdown (if recipe or leaf cost exists). */
  cost?: number
  parts?: number
  labour?: number
  /** True when cost is complete. */
  known: boolean
  /** Row ids of parts with no known cost. */
  missing: string[]
  /** What a sale brings in minus its cost, in whole cents. Only when every cost is known. */
  left?: number
  /** The share of `net` that is left (0..100, below 0 if underwater), rounded to 1 decimal. */
  percent?: number
  /** True when a sale brings in less than the known cost. */
  underwater: boolean
}

/** A listed price without the tax in it. */
function netOf(here: Here, row: Row, price: number): number {
  if (here.one('house', 'house')?.till?.taxIn === false) return price
  const tax = goodAt(here, row.id)?.tax
  return tax ? sumOf({ lines: [{ id: row.id, price, count: 1, tax }], taxIn: true }).net : price
}

/** Margin for one product: what a sale brings in vs its recipe (or leaf) cost. */
export function marginOf(here: Here, row: Row): Margin {
  const price = listed(here, row.id)
  const cost = unitCostOf(here, row)
  const hasCost = cost.known || cost.total > 0
  const net = price === undefined ? undefined : netOf(here, row, price)
  const left = net !== undefined && cost.known ? net - cost.total : undefined
  const percent = net !== undefined && net > 0 && left !== undefined ? Math.round((left * 1000) / net) / 10 : undefined
  return {
    ...(price === undefined ? {} : { price }),
    ...(net === undefined ? {} : { net }),
    ...(hasCost ? { cost: cost.total, parts: cost.parts, labour: cost.labour } : {}),
    known: cost.known,
    missing: cost.missing,
    ...(left === undefined ? {} : { left }),
    ...(percent === undefined ? {} : { percent }),
    underwater: left !== undefined && left < 0,
  }
}

export interface UnderwaterItem {
  row: Row
  price: number
  /** The price without its tax. */
  net: number
  cost: number
  loss: number
  percent?: number
}

/** Every product that sells for less than it costs, worst loss first. */
export function underwater(here: Here): UnderwaterItem[] {
  const out: UnderwaterItem[] = []
  for (const row of here.all('row')) {
    if (row.bin) continue
    const table = here.one('table', row.table)
    if (!table?.sell) continue
    const m = marginOf(here, row)
    if (m.underwater && m.price !== undefined && m.net !== undefined && m.cost !== undefined) {
      out.push({ row, price: m.price, net: m.net, cost: m.cost, loss: m.cost - m.net, ...(m.percent === undefined ? {} : { percent: m.percent }) })
    }
  }
  return out.sort((a, z) => z.loss - a.loss || (a.row.id < z.row.id ? -1 : 1))
}

/** Total planned minutes for `count` units of a row's recipe. */
export const plannedMinutes = (row: Row, count: number): number | undefined =>
  row.make?.minutes && count > 0 ? round3(row.make.minutes * count) : undefined
