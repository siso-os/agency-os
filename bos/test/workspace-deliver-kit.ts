// A small made-up shop for the tests of what is delivered: two things on a shelf, orders for them, and a server that is asked about every edit.
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Carrier, Change, Held, Kind, Order, OrderState, Parcel, Row, Table } from '../workspace/src/base/model.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { levelOf } from '../workspace/src/stock/stock.ts'
import { mayWrite, type Here } from '../workspace/src/server/sight.ts'

export const GOODS = { id: 'goods', name: 'Goods', icon: 'package', fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'left', name: 'In stock', type: 'number' }, { id: 'code', name: 'Code', type: 'text' }], views: [], stock: { field: 'left', moves: [] }, sell: { price: 'price', code: 'code' }, at: 0 } as unknown as Table
const MADE = new Date('2027-02-15T10:00:00').getTime()
export const row = (id: string, values: Record<string, unknown>): Row => ({ id, table: 'goods', order: 1, values, by: 'me', at: MADE, made: MADE })
export const CARRIERS: Carrier[] = [{ id: 'own', name: '', by: 'own', days: 1 }, { id: 'swift', name: 'Swift Post', by: 'hand', days: 7, track: 'https://swift.example/t/{code}' }]
const world = (held: Held): Here => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
/** `no`: every edit the server would not have taken, with what it says. */
export function shop(currency = 'GBP', more: Held = {}): { box: Box; no: string[] } {
  const base = bare({ name: 'Shop', currency }), held = { ...base, house: [{ ...base.house![0]!, carriers: CARRIERS }], table: [GOODS], row: [row('mug', { name: 'Mug', price: 1200, left: 40, code: 'MUG-1' }), row('pan', { name: 'Pan', price: 3500, left: 12, code: 'PAN-1' })], ...more } as Held, no: string[] = [], kept: Record<string, { id: string }[]> = structuredClone(held) as never, source = memorySource(held)
  const box = new Box({ ...source, write: async (changes: Change[], ...rest: never[]) => {
    for (const { of, item, was, now } of changes) { const all = (kept[of] ??= []), there = all.find((one) => one.id === item) ?? null, whole = now ? { ...(was ? there : {}), ...now } : null, said = mayWrite(world(kept as never), box.me, { of, was: there, now: whole } as never); if (said !== true) no.push(`${of}: ${said} ${JSON.stringify(now)}`); kept[of] = [...all.filter((one) => one.id !== item), ...(whole ? [structuredClone(whole) as { id: string }] : [])] }
    return (source.write as (...args: unknown[]) => never)(changes, ...rest)
  } } as never, held)
  return { box, no }
}
export function sold(box: Box, { count = 2, state = 'confirmed' as OrderState, ...part }: Partial<Order> & { count?: number } = {}): Order {
  const one = box.put('order', newOrder(box, { who: 'Ada Moss', place: '4 Mill Lane, Leeds', lines: [newLine({ words: 'Mug', count, price: 1200, stock: 'mug' })], ...part }))
  for (const to of ['confirmed', 'ready', 'over'] as const) if (state !== 'draft') { bring(box, one.id, to); if (to === state) break }
  return box.one('order', one.id)!
}
export const left = (box: Box, id = 'mug') => levelOf(box, GOODS, box.one('row', id)!)
export const isParcel = (one: Parcel | string): Parcel => { if (typeof one === 'string') throw new Error(one); return one }
