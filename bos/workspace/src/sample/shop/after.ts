// origin: siso build. What happens after the goods are gone, in the made-up shop: a few things came back broken, somebody goes to a customer this week, one armchair
// from the window is sold as it is, and three customers have care coming up. All of it hangs on orders and shelves of the year, so its sums stay what they are.
import type { Again, Batch, Claim, Day, Errand, Held, Lang, Order, OrderLine, Row, Serial, Trip } from '../../base/model.ts'
import { careOf, isDue } from '../../after/care.ts'
import { titleFor, usualSteps } from '../../after/errand.ts'
import { coverOf } from '../../after/sold.ts'
import type { World } from '../../base/line.ts'
import { freeIn } from '../../stock/lots.ts'
import { lotsOf } from '../../stock/stock.ts'
import { listed } from '../../till/cuts.ts'
import { even, TABLE } from './goods.ts'
import { say, STORES } from './words.ts'
import { calendarOf } from './availability.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
/** Laid over what is there: kinds with the same name are whole, and take the place of what was. */
export function afterOf(held: Held, { now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'row' | 'batch' | 'trip' | 'piece' | 'claim' | 'errand' | 'day'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), orders = held.order ?? [], at = (days: number, hour: number) => Math.min(now, midnight(now, days) + hour * HOUR), maps = new Map<string, Map<string, unknown>>()
  const world = (over: Partial<Record<string, unknown[]>> = {}) => ({ all: (of: string) => over[of] ?? held[of as 'row'] ?? [], one: (of: string, id: string) => { const list = over[of]; if (list) return list.find((one) => (one as { id: string }).id === id); let map = maps.get(of); if (!map) maps.set(of, (map = new Map((held[of as 'row'] ?? []).map((one) => [one.id, one])))); return map.get(id) } }) as unknown as World
  const table = (held.table ?? []).find((one) => one.id === TABLE), goods = (held.row ?? []).filter((one) => one.table === TABLE && !one.bin), change = new Map<string, Row>(), today = dayOf(now), nameOf = (row: Row) => String(row.values.name ?? '')
  const overAt = (one: Order) => (one.state === 'over' ? one.steps.findLast((step) => step.to === 'over')?.at ?? 0 : 0), said = new Map((held.table ?? []).map((one) => [one.id, one.fields.find((field) => field.type === 'phone')?.id])), phoneOf = (id: string | undefined) => { const row = world().one('row', id), field = row && said.get(row.table), phone = field && row.values[field]; return phone ? { phone: String(phone) } : {} }
  /** The newest sale of one of these to a customer we know, so many days ago or longer. */
  const sale = (ids: string[], least: number, most: number, not: (one: Order) => boolean = () => false): { order: Order; line: OrderLine; row: Row } | undefined => {
    for (const order of [...orders].sort((a, z) => overAt(z) - overAt(a))) { const age = (now - overAt(order)) / DAY; if (!overAt(order) || age < least || age > most || !order.row || order.back?.length || not(order)) continue; const line = order.lines.find((one) => one.count === 1 && ids.some((id) => one.stock?.startsWith(id))), row = line && goods.find((one) => one.id === line.stock); if (line && row) return { order, line, row } }
    return undefined
  }

  const crew = calendarOf(now), claim: Claim[] = [], errand: Errand[] = [], day: Day[] = [], batch: Batch[] = [], trip: Trip[] = [], piece: Serial[] = []
  const broken = sale(['wood-drawers', 'five-drawers', 'drawer-side-table', 'desk-one-drawer', 'tall-bookcase', 'shoe-cabinet'], 40, 330) ?? sale(['wood-drawers', 'five-drawers', 'drawer-', 'desk', 'nightstand', 'bedside', 'sideboard', 'shoe-', 'tall-', 'low-', 'wall-'], 10, 360)
  if (broken) {
    const { order, line } = broken, row = { ...broken.row, after: { ...broken.row.after, months: 24 } }, about = { good: row.id, order: order.id, line: line.id }; change.set(row.id, row)
    claim.push({ id: 'cl-1', number: '1001', who: order.who, ...(order.row ? { row: order.row } : {}), ...phoneOf(order.row), what: nameOf(row), ...about, words: t('The drawer sticks, and one runner has come loose.', 'Ngăn kéo bị kẹt, một thanh trượt bị lỏng.'), state: 'parts', cover: coverOf(world({ row: goods.map((one) => (one.id === row.id ? row : one)) }), about, dayOf(at(-4, 11))),
      steps: [{ id: 'cl-1-0', to: 'in', by: crew.stands('mai', at(-4, 11)), at: at(-4, 11) }, { id: 'cl-1-1', to: 'seen', by: crew.stands('finn', at(-3, 10)), at: at(-3, 10) }, { id: 'cl-1-2', to: 'parts', by: crew.stands('finn', at(-3, 10.2)), at: at(-3, 10.2), why: t('A new runner is on its way', 'Đang chờ thanh trượt mới về') }], day: dayOf(midnight(now, 5)), whose: 'finn', lies: t('Workbench', 'Bàn sửa'), key: 'sample-claim-one-of-the-shop', by: crew.stands('mai', at(-4, 11)), at: at(-4, 11) })
  }
  // The rest of a week at the bench: one just asked, one looked at, one that waits for their yes to a price, one ready to be fetched, two gone home again.
  const more: { of: string[]; least: number; months: number; words: string; web?: true; way: [to: Claim['state'], ago: number, by: string, end?: 'mended' | 'no'][]; lies?: string; due?: number; /** Their own doing, so it is not on us. */ own?: string; price?: [words: string, price: number] }[] = [
    { of: ['globe-table-lamp', 'globe-floor-lamp', 'task-lamp', 'clerk-lamp', 'tripod-lamp', 'arc-lamp', 'striped-lamp'], least: 5, months: 24, words: t('It flickers, and the switch gets warm.', 'Đèn nhấp nháy, công tắc bị nóng.'), web: true, way: [['asked', 0, '']] },
    { of: ['cookware-set', 'milk-pan', 'copper-saucepan', 'spice-jars', 'wok-set'], least: 5, months: 24, words: t('The lid does not close any more.', 'Nắp không đóng kín nữa.'), way: [['in', -1, 'mai'], ['seen', 0, 'finn']], lies: t('Workbench', 'Bàn sửa'), due: 3 },
    { of: ['pine-coffee-table', 'block-coffee-table', 'long-coffee-table', 'oak-dining-table', 'kitchen-table', 'lift-coffee-table', 'shelf-desk', 'hall-bench'], least: 9, months: 24, words: t('A deep scratch right across the top.', 'Mặt bàn có vết xước sâu.'), way: [['in', -3, 'mai'], ['seen', -2, 'finn']], lies: t('Shelf 2', 'Kệ 2'), due: 6, own: t('A knife mark, not the wood', 'Vết dao cắt, không phải do gỗ'), price: [t('Sand it down and oil it again', 'Chà nhám và phủ dầu lại'), 85] },
    { of: ['dot-clock', 'number-clock'], least: 12, months: 24, words: t('It stopped, also with a new battery.', 'Đồng hồ đứng, thay pin vẫn không chạy.'), way: [['in', -6, 'suki'], ['seen', -5, 'finn'], ['ready', -1, 'finn', 'mended']], lies: t('By the till', 'Cạnh quầy thu ngân') },
    { of: ['tufted-dining-chair', 'curved-dining-chair', 'wing-dining-chair', 'saddle-stool', 'lattice-stool', 'round-bar-stool', 'swivel-counter-stool'], least: 18, months: 24, words: t('One leg is loose.', 'Một chân ghế bị lỏng.'), way: [['in', -12, 'mai'], ['seen', -11, 'finn'], ['ready', -9, 'finn', 'mended'], ['back', -7, 'mai', 'mended']] },
    { of: ['velvet-cushion', 'velvet-quilt', 'blackout-curtains', 'loop-curtains', 'stripe-cushion', 'plush-throw'], least: 26, months: 24, words: t('The seam came open along one side.', 'Đường may bị bung một bên.'), way: [['in', -20, 'suki'], ['seen', -19, 'finn'], ['ready', -16, 'finn', 'mended'], ['back', -15, 'suki', 'mended']] }]
  for (const [n, one] of more.entries()) {
    const sold = sale(one.of, one.least, 330, (other) => claim.some((had) => had.who === other.who)), id = `cl-${n + 2}`; if (!sold) continue
    const { order, line } = sold, held = change.get(sold.row.id) ?? sold.row, row = { ...held, after: { ...held.after, months: held.after?.months ?? one.months } }, about = { good: row.id, order: order.id, line: line.id }, first = one.way[0]!, last = one.way.at(-1)!, came = at(first[1], 9.4 + n / 4); change.set(row.id, row)
    claim.push({ id, number: String(1002 + n), who: order.who, ...(order.row ? { row: order.row } : {}), ...phoneOf(order.row), what: nameOf(row), ...about, words: one.words, state: last[0], cover: coverOf(world({ row: goods.map((good) => change.get(good.id) ?? good) }), about, dayOf(came)),
      steps: one.way.map(([to, ago, by, end], step) => ({ id: `${id}-${step}`, to, by: crew.stands(by, at(ago, 9.4 + n / 4 + step)), at: at(ago, 9.4 + n / 4 + step), ...(end ? { end } : {}) })), ...(last[3] ? { end: last[3] } : {}), ...(one.lies ? { lies: one.lies } : {}), ...(one.due ? { day: dayOf(midnight(now, one.due)) } : {}), ...(one.way.length > 1 ? { whose: 'finn' } : {}),
      ...(one.own ? { fault: { why: one.own, by: crew.stands('finn', at(last[1], 14)), at: at(last[1], 14) } } : {}), ...(one.price ? { quote: { lines: [{ id: `${id}-q`, words: one.price[0], count: 1, price: even(one.price[1] * 100, currency) }], currency, by: crew.stands('finn', at(last[1], 15)), at: at(last[1], 15) } } : {}), ...(one.web ? { web: true as const } : {}), key: `sample-claim-of-the-shop-${n + 2}`, by: crew.stands(first[2], came), at: came })
  }
  const fitted = sale(['tall-bookcase', 'stud-bed', 'tufted-bed', 'corner-sofa', 'oak-dining-table', 'wall-shelves', 'cube-shelves'], 1, 60, (one) => one.id === broken?.order.id) ?? sale(['tall-', 'stud-', 'tufted-', 'corner-', 'oak-', 'wall-', 'cube-', 'low-', 'wood-', 'five-'], 1, 180, (one) => one.id === broken?.order.id)
  if (fitted) {
    const { order, row } = fitted, about = nameOf(row), vi = lang === 'vi', next = midnight(now, new Date(midnight(now, 2)).getDay() === 0 ? 3 : 2), place = order.place ?? `14 ${t('Orchard Row, Wexmoor', 'Orchard Row, Wexmoor')}`
    day.push({ id: 'e-visit', title: titleFor(vi, 'fit', about, order.who), start: next + 10 * HOUR, end: next + 11.5 * HOUR, people: ['kofi', 'finn'], place, tone: 'info', by: 'mai' })
    errand.push({ id: 'er-1', number: '1001', what: 'fit', about, who: order.who, ...(order.row ? { row: order.row } : {}), ...phoneOf(order.row), place, day: 'e-visit', order: order.id, good: row.id, note: t('Second floor, no lift. Ring twice.', 'Tầng hai, không có thang máy. Bấm chuông hai lần.'), steps: usualSteps('fit', vi).map((one) => ({ ...one })), answers: {}, state: 'open', trail: [{ id: 'er-1-0', to: 'open', by: crew.stands('mai', at(-1, 15)), at: at(-1, 15) }], key: 'sample-visit-one-of-the-shop', by: crew.stands('mai', at(-1, 15)), at: at(-1, 15) })
  }

  // One armchair stood in the window: it lies in a batch of its own, bought for what the others were, so the shelf is worth what it was.
  const front = say(lang, STORES.shop), shown = table && ['frame-armchair', 'tub-armchair', 'round-armchair', 'swivel-armchair', 'leather-club-chair', 'low-sofa', 'daybed'].flatMap((id) => goods.filter((one) => one.id.startsWith(id) && one.lots)).flatMap((row) => { const lots = lotsOf(world(), table, row, today), cell = lots?.cells.find((one) => one.place === front && freeIn(one) >= 1), price = listed(world(), row.id); return lots && cell && price ? [{ row, lots, cell, price }] : [] })[0]
  if (shown) {
    const { row, lots, cell, price } = shown, { cents: _cents, id: _id, first: _first, ...was } = cell.batch, when = Math.max(lots.last + 1, at(-2, 10)), lot = lots.lots.find((one) => one.batch === cell.batch), moved = crew.gets(when), put = (n: number, part: Pick<Trip, 'batch' | 'do' | 'n'> & Partial<Trip>) => trip.push({ id: `ts-${n}`, row: row.id, on: dayOf(when), at: when + n, by: moved, ...part })
    batch.push({ ...was, id: 'bs-1', code: 'S-1', by: moved, at: when, ...(lot?.cents === undefined ? {} : { cents: lot.cents }) })
    piece.push({ id: 'ps-1', row: row.id, batch: 'bs-1', code: 'S-1', by: moved, at: when, own: { is: 'shown', fault: t('Stood in the window. The left arm is a little faded.', 'Đã đặt ở cửa kính. Tay ghế trái hơi phai màu.'), cents: even(Math.round((price * .65) / 1000) * 1000, currency), months: 6, by: moved, at: when } })
    put(0, { batch: cell.batch.id, do: 'in', n: -1, place: cell.place }); put(1, { batch: 'bs-1', do: 'in', n: 1, place: cell.place, pieces: ['ps-1'] }); put(2, { batch: 'bs-1', do: 'stop', n: 0, why: t('Sold only as itself', 'Chỉ bán riêng chiếc này') })
  }

  // Care that comes back, on just so many things that three of their customers have it due.
  const sheets = goods.find((one) => one.id.startsWith('cotton-sheets')), cover = goods.find((one) => one.id.startsWith('matelasse-cover')), rules: [string[], Again][] = [
    [['tufted-bed', 'stud-bed'], { id: 'sheets', words: t('A fresh set of sheets', 'Thay bộ ga mới'), months: 6, ...(sheets ? { good: sheets.id } : {}) }], [['daybed', 'bed-bench', 'pine-headboard', 'curved-headboard', 'trellis-headboard'], { id: 'cover', words: t('A new cover', 'Thay khăn phủ mới'), months: 6, ...(cover ? { good: cover.id } : {}) }],
    [['oak-dining-table', 'glass-coffee-table', 'block-coffee-table', 'long-coffee-table', 'wood-drawers', 'tall-bookcase', 'pine-coffee-table', 'kitchen-table', 'shelf-desk', 'five-drawers', 'hall-bench', 'cube-shelves', 'zigzag-bookcase', 'lift-coffee-table', 'drawer-side-table'], { id: 'oil', words: t('Oil the wood', 'Dưỡng dầu cho gỗ'), months: 6, visit: true }],
    [['tall-kettle', 'lever-espresso'], { id: 'scale', words: t('Take the scale out', 'Tẩy cặn vôi'), months: 6 }]]
  const could = rules.flatMap(([ids, rule]) => goods.filter((one) => ids.some((id) => one.id.startsWith(id))).flatMap((was) => {
    const mine = orders.filter((one) => one.state === 'over' && one.lines.some((line) => line.stock === was.id || (line.stock && line.stock === rule.good)))
    return [6, 12, 3, 9, 4, 8, 2, 10, 5, 7, 11, 1].flatMap((months, seldom) => { const had = change.get(was.id) ?? was, row = { ...had, after: { ...had.after, again: [{ ...rule, months }] } }, due = careOf(world({ order: mine, row: goods.map((one) => (one.id === row.id ? row : one)) }), today).filter(isDue); return due.length && due.length < 4 && due.every((one) => one.row && one.count < 3) ? [{ row, n: due.length, seldom }] : [] })
  })).sort((a, z) => a.seldom - z.seldom)
  /** Things that together have just so many due, each taken once. */
  const just = (from: number, left: number, taken: Row[]): Row[] | undefined => { if (!left) return taken; for (let i = from; i < could.length; i++) { const { row, n } = could[i]!; if (n > left || taken.some((one) => one.id === row.id)) continue; const found = just(i + 1, left - n, [...taken, row]); if (found) return found } return undefined }
  for (const row of just(0, 3, []) ?? []) change.set(row.id, row)
  return { row: (held.row ?? []).map((one) => change.get(one.id) ?? one), batch: [...(held.batch ?? []), ...batch], trip: [...(held.trip ?? []), ...trip], piece: [...(held.piece ?? []), ...piece], claim, errand, day: [...(held.day ?? []), ...day] }
}
