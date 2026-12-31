// origin: siso build. The made-up shop's trade customers: price groups, one who signed for the year and orders on a page of their own, one whose terms wait for
// an owner, quotes as they went out, an order paid in parts, and somebody who sells to the shop as well. Every sum is read from the year, so it adds up with it.
import { minorDigits } from '@siso-blocks/bos'
import type { Accord, Buyer, House, Kinds, Lang, Offset, Order, PriceGroup, Route, Start } from '../../base/model.ts'
import { debtors } from '../../debts/owed.ts'
import { nextNumber, sumOf } from '../../order-rules/order.ts'
import { tillOf } from '../../order-rules/pay.ts'
import type { World } from '../../base/line.ts'
import { dayKey } from '../../fields/values.ts'
import { sealOf } from '../../trade/accord.ts'
import { buysOf, sidesOf, writes } from '../../trade/offset.ts'
import { partsOf } from '../../trade/parts.ts'
import { priceFor } from '../../trade/terms.ts'
import { versionOf } from '../../trade/versions.ts'
import { goodsOf, lineFor } from '../../till/goods.ts'
import { coins } from './goods.ts'
import { MAKERS } from './people.ts'
import { say } from './words.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000
/** Firms that exist nowhere: a legal name, a number, a street. */
const FIRM = (id: string, name: string, n: number) => ({ name: `${name} Ltd`, tax: `NW 40${n} ${100 + n * 37} 0${n}`, place: ({ hotel: '3 Harbour Walk, Wexmoor', lets: '22 Canal Street, Harrowby', asks: '9 Station Parade, Oakhollow' } as Record<string, string>)[id] ?? '7 Loom Street, Harrowby' })
export function tradeOf(held: Start, { now, lang, currency }: { now: number; lang: Lang; currency: string }): Partial<Start> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), at = (day: number, hour: number) => Math.min(now, midnight(now, day) + hour * HOUR), today = dayOf(now), last = (day: string, days: number) => { const on = new Date(`${day}T12:00`); on.setFullYear(on.getFullYear() + 1); on.setDate(on.getDate() + days); return dayKey(on.getTime()) }
  const world = (all: Start) => ({ all: (of: keyof Kinds) => all[of] ?? [], one: (of: keyof Kinds, id: string) => (all[of] as { id: string }[] | undefined)?.find((one) => one.id === id) }) as unknown as World
  const step = minorDigits(currency) === 0 ? 1000 : 100, whole = (cents: number) => Math.max(1, Math.round(cents / step)) * step
  const goods = (held.row ?? []).filter((one) => one.table === held.table?.[0]?.id), price = (n: number) => { const row = goods[n * 7 + 3], field = held.table?.find((one) => one.id === row?.table)?.sell?.price, had = row && field ? row.values[field] : undefined; return row && typeof had === 'number' ? { id: row.id, cents: whole(had * .82 * 10 ** minorDigits(currency)) } : undefined }
  const groups: PriceGroup[] = [{ id: 'g-trade', name: t('Trade', 'Khách sỉ'), less: '5', days: 14, is: 'dealer' }, { id: 'g-hotels', name: t('Hotels', 'Khách sạn'), less: '10', days: 30, is: 'firm' }, { id: 'g-chains', name: t('More than ten rooms', 'Trên mười phòng'), less: '15', days: 45, is: 'firm' }]
  const plans = [{ id: 'p-three', months: 3, first: '0', fee: '0' }, { id: 'p-six', months: 6, first: '20', fee: '4', least: coins(1500, currency) }], house: House = { ...held.house![0]!, groups, days: 14, plans, partners: { bps: 500 }, ahead: [{ id: 'ah-1', is: 'project', percent: '30' }] }
  // Each quote that went out says what it said, and the one of the customer below had one before it.
  const orders = held.order ?? [], open = debtors(world(held), today, []).filter((one) => one.currency === currency && one.row), sent = orders.filter((one) => one.state === 'draft' && one.quote?.step === 'sent' && one.row && one.lines.length > 1 && (one.quote.until ?? today) >= today), home = open.filter((one) => one.row!.values.kind === 'hotel').sort((a, z) => z.pieces.length - a.pieces.length || z.over - a.over)[0], main = sent.at(-1)
  const paidOff = orders.filter((one) => one.state === 'confirmed' && one.row?.startsWith('firm-') && !held.bill?.some((bill) => bill.order === one.id)).map((one) => ({ one, owes: tillOf(world(held)).order(one).owes })).filter(({ one, owes }) => owes > 0 && owes === sumOf(one).all).sort((a, z) => z.owes - a.owes)[0]?.one
  /** The customer with most bills open is the one with everything: a quote, an agreement and a page. */
  const wrote = (one: Order): Order => {
    if (one.id === paidOff?.id) { const parts = partsOf(sumOf(one).all, plans[0]!, currency, dayOf(one.at)); return parts ? { ...one, parts } : one }
    if (one.state !== 'draft' || one.quote?.step !== 'sent') return one
    const told = one.quote.told ?? one.at; if (one.id !== main?.id) return { ...one, quote: { ...one.quote, versions: [versionOf(one, one.by, told, dayOf(told), plans)] } }
    // The first said one more of the first thing, and the last line was not in it.
    const now_: Order = { ...one, ...(home ? { row: home.row!.id, who: home.name } : {}), quote: { ...one.quote, deposit: '30' } }, before: Order = { ...now_, quote: one.quote, lines: one.lines.slice(0, -1).map((line, n) => (n ? line : { ...line, count: line.count + 2 })) }, first = versionOf(before, one.by, told, dayOf(told), plans), after: Order = { ...now_, quote: { ...now_.quote!, versions: [first] } }
    return { ...after, quote: { ...after.quote!, told: Math.min(now, told + 20 * HOUR), versions: [first, versionOf(after, one.by, Math.min(now, told + 20 * HOUR), dayOf(told), plans)] } }
  }
  const firms = (held.row ?? []).filter((one) => one.id.startsWith('firm-')), name = (id: string) => String(firms.find((one) => one.id === id)?.values.name ?? ''), hotel = home?.row!.id ?? main?.row ?? firms[0]?.id, asks = firms.find((one) => one.id !== hotel && one.values.kind === 'hotel' && !open.some((each) => each.row!.id === one.id)), signs = firms.find((one) => one.values.kind === 'lets' && open.some((each) => each.row!.id === one.id && !each.over) && one.id !== hotel)
  // Whoever orders on a page of their own, whether or not they owe us something today.
  const dealer = signs ?? firms.find((one) => one.values.kind === 'lets' && one.id !== hotel && one.id !== asks?.id)
  const maker = MAKERS.map((one) => ({ id: one.id, ours: buysOf(world(held), one.id, currency, today).reduce((n, each) => n + each.owes, 0) })).sort((a, z) => z.ours - a.ours)[0], both = maker?.ours ? open.filter((one) => one.row!.id !== hotel && one.row!.id !== dealer?.id).sort((a, z) => Number(z.row!.values.kind === 'interiors') - Number(a.row!.values.kind === 'interiors') || a.pieces.length - z.pieces.length || z.owes - a.owes).find((one) => !one.pieces.some((piece) => piece.of !== 'bill')) : undefined
  const own = [price(0), price(1)].filter((one) => !!one), from = dayOf(midnight(now, -70)), base = { currency, by: 'bram' }
  const deal = (one: Pick<Accord, 'id' | 'number' | 'row' | 'from'> & Partial<Accord>, day: number): Accord => ({ ...base, who: name(one.row), until: last(one.from, -1), state: 'draft', at: at(day, 10), ...one })
  const signed = (one: Accord, by: string, day: number): Accord => { const seal = sealOf(one); return { ...one, state: 'signed', yes: { by: 'nora', at: at(day - 1, 15), seal }, signed: { name: by, at: at(day, 11), seal, from: '203.0.113.0' } } }
  const accord: Accord[] = [
    ...(hotel ? [signed(deal({ id: 'a-main', number: 'A0001', row: hotel, group: 'g-hotels', days: 30, limit: coins(12_000, currency), from, ...(own.length ? { prices: Object.fromEntries(own.map((one) => [one.id, one.cents])) } : {}), note: t('We bring it on the first round of the week.', 'Giao vào chuyến đầu tuần.') }, -72), 'Mara Ives', -70)] : []),
    ...(asks ? [{ ...deal({ id: 'a-asks', number: 'A0002', row: asks.id, group: 'g-chains', days: 45, limit: coins(20_000, currency), from: today }, -1), state: 'asks' as const }] : []),
    ...(signs ? [(() => { const one = deal({ id: 'a-sent', number: 'A0003', row: signs.id, group: 'g-trade', days: 30, from: today }, -2); return { ...one, state: 'sent' as const, yes: { by: 'nora', at: at(-1, 9), seal: sealOf(one) } } })()] : []),
  ]
  const kinds = { by: 'bram', at: at(-71, 10) }, buyer: Buyer[] = [
    ...(hotel ? [{ id: hotel, code: 'CHOTEL24', group: 'g-hotels', page: true, firm: FIRM('hotel', name(hotel), 1), people: [{ id: 'pe-1', name: 'Mara Ives', does: t('Runs the house', 'Quản lý khách sạn'), phone: '+44 20 7946 0711', email: 'mara.ives@example.com', main: true as const, yes: at(-71, 10) }, { id: 'pe-2', name: 'Nils Orme', does: t('Takes deliveries', 'Nhận hàng'), phone: '+44 20 7946 0712', yes: at(-40, 14) }], places: [{ id: 'at-1', kind: 'office' as const, name: t('Front desk', 'Lễ tân'), place: '3 Harbour Walk, Wexmoor', who: 'Mara Ives', phone: '+44 20 7946 0711' }, { id: 'at-2', kind: 'store' as const, name: t('Store room', 'Kho'), place: '3b Harbour Walk, gate 2, Wexmoor', who: 'Nils Orme', phone: '+44 20 7946 0712' }, { id: 'at-3', kind: 'site' as const, name: t('New wing', 'Khu mới'), place: '18 Pier Road, Saltmere', who: 'Olga Pike', phone: '+44 20 7946 0713' }], ...kinds }] : []),
    ...(asks ? [{ id: asks.id, code: 'CROOMS35', group: 'g-hotels', firm: FIRM('asks', name(asks.id), 2), ...kinds }] : []), ...(dealer ? [{ id: dealer.id, code: 'CSTAYS46', group: 'g-trade', page: true, firm: FIRM('lets', name(dealer.id), 3), people: [{ id: 'pe-1', name: 'Ada Quill', does: t('Buys for all flats', 'Mua hàng cho các căn hộ'), phone: '+44 20 7946 0731', email: 'ada.quill@example.com', main: true as const, yes: at(-30, 11) }], ...kinds }] : []),
    ...(both ? [{ id: both.row!.id, code: 'CSTUDI57', group: 'g-trade', seller: maker!.id, places: [{ id: 'at-1', kind: 'shop' as const, name: t('Studio', 'Xưởng'), place: '7 Loom Street, Harrowby', who: 'Hugo Fenn' }], ...kinds }] : []),
  ]
  // Somebody who sends us customers: two of them bought and paid. Their link is a page of ours, their share is worked out from those orders.
  const taken = new Set(buyer.map((one) => one.id)), paidBy = [...new Set(orders.filter((one) => one.state === 'over' && one.row && !one.back?.length && one.currency === currency && !taken.has(one.row) && one.at > at(-60, 0) && tillOf(world(held)).order(one).owes <= 0).map((one) => one.row!))].slice(-3), sends = firms.find((one) => one.values.kind === 'interiors' && !taken.has(one.id) && !paidBy.includes(one.id) && !open.some((each) => each.row!.id === one.id))
  if (sends && paidBy.length > 1) buyer.push({ id: sends.id, code: 'CSENDS68', is: 'seller', page: true, partner: { bps: 500, route: 'link-sends', before: [{ bps: 0, until: at(-62, 9) }] }, ...kinds }, ...paidBy.map((id, n): Buyer => ({ id, code: `CNEW7${n + 1}`, sent: [{ id: 'se-1', row: sends.id, by: 'bram', at: at(-61, 10) }], ...kinds })))
  const route: Route[] = sends && paidBy.length > 1 ? [{ id: 'link-sends', code: 'q7wsend', name: name(sends.id), to: '/s/', for: 'person', partner: sends.id, taps: Object.fromEntries(Array.from({ length: 24 }, (_, n) => [dayKey(at(-1 - 2 * n, 12)), 1 + (n * 5) % 4])), by: 'bram', at: at(-62, 9) }] : [], plain: Start = { ...held, house: [house], order: orders.map(wrote), accord, buyer, route }
  // A dealer sent an order from their page last night. One of its prices went up this morning.
  const asked = dealer ? goodsOf(world(plain)).flatMap((good) => { const now_ = priceFor(world(plain), dealer.id, good.id); return now_ && good.left && good.left > 6 && !good.piece ? [{ good, now: now_ }] : [] }).slice(4, 6) : []
  const lines = asked.map(({ good, now: now_ }, n) => ({ ...lineFor(good, n ? 2 : 4, n ? now_ : whole(now_ * .94)), id: `dl-${n + 1}` })), sentIn: Order[] = dealer && lines.length > 1 ? [{ id: 'dealer-1', number: nextNumber(orders.filter((one) => !one.drawer)), who: name(dealer.id), row: dealer.id, lines, saw: { at: at(-1, 20), prices: Object.fromEntries(lines.map((one) => [one.id, one.price])) }, taxIn: true, currency, state: 'draft', steps: [], note: t('Before Friday, please. Ring twice.', 'Giao trước thứ sáu giúp mình. Bấm chuông hai lần.'), from: 'trade', by: 'bram', at: at(-1, 20) }] : []
  const next: Start = { ...plain, order: [...plain.order!, ...sentIn] }
  if (!both) return next
  // Some of what they owe was set off already, agreed by somebody else than who proposed it; the rest is proposed.
  const sides = sidesOf(world(next), both.row!.id, maker!.id, currency, today), cents = coins(Math.max(1, Math.floor(Math.min(sides.theirs, sides.ours) / 3 / coins(1, currency))), currency), why = t('They delivered in the same month', 'Họ đã giao hàng trong cùng tháng')
  if (cents >= Math.min(sides.theirs, sides.ours)) return next
  const did: Offset = { id: 'off-1', number: 'S0001', row: both.row!.id, seller: maker!.id, who: both.name, cents, currency, was: sides, why, state: 'done', steps: [{ to: 'asks', by: 'bram', at: at(-3, 10), why }, { to: 'done', by: 'nora', at: at(-3, 16) }], by: 'bram', at: at(-3, 10) }, wrote_ = writes(world(next), did, 'nora', at(-3, 16)), done: Offset = { ...did, did: { pays: wrote_.pays.map((_, n) => `off-1-${n}`), bill: 'off-1-bill' } }
  const after: Start = { ...next, payment: [...(next.payment ?? []), ...wrote_.pays.map((one, n) => ({ ...one, id: `off-1-${n}` }))], bill: [...(next.bill ?? []), { ...wrote_.bill, id: 'off-1-bill', lines: wrote_.bill.lines.map((one, n) => ({ ...one, id: `l${n + 1}` })) }], offset: [done] }
  const left = sidesOf(world(after), both.row!.id, maker!.id, currency, today), rest = Math.min(left.theirs, left.ours); if (rest <= 0) return after
  const say_ = t('Then we are even for this year', 'Như vậy là hết nợ cho năm nay')
  return { ...after, offset: [done, { id: 'off-2', number: 'S0002', row: both.row!.id, seller: maker!.id, who: both.name, cents: rest, currency, was: left, why: say_, state: 'asks', steps: [{ to: 'asks', by: 'bram', at: at(0, 9), why: say_ }], by: 'bram', at: at(0, 9) }] }
}
