// origin: siso build. The storeroom of the made-up company: one thing kept by batch with one of them near its day, one where every piece has its own
// number, and two that are only counted.
import { dayStart } from './base/words.ts'
import type { Batch, Held, Lang, Lots, Row, Serial, Table, Trip } from './base/model.ts'
import { dayKey } from './fields/values.ts'
import { picturesAt } from './sample/common/pictures.ts'

const HOUR = 3_600_000
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
export function storeroom(pictureOf = picturesAt(''), lang: Lang = 'en'): Pick<Held, 'table' | 'row' | 'batch' | 'piece' | 'trip'> {
  const day = (days: number, hour = 9) => { const at = new Date(dayStart(Date.now())); at.setDate(at.getDate() + days); return at.getTime() + hour * HOUR }, on = (days: number) => dayKey(day(days)), by = 'marcus', since = day(-40)
  const count = (n: number, days: number) => ({ n, on: on(days), at: day(days), by }), lots = (more: Partial<Lots>): Lots => ({ by: 'soon', at: since, on: on(-40), ...more })
  const table: Table = { id: 'storeroom', name: say(lang, 'Storeroom', 'Kho vật tư'), one: say(lang, 'Thing', 'Vật tư'), icon: 'Package:warn', order: 6, by, at: day(-3), fields: [{ id: 'name', name: say(lang, 'Thing', 'Vật tư'), type: 'text' }, { id: 'picture', name: say(lang, 'Picture', 'Ảnh'), type: 'picture' }, { id: 'here', name: say(lang, 'In stock', 'Tồn kho'), type: 'number' }, { id: 'low', name: say(lang, 'Order at', 'Mức đặt thêm'), type: 'number' }, { id: 'unit', name: say(lang, 'Unit', 'Đơn vị'), type: 'text' }, { id: 'place', name: say(lang, 'Place', 'Vị trí'), type: 'text' }], views: [{ id: 'shelf', name: say(lang, 'Shelf', 'Kệ kho'), kind: 'shelf', tests: [], sort: [], hidden: [] }], stock: { field: 'here', low: 'low', unit: 'unit', place: 'place', moves: [] } }
  const row = (id: string, order: number, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: 'storeroom', order, values: { picture: pictureOf(id), ...values }, by, at: day(-3), made: since, ...more })
  const rows = [
    row('coffee', 1, { name: 'Coffee beans', here: count(14, -40), low: 8, unit: 'bag', place: 'Kitchen shelf' }, { lots: lots({}) }),
    row('sensor', 2, { name: 'Site sensor', here: count(0, -40), low: 2, unit: 'piece', place: 'Locker 2' }, { lots: lots({ by: 'first', pieces: true, months: 24 }) }),
    row('paper', 3, { name: 'Printer paper', here: count(22, -2), low: 6, unit: 'pack', place: 'Copy room' }, { slips: [{ id: 'sl-paper', n: -3, at: day(-1), by, why: 'used' }] }),
    row('tape', 4, { name: 'Label tape', here: count(9, -6), low: 3, unit: 'roll', place: 'Copy room' }),
  ]
  const batch = (id: string, of: string, code: string, came: number, cents: number, more: Partial<Batch> = {}): Batch => ({ id, row: of, code, came: on(came), cents, by, at: Math.max(since, day(came)), ...more })
  const trip: Trip[] = [], went = (of: string, from: string, what: Trip['do'], n: number, days: number, more: Partial<Trip> = {}) => { trip.push({ id: `st-${trip.length + 1}`, row: of, batch: from, do: what, n, on: on(days), at: Math.max(since, day(days, 9)) + trip.length * 60_000, by, ...more }) }
  went('coffee', 'sb-old', 'in', 14, -40); went('coffee', 'sb-k118', 'in', 12, -24); went('coffee', 'sb-old', 'out', 8, -20, { why: 'used' }); went('coffee', 'sb-old', 'out', 6, -11, { why: 'used' }); went('coffee', 'sb-k118', 'out', 6, -5, { why: 'used' }); went('coffee', 'sb-k131', 'in', 12, -4); went('coffee', 'sb-k131', 'move', 4, -3, { to: 'Site office' })
  const piece: Serial[] = ['FS-2041', 'FS-2042', 'FS-2043', 'FS-2044', 'FS-2107', 'FS-2108'].map((code, n) => ({ id: `sp-${n + 1}`, row: 'sensor', batch: n < 4 ? 'sb-a' : 'sb-b', code, by, at: day(n < 4 ? -30 : -9) }))
  went('sensor', 'sb-a', 'in', 4, -30, { pieces: ['sp-1', 'sp-2', 'sp-3', 'sp-4'] }); went('sensor', 'sb-a', 'out', 1, -21, { pieces: ['sp-1'], who: 'Northline' }); went('sensor', 'sb-a', 'out', 1, -14, { pieces: ['sp-2'], who: 'Orchard Clinic' }); went('sensor', 'sb-b', 'in', 2, -9, { pieces: ['sp-5', 'sp-6'] }); went('sensor', 'sb-a', 'stop', 0, -1, { why: 'to be checked' })
  return { table: [table], row: rows, piece, trip, batch: [batch('sb-old', 'coffee', '', -40, 1090, { first: true, until: on(2) }), batch('sb-k118', 'coffee', 'K118', -24, 1140, { until: on(6), from: 'Lantern Foods' }), batch('sb-k131', 'coffee', 'K131', -4, 1185, { until: on(120), from: 'Lantern Foods' }), batch('sb-a', 'sensor', 'A7', -30, 18400, { from: 'Fjord Supply' }), batch('sb-b', 'sensor', 'B1', -9, 17950, { from: 'Fjord Supply' })] }
}
