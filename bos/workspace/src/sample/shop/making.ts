// origin: siso build. The workshop behind the made-up shop: a shelf of materials, two lamps made of them, two things sold as a set, one of them for less than it costs, and a rug in colours and sizes.
import type { Batch, Held, Lang, Row, Table, Trip } from '../../base/model.ts'
import type { Make, MakePartRun } from '../../making/kinds.ts'
import { calendarOf } from './availability.ts'
import { coins, shown } from './goods.ts'
import { STORES, say, type Both } from './words.ts'
import { dayOf, midnight } from './year.ts'

/** What it is called, what one costs in dollars, how many there are, when more are wanted, and whose it is. */
const MATERIALS: { id: string; name: Both; unit: Both; cost: number; has: number; low: number; from: string }[] = [
  { id: 'brass-tube', name: ['Brass tube, 120 cm', 'Ống đồng thau, 120 cm'], unit: ['piece', 'cái'], cost: 9.4, has: 34, low: 12, from: 'wickandwire' },
  { id: 'glass-globe', name: ['Opal glass globe, 20 cm', 'Chao cầu thuỷ tinh mờ, 20 cm'], unit: ['piece', 'cái'], cost: 11.8, has: 25, low: 15, from: 'longtable' },
  { id: 'stone-foot', name: ['Terrazzo foot, 23 cm', 'Đế đá terrazzo, 23 cm'], unit: ['piece', 'cái'], cost: 13.5, has: 13, low: 10, from: 'kilnstreet' },
  { id: 'lamp-cable', name: ['Cable with plug, by the metre', 'Dây điện có phích, theo mét'], unit: ['metre', 'mét'], cost: 1.65, has: 86.5, low: 30, from: 'wickandwire' },
  { id: 'lamp-holder', name: ['Lamp holder, E27', 'Đui đèn, E27'], unit: ['piece', 'cái'], cost: 1.9, has: 64, low: 20, from: 'wickandwire' },
  { id: 'brass-polish', name: ['Brass polish, by the litre', 'Dầu đánh bóng đồng, theo lít'], unit: ['litre', 'lít'], cost: 14.2, has: 3.2, low: 1, from: 'copperpan' },
]
/** The shelf of the workshop: counted, not sold. */
function shelf(lang: Lang, currency: string, start: number): { table: Table; rows: Row[] } {
  const t = (en: string, vi: string) => say(lang, [en, vi])
  const table: Table = {
    id: 'materials', name: t('Materials', 'Vật liệu'), one: t('Material', 'Vật liệu'), icon: 'Layers:warn', order: 4, by: 'nora', at: start,
    fields: [
      { id: 'name', name: t('Material', 'Vật liệu'), type: 'text' }, { id: 'here', name: t('In stock', 'Còn'), type: 'number' }, { id: 'unit', name: t('Counted in', 'Tính theo'), type: 'text' },
      { id: 'cost', name: t('Cost of one', 'Giá một đơn vị'), type: 'money', currency }, { id: 'low', name: t('Order at', 'Đặt khi còn'), type: 'number' }, { id: 'from', name: t('Supplier', 'Nhà cung cấp'), type: 'link', to: 'suppliers' },
    ],
    views: [{ id: 'all', name: t('Everything', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }],
    stock: { field: 'here', low: 'low', from: 'from', cost: 'cost', moves: [] },
  }
  return { table, rows: MATERIALS.map((one, n): Row => ({ id: one.id, table: 'materials', order: n + 1, by: 'nora', at: start, made: start, lots: { by: 'first', at: start, on: dayOf(start) }, values: { name: say(lang, one.name), unit: say(lang, one.unit), here: { n: 0, on: dayOf(start), at: start, by: 'mai' }, cost: shown(coins(one.cost, currency), currency), low: one.low, from: [one.from] } })) }
}

const LAMP = 'globe-floor-lamp-terrazzo', FIVE = 'five-globe-light-brass'
const RECIPES: Record<string, NonNullable<Row['make']>> = {
  [LAMP]: { as: 'made', minutes: 25, parts: [{ row: 'brass-tube', n: 1 }, { row: 'glass-globe', n: 1 }, { row: 'stone-foot', n: 1 }, { row: 'lamp-cable', n: 2.4, loss: 5 }, { row: 'lamp-holder', n: 1 }] },
  [FIVE]: { as: 'made', minutes: 70, parts: [{ row: 'brass-tube', n: 2 }, { row: 'glass-globe', n: 5 }, { row: 'lamp-holder', n: 5 }, { row: 'lamp-cable', n: 6, loss: 5 }, { row: 'brass-polish', n: 0.05 }] },
  'rocking-set-brown': { as: 'set', parts: [{ row: 'adirondack-chair-brown', n: 2 }, { row: 'ceramic-stool-white', n: 1 }] },
  'wok-set-steel': { as: 'set', parts: [{ row: 'steel-pan-steel', n: 2 }, { row: 'hard-pan-black', n: 1 }] },
}
/** The rug lies there in one size: these are the others. Of the large sage one there is none. */
const RUGS: { size: string; is: string; times: number; has: Record<string, number> }[] = [{ size: '120 × 170 cm', is: 's', times: 0.62, has: { natural: 8, sage: 5 } }, { size: '240 × 330 cm', is: 'l', times: 1.9, has: { natural: 3, sage: 0 } }]

export function makingOf(held: Held, { now, start, lang, currency }: { now: number; start: number; lang: Lang; currency: string }): Pick<Held, 'house' | 'table' | 'row' | 'batch' | 'trip' | 'make'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), at = (day: number, hour: number) => midnight(now, day) + hour * 3_600_000, wage = coins(24, currency), row: Row[] = [], batch: Batch[] = [...held.batch!], trip: Trip[] = [...held.trip!]
  const cost = (id: string) => coins(MATERIALS.find((one) => one.id === id)!.cost, currency), need = (of: string, n: number) => RECIPES[of]!.parts.map((one) => ({ row: one.row, n: Math.round(n * one.n * (100 + (one.loss ?? 0)) * 10) / 1000 }))
  const run = (id: number, of: string, n: number, who: string, due: number, steps: Make['steps'], more: Partial<Make> = {}): Make => ({ id: `mk-${id}`, number: `M00000${id}`, row: of, n, state: steps.at(-1)!.to, due: dayOf(midnight(now, due)), who, minutes: RECIPES[of]!.minutes! * n, parts: need(of, n), steps, by: 'nora', at: steps[0]!.at, ...more })

  const crew = calendarOf(now), opened = crew.gets(start), /** The last day they were in, so many days ago or longer. */ last = (who: string, ago: number): number => { let day = ago; while (day > ago - 14 && !crew.here(who, midnight(now, day))) day--; return day }
  // Six lamps are finished: what went into them left the shelf of the workshop, and they came onto the other at what they cost to the cent.
  const done = last('mai', -3), begun = last('mai', done - 1), over = at(done, 16), parts: MakePartRun[] = need(LAMP, 6).map((one) => ({ ...one, used: one.n, cents: Math.round(one.n * cost(one.row)) })), minutes = 155, labour = Math.round((wage * minutes) / 60), total = parts.reduce((n, one) => n + one.cents!, 0) + labour, made = `${t('Made', 'Sản xuất')} M000001`
  const bench = shelf(lang, currency, start), back = say(lang, STORES.back)
  for (const one of MATERIALS) {
    const gone = parts.find((each) => each.row === one.id)?.used, slot = { row: one.id, batch: `b-${one.id}`, place: back }
    batch.push({ id: slot.batch, row: one.id, code: '', came: dayOf(start), cents: cost(one.id), first: true, by: opened, at: start }); trip.push({ ...slot, by: opened, id: `t-${one.id}`, do: 'in', n: Math.round((one.has + (gone ?? 0)) * 1000) / 1000, on: dayOf(start), at: start })
    if (gone) trip.push({ ...slot, by: 'mai', id: `t-mk-1-${one.id}`, do: 'out', n: gone, on: dayOf(over), at: over, why: made, order: 'mk-1' })
  }
  if (held.row!.some((one) => one.id === LAMP)) { batch.push({ id: 'b-mk-1', row: LAMP, code: 'M000001', came: dayOf(over), cents: Math.round(total / 6), total, by: 'mai', at: over }); trip.push({ id: 't-mk-1', row: LAMP, batch: 'b-mk-1', do: 'in', n: 6, place: back, on: dayOf(over), at: over, by: 'mai', why: made, order: 'mk-1' }) }
  const make: Make[] = [
    run(1, LAMP, 6, 'mai', done, [{ to: 'wait', by: 'nora', at: at(begun - 2, 10) }, { to: 'on', by: 'mai', at: at(begun, 9) }, { to: 'done', by: 'mai', at: over }], { done: 6, parts, minutes, labour, cost: total, batch: 'b-mk-1' }),
    run(2, FIVE, 2, 'finn', 1, [{ to: 'wait', by: 'nora', at: at(last('finn', -1) - 1, 11) }, { to: 'on', by: 'finn', at: at(last('finn', -1), 9) }]),
    run(3, LAMP, 12, 'mai', 5, [{ to: 'wait', by: 'nora', at: at(-1, 15) }], { note: t('Two cafés asked for them', 'Hai quán cà phê đã hỏi mua') }),
  ].filter((one) => held.row!.some((each) => each.id === one.row))

  for (const one of held.row!) {
    const recipe = RECIPES[one.id], there = recipe?.parts.every((part) => bench.rows.some((each) => each.id === part.row) || held.row!.some((each) => each.id === part.row)); row.push(recipe && there ? { ...one, make: recipe } : one)
    const colour = one.values.family === 'jute-rug' ? String(one.values.colour) : ''
    for (const [n, rug] of RUGS.entries()) {
      const has = rug.has[colour]; if (has === undefined) continue
      const id = `${one.id}-${rug.is}`, price = Math.round(Number(one.values.price) * rug.times), first = { n: 0, on: dayOf(start), at: start, by: 'mai' }, { market: _market, was: _was, low: _low, ...values } = one.values, cents = Math.round(coins(78, currency) * rug.times)
      row.push({ ...one, id, order: one.order + (n + 1) / 10, values: { ...values, size: rug.size, price, cost: shown(cents, currency), code: `952110000${colour === 'sage' ? 7 : 6}${n}`, here: first, online: true }, ...(has ? {} : { coming: { n: 4, at: midnight(now, 9), by: 'nora' } }) })
      batch.push({ id: `b-${id}`, row: id, code: '', came: dayOf(start), cents, first: true, by: opened, at: start })
      if (has) trip.push({ id: `t-${id}`, row: id, batch: `b-${id}`, do: 'in', n: has, place: back, on: dayOf(start), at: start, by: opened })
    }
  }
  return { house: held.house!.map((one) => ({ ...one, making: { wage } })), table: [...held.table!, bench.table], row: [...row, ...bench.rows], batch, trip, make }
}
