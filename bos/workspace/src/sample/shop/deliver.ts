// origin: siso build. What the made-up shop has on the road: who brings its parcels, what waits to be packed today, what is out, one that came back, and
// what carriers took at the door and still hold. Orders, amounts and names are those of the year, so it adds up with the money.
import type { Carrier, Chased, Held, Lang, Order, Parcel, ParcelState, Transit, Trip } from '../../base/model.ts'
import { cents } from '../../money/sums.ts'
import { tillOf } from '../../order-rules/pay.ts'
import type { World } from '../../base/line.ts'
import { lotsOf } from '../../stock/stock.ts'
import { freeIn } from '../../stock/lots.ts'
import { TABLE, taxOf } from './goods.ts'
import type { Buyer } from './people.ts'
import { say, STORES } from './words.ts'
import { calendarOf } from './availability.ts'
import { dayOf, midnight, type Way } from './year.ts'

const HOUR = 3_600_000, STREETS = ['Lantern Street', 'Orchard Row', 'Tern Lane', 'Mason Yard', 'Willow Bank', 'Chapel Hill', 'Saltmarsh Road', 'Fennel Close']
const SWIFT: Carrier = { id: 'swift', name: 'Swift Parcel', by: 'hand', days: 7, price: 690, track: 'https://swift-parcel.example/follow/{code}' }, HARBOUR: Carrier = { id: 'harbour', name: 'Harbour Couriers', by: 'hand', days: 14, price: 820 }
interface About { now: number; lang: Lang; currency: string; ways: ReadonlyMap<string, Way>; buyers: readonly Buyer[]; coins: (dollars: number) => number }

export function deliverOf(held: Held, { now, lang, currency, ways, buyers, coins }: About): Pick<Held, 'parcel' | 'transit' | 'order' | 'trip' | 'house'> {
  const crew = calendarOf(now), t = (en: string, vi: string) => say(lang, [en, vi]), all = held.order ?? [], towns = new Map(buyers.map((one) => [one.id, one.town])), at = (days: number, hour: number) => Math.min(now, midnight(now, days) + hour * HOUR)
  const placeOf = (order: Order) => { const n = Number(/\d+$/.exec(order.id)![0]); return `${(n * 7) % 90 + 1} ${STREETS[n % STREETS.length]}, ${towns.get(order.row ?? '') ?? 'Wexmoor'}` }, phoneOf = (order: Order) => `+44 20 7946 0${String(Number(/\d+$/.exec(order.id)![0]) % 900 + 100)}`
  const parcel: Parcel[] = [], transit: Transit[] = [], used = new Set<string>()
  const sent = (order: Order | undefined, carrier: Carrier | 'own', code: string, road: [to: ParcelState, at: number, why?: string][], more: Partial<Parcel> = {}) => {
    if (!order) return
    const id = `pc-${parcel.length + 1}`; used.add(order.id)
    parcel.push({ id, order: order.id, number: `${order.number}-1`, carrier: carrier === 'own' ? 'own' : carrier.id, ...(code ? { code } : {}), ...(carrier === 'own' ? { driver: crew.van(now) } : { fee: coins(carrier.price! / 100) }), state: road.at(-1)![0], steps: road.map(([to, when, why], n) => ({ id: `${id}-${n}`, to, on: dayOf(when), from: 'hand', by: crew.stands(n ? 'kofi' : 'mai', when), at: when, ...(why ? { why } : {}) })), to: { name: order.who, phone: phoneOf(order), place: placeOf(order) }, cod: 0, currency, by: crew.stands('mai', road[0]![1]), at: road[0]![1], ...more })
  }
  const packed = (order: Order | undefined, when: number): Partial<Parcel> => ({ picked: order?.lines.map((one) => one.id) ?? [], packed: { by: crew.stands('finn', when), at: when } }), over = (order: Order) => order.steps.findLast((one) => one.to === 'over')?.at ?? 0
  // Orders of last evening, to be paid at the door: one is packed for the van, two wait to be packed, one of them half picked, and two have no parcel yet.
  const world = { all: (of: string) => held[of as 'trip'] ?? [], one: (of: string, id: string) => (held[of as 'trip'] ?? []).find((one) => one.id === id) } as unknown as World, homes = buyers.filter((one) => !one.trade), table = (held.table ?? []).find((one) => one.id === TABLE), back = say(lang, STORES.back), trip: Trip[] = [], fresh: Order[] = []
  // What nobody bought for three months stays so: a task and a yes speak of it.
  const lately = new Set(all.filter((one) => one.state !== 'draft' && one.at > midnight(now, -90)).flatMap((one) => one.lines.map((line) => line.stock)))
  const lies = (held.row ?? []).filter((one) => one.table === table?.id && !one.bin && one.lots && lately.has(one.id)).flatMap((row) => { const cell = lotsOf(world, table, row, dayOf(now))?.cells.find((each) => each.place === back && freeIn(each) >= 6); return cell ? [{ row, batch: cell.batch.id }] : [] }), paper = Math.max(1000, ...all.map((one) => Number(/^[A-Z](\d+)$/.exec(one.number)?.[1] ?? 0)))
  for (const [n, many, day] of [[1, 2, 0], [2, 1, 0], [3, 3, 0], [4, 1, 1], [5, 2, 1]] as const) {
    const who = homes[(n * 17) % homes.length], took = [...new Set(Array.from({ length: many + lies.length }, (_, k) => lies[(n * 23 + (k < many ? k * 41 : k)) % lies.length]!))].slice(0, many), id = `od-${n}`, when = at(-1, 17 + n / 2); if (!who || !lies.length) break
    fresh.push({ id, number: `W${paper + n}`, who: who.name, row: who.id, lines: took.map(({ row }, k) => ({ id: `l${k + 1}`, words: String(row.values.name ?? ''), count: 1, price: cents(String(row.values.price ?? 0), currency), tax: taxOf(currency), stock: row.id })), taxIn: true, currency, state: n === 1 ? 'ready' : 'confirmed', steps: [{ id: `${id}-0`, to: 'confirmed', by: 'pip', at: when }, ...(n === 1 ? [{ id: `${id}-1`, to: 'ready' as const, by: crew.stands('finn', at(0, 8)), at: at(0, 8) }] : [])], day: dayOf(midnight(now, day)), from: 'web', by: 'pip', at: when })
    for (const [k, { row, batch }] of took.entries()) trip.push({ id: `td-${n}-${k}`, row: row.id, batch, do: 'keep', n: 1, on: dayOf(when), at: when, by: 'pip', place: back, order: id, who: who.name })
  }
  const owes = (order: Order | undefined) => order?.lines.reduce((n, one) => n + one.count * one.price, 0) ?? 0
  sent(fresh[0], 'own', '', [['made', at(0, 7)]], { ...packed(fresh[0], at(0, 8)), cod: owes(fresh[0]) }); sent(fresh[1], SWIFT, '', [['made', at(0, 7.5)]], { cod: owes(fresh[1]) }); sent(fresh[2], HARBOUR, '', [['made', at(0, 7.6)]], { cod: owes(fresh[2]), picked: ['l1'] })
  const open = all.filter((one) => (one.state === 'ready' || one.state === 'confirmed') && ways.get(one.id) === 'web'), [first, second] = open.filter((one) => one.state === 'ready')
  sent(first, 'own', '', [['made', at(-1, 15)]], packed(first, at(0, 8))); sent(second, SWIFT, '', [['made', at(-1, 16)]], { picked: second ? [second.lines[0]!.id] : [] })
  // On the road and at the door, the last ones first.
  const gone = all.filter((one) => one.state === 'over' && ways.get(one.id) === 'web' && now - over(one) > 4 * HOUR).sort((a, z) => over(z) - over(a)).slice(0, 12)
  gone.forEach((one, n) => {
    const day = Math.round((midnight(over(one)) - midnight(now)) / 86_400_000), left = over(one), carrier = n % 3 === 1 ? HARBOUR : SWIFT, code = `${carrier === SWIFT ? 'SP-882' : 'HC-22'}${String(47 - n)}`, made: [ParcelState, number][] = [['made', left - 3 * HOUR], ['taken', left]]
    if (n < 2) sent(one, carrier, code, made, packed(one, left - HOUR))
    else if (n < 4) sent(one, carrier, code, [...made, ['out', Math.min(now, left + 20 * HOUR)]], packed(one, left - HOUR))
    else if (n === 4) sent(one, carrier, code, [...made, ['out', Math.min(now, left + 20 * HOUR)], ['back', Math.min(now, left + 30 * HOUR), t('Nobody was home, three times', 'Ba lần không gặp khách')]], packed(one, left - HOUR))
    else sent(one, n % 4 ? carrier : 'own', n % 4 ? code : '', [...made, ['over', at(day + 1, 14)]], packed(one, left - HOUR))
  })
  // Paid at the door: what the trade customers still owe, taken by a carrier, one longer ago than it may keep it.
  const till = tillOf({ all: (of: string) => held[of as 'order'] ?? [], one: (of: string, id: string) => (held[of as 'order'] ?? []).find((one) => one.id === id) } as unknown as World), owed = new Set((held.transit ?? []).flatMap((one) => [one.order, one.bill]))
  // Who paid a part of it by bank pays the rest that way too, not at the door.
  const begun = new Set((held.payment ?? []).map((one) => one.order))
  const door = all.filter((one) => one.state === 'over' && ways.get(one.id) === 'trade' && !owed.has(one.id) && !begun.has(one.id)).map((order) => ({ order, owes: till.order(order).owes, days: Math.round((midnight(now) - midnight(over(order))) / 86_400_000) })).filter((one) => one.owes > 0 && one.days >= 1 && !till.order(one.order).bills?.some((bill) => owed.has(bill.id)))
  const chased = (id: string, days: number, how: Chased['how'], words: string, again?: number): Chased => ({ id, by: 'owen', at: at(days, 10), how, words, ...(again === undefined ? {} : { again: dayOf(midnight(now, again)) }) })
  const asks: [age: number, carrier: Carrier, code: string, chased: Chased[]][] = [[18, SWIFT, 'SP-88120', [chased('dc-1', -8, 'app', t('Asked in their app, no answer', 'Đã hỏi trên app, chưa trả lời')), chased('dc-2', -3, 'phone', t('They pay out on Friday.', 'Thứ sáu họ chuyển.'), 0)]], [9, HARBOUR, 'HC-2207', [chased('dc-3', -2, 'phone', t('They look into it.', 'Họ đang kiểm tra.'), 2)]], [6, SWIFT, 'SP-88164', []], [2, SWIFT, 'SP-88201', []], [12, HARBOUR, 'HC-2198', [chased('dc-4', -1, 'app', t('It is in the next payout', 'Nằm trong đợt trả tới'), 1)]]]
  for (const [age, carrier, code, said] of asks) {
    const one = door.filter((each) => !used.has(each.order.id)).sort((a, z) => Math.abs(a.days - age) - Math.abs(z.days - age))[0]; if (!one) continue
    const left = over(one.order), day = -Math.max(0, one.days - 1)
    sent(one.order, carrier, code, [['made', left - 3 * HOUR], ['taken', left], ['over', at(day, 11)]], { ...packed(one.order, left - HOUR), cod: one.owes })
    transit.push({ id: `sw-d${transit.length + 1}`, how: 'carrier', cents: one.owes, currency, order: one.order.id, holder: carrier.name, code, on: dayOf(left), by: 'finn', at: left, ...(said.length ? { chased: said.filter((each) => each.at > left) } : {}) })
  }
  const goes = new Set([...used, ...all.filter((one) => one.state === 'confirmed' || one.state === 'ready').filter((one) => ways.get(one.id) !== 'market').map((one) => one.id)])
  return { parcel, transit: [...(held.transit ?? []), ...transit], trip: [...(held.trip ?? []), ...trip], order: [...all, ...fresh].map((one) => (goes.has(one.id) || fresh.includes(one) ? { ...one, place: placeOf(one) } : one)), house: (held.house ?? []).map((one) => ({ ...one, carriers: [{ id: 'own', name: t('Kofi and the van', 'Xe của Kofi'), by: 'own', days: 1 }, { ...SWIFT, price: coins(6.9) }, { ...HARBOUR, price: coins(8.2) }] })) }
}
