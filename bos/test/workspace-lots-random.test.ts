// Thousands of random moves of goods, many short histories instead of one long one, and after each move it still all adds up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { byBatch, costAfterAll, countBatch, freeBatch, goBack, goOut, keepFor, moveTo, release, stopBatch, takeIn } from '../workspace/src/stock/goods.ts'
import { worth } from '../workspace/src/stock/lots.ts'
import { levelOf, lotsOf } from '../workspace/src/stock/stock.ts'
import { prefixTo, shrink } from './shrink.ts'

const DAY = 86_400_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
// The same in a workspace, with a table that takes from it.
const table = (id: string, name: string, fields: unknown[], more: Partial<Table> = {}): Table => ({ id, name, one: name, icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, ...fields] as Table['fields'], ...more })
const THINGS = table('things', 'Things', [{ id: 'here', name: 'In stock', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'until', name: 'Use by', type: 'date' }], { stock: { field: 'here', until: 'until', cost: 'cost', moves: [{ id: 'm', table: 'sales', link: 'thing', count: 'count', day: 'day', when: { field: 'state', any: ['sent'] } }] } })
const SALES = table('sales', 'Sales', [{ id: 'thing', name: 'Thing', type: 'link', to: 'things' }, { id: 'count', name: 'Count', type: 'number' }, { id: 'day', name: 'Day', type: 'date' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'new', label: 'New', tone: 'info' }, { id: 'sent', label: 'Sent', tone: 'ok' }, { id: 'off', label: 'Cancelled', tone: 'crit' }] }])
const row = (id: string, of: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: of, order: 1, values: { name: id, ...values }, by: 'me', at: Date.now(), made: Date.now(), ...more })
const open = (values: Row['values'] = {}) => { const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [THINGS, SALES], row: [row('Oil', 'things', values, { made: Date.now() - 30 * DAY })] }); return box }
const oil = (box: Box) => box.one('row', 'Oil')!, shelf = (box: Box) => lotsOf(box, THINGS, oil(box))!
const type = (box: Box, here: unknown) => box.patch('row', 'Oil', { values: { ...oil(box).values, here } })
const sell = (box: Box, id: string, count: number, state = 'sent') => box.put('row', row(id, 'sales', { thing: ['Oil'], count, state }))
const kept = (n = 10, more: Parameters<typeof byBatch>[2] = {}) => { const box = open({ cost: 3.2 }); type(box, n); vi.advanceTimersByTime(60_000); byBatch(box, 'Oil', more); vi.advanceTimersByTime(60_000); return box }

type Op =
  | { k: 'in'; dt: number; n: number; code: string; cents: number; until?: string; place: string }
  | { k: 'out'; dt: number; n: number; order: string; cellIdx: number; useBatch: boolean; any: boolean }
  | { k: 'back'; dt: number; order: string; n?: number }
  | { k: 'keep'; dt: number; n: number; order: string }
  | { k: 'rel'; dt: number; order: string }
  | { k: 'move'; dt: number; cellIdx: number; n: number; place: string }
  | { k: 'count'; dt: number; cellIdx: number; n: number }
  | { k: 'stop'; dt: number; lotIdx: number }
  | { k: 'free'; dt: number; lotIdx: number }
  | { k: 'cost'; dt: number; lotIdx: number; cents: number }
  | { k: 'sell'; dt: number; id: string; n: number }
  | { k: 'amend'; dt: number; saleIdx: number; drop: number }

const replay = (ops: readonly Op[], rule: 'first' | 'soon', startAt: number): { failAt: number; why: string } | null => {
  vi.setSystemTime(startAt)
  const box = kept(20, { by: rule }), saleIds: string[] = []; let level = 20
  for (let n = 0; n < ops.length; n += 1) {
    const op = ops[n]!
    vi.advanceTimersByTime(op.dt)
    const now = shelf(box), lots = now.lots.slice(0, 40)
    if (op.k === 'in') { if (takeIn(box, 'Oil', { n: op.n, code: op.code, cents: op.cents, ...(op.until ? { until: op.until } : {}), place: op.place }).ok) level += op.n }
    else if (op.k === 'out') {
      const cell = op.useBatch && now.cells.length ? now.cells[op.cellIdx % now.cells.length] : undefined
      const done = goOut(box, 'Oil', op.n, { order: op.order, ...(cell ? { batch: cell.batch.id } : {}), any: op.any })
      if (done.ok) { level -= op.n; if (Math.abs(done.parts.reduce((sum, one) => sum + one.n, 0) - op.n) > 1e-6) return { failAt: n, why: `parts sum mismatch at ${n}` } }
    } else if (op.k === 'back') level += goBack(box, op.order, op.n === undefined ? {} : { n: op.n }).n
    else if (op.k === 'keep') keepFor(box, 'Oil', op.n, op.order)
    else if (op.k === 'rel') release(box, 'Oil', op.order)
    else if (op.k === 'move' && now.cells.length) { const cell = now.cells[op.cellIdx % now.cells.length]!; moveTo(box, 'Oil', cell.batch.id, Math.min(cell.left, op.n), cell.place, op.place) }
    else if (op.k === 'count' && now.cells.length && now.short === 0) { const cell = now.cells[op.cellIdx % now.cells.length]!; if (countBatch(box, 'Oil', cell.batch.id, cell.place, op.n).ok) level += op.n - cell.left }
    else if (op.k === 'stop' && lots.length) stopBatch(box, 'Oil', lots[op.lotIdx % lots.length]!.batch.id, 'recalled')
    else if (op.k === 'free' && lots.length) freeBatch(box, 'Oil', lots[op.lotIdx % lots.length]!.batch.id)
    else if (op.k === 'cost' && lots.length) costAfterAll(box, 'Oil', lots[op.lotIdx % lots.length]!.batch.id, op.cents)
    else if (op.k === 'sell') { const size = Math.max(0, Math.min(op.n, now.level)); if (size) { sell(box, op.id, size); saleIds.push(op.id); level -= size } }
    else if (op.k === 'amend' && saleIds.length) { const old = box.one('row', saleIds[op.saleIdx % saleIds.length]!)!, was = Number(old.values.count), next = Math.max(0, was - op.drop); box.patch('row', old.id, { values: { ...old.values, count: next } }); level += was - next }
    const after = shelf(box); level = Math.round(level * 1000) / 1000
    if (Math.abs(after.level - level) > 1e-6) return { failAt: n, why: `step ${n}: level ${after.level} != ${level}` }
    if (!after.cells.every((one) => one.left >= 0) || !after.lots.every((one) => one.left >= 0 && one.kept >= 0 && one.free >= 0 && one.value >= 0 && one.spent >= 0 && Number.isInteger(one.value))) return { failAt: n, why: `below none at ${n}` }
    if (Math.abs(after.lots.reduce((sum, one) => sum + one.left, 0) - after.short - after.level) > 1e-6 || levelOf(box, THINGS, oil(box)) !== after.level) return { failAt: n, why: `lot sum mismatch at ${n}` }
    if (after.value !== after.lots.reduce((sum, one) => sum + one.value, 0)) return { failAt: n, why: `value mismatch at ${n}` }
    for (const one of after.lots) if (Math.abs(one.value - worth(one.left, one.cents ?? 0)) > 2) return { failAt: n, why: `cents of ${one.batch.code} at ${n}` }
  }
  return null
}

/** The same numbers every time: a small generator with a seed (mulberry32). */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
describe('whatever happens, in any order', () => {
  for (const [seed, rule, steps] of Array.from({ length: 20 }, (_, n) => [n * 97 + 7, n % 2 ? 'first' : 'soon', 250] as const)) it(`adds up after each of ${steps} moves (${seed})`, () => {
    const startAt = Date.now(), roll = dice(seed), any = <T>(all: T[]): T => all[Math.floor(roll() * all.length)]!, much = (most: number) => (roll() < .5 ? 1 + Math.floor(roll() * most) : Math.round(roll() * most * 1000) / 1000), day = (at: number) => new Date(at + (roll() * 90 - 10) * DAY).toISOString().slice(0, 10)
    const orders = Array.from({ length: 12 }, (_, n) => `o${n}`), places = ['', 'Van', 'Cold room']
    const ops: Op[] = []; let clock = startAt
    for (let n = 0; n < steps; n += 1) {
      const dt = Math.floor(roll() * 3_600_000); clock += dt
      const what = roll()
      if (what < .17) { const size = much(9), cents = Math.floor(roll() * 999), hasUntil = roll() < .7; ops.push({ k: 'in', dt, n: size, code: `L${n}`, cents, ...(hasUntil ? { until: day(clock) } : {}), place: any(places) }) }
      else if (what < .4) { const size = much(9), order = any(orders), cellIdx = Math.floor(roll() * 40), useBatch = roll() < .2, anyLot = roll() < .2; ops.push({ k: 'out', dt, n: size, order, cellIdx, useBatch, any: anyLot }) }
      else if (what < .52) { const order = any(orders), part = roll() < .5; ops.push({ k: 'back', dt, order, ...(part ? { n: much(5) } : {}) }) }
      else if (what < .6) ops.push({ k: 'keep', dt, n: much(5), order: any(orders) })
      else if (what < .65) ops.push({ k: 'rel', dt, order: any(orders) })
      else if (what < .73) ops.push({ k: 'move', dt, cellIdx: Math.floor(roll() * 40), n: much(5), place: any(places) })
      else if (what < .78) ops.push({ k: 'count', dt, cellIdx: Math.floor(roll() * 40), n: much(9) })
      else if (what < .82) ops.push({ k: 'stop', dt, lotIdx: Math.floor(roll() * 40) })
      else if (what < .86) ops.push({ k: 'free', dt, lotIdx: Math.floor(roll() * 40) })
      else if (what < .89) ops.push({ k: 'cost', dt, lotIdx: Math.floor(roll() * 40), cents: Math.floor(roll() * 999) })
      else if (what < .95) ops.push({ k: 'sell', dt, id: `s${n}`, n: much(4) })
      else ops.push({ k: 'amend', dt, saleIdx: Math.floor(roll() * 100), drop: much(3) })
    }
    const failed = replay(ops, rule, startAt)
    if (failed) {
      const minimal = shrink(prefixTo(ops, failed.failAt), (sub) => replay(sub, rule, startAt) !== null)
      throw new Error(`${failed.why}; shrunk ${minimal.from} -> ${minimal.ops.length} (${minimal.tries} tries): ${JSON.stringify(minimal.ops)}`)
    }
  }, 30_000)
})
