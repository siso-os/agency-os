// origin: siso build. Deliveries at Common: carriers, parcels tied strictly to real orders in sample-orders.ts, and one carrier COD hold matching Orchard Clinic's real unpaid balance.
import { minorDigits } from '@siso-blocks/bos'
import type { Carrier, Held, Lang, Order, Parcel, ParcelState, Transit } from '../../base/model.ts'
import { dayStart } from '../../base/words.ts'
import { tillOf } from '../../order-rules/pay.ts'
import type { World } from '../../base/line.ts'
import { dayKey } from '../../fields/values.ts'
import { daysOn } from '../../time/hours.ts'

const HOUR = 3_600_000
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

const PLACES: Record<string, [place: string, phone: string]> = {
  'o-quarry': ['Quarry Lane, Gate B, London E14 9QZ', '+44 20 7946 0116'],
  'o-lantern': ['77 Dock Street, London E1 8JP', '+44 20 7946 0113'],
  'o-fjord': ['Bryggen 11, Bergen 5003', '+44 20 7946 0112'],
  'o-mira': ['14 Print Yard, London E2 7AA', '+44 20 7946 0115'],
  'o-orchard': ['18 Orchard Row, Bristol BS1 4TT', '+44 20 7946 0114'],
  'o-tideway': ['9 Boatyard Slip, London E14 8RT', '+44 20 7946 0117'],
  'o-northline': ['4 Quay House, Oslo 0150', '+44 20 7946 0110'],
}

export function deliverOf(held: Held, currency: string, lang: Lang = 'en'): Pick<Held, 'parcel' | 'transit' | 'order'> & { carriers: Carrier[] } {
  const now = Date.now()
  const today = dayStart(now)
  const at = (days: number, hour: number) => Math.min(now - 60_000, daysOn(today, days) + hour * HOUR)
  const on = (days: number) => dayKey(daysOn(today, days) + 12 * HOUR)
  const small = minorDigits(currency) === 0
  const fee = (usd: number, vnd: number) => (small ? vnd : usd)

  const swift: Carrier = { id: 'swift', name: 'Swift Parcel', by: 'hand', days: 7, price: fee(690, 35_000), track: 'https://swift-parcel.example/follow/{code}' }
  const harbour: Carrier = { id: 'harbour', name: 'Harbour Couriers', by: 'hand', days: 14, price: fee(820, 42_000) }
  const carriers: Carrier[] = [{ id: 'own', name: say(lang, 'Linh and the van', 'Xe tải nhỏ (Linh)'), by: 'own', days: 1 }, swift, harbour]

  const allOrders = held.order ?? []
  const byId = new Map(allOrders.map((o) => [o.id, o]))
  const world = {
    all: (of: string) => held[of as 'order'] ?? [],
    one: (of: string, id: string) => (held[of as 'order'] ?? []).find((one) => (one as { id: string }).id === id),
  } as unknown as World
  const till = tillOf(world)
  const owesOf = (o: Order) => Math.max(0, till.order(o).owes)

  const parcel: Parcel[] = []
  const add = (orderId: string, carrier: Carrier | 'own', code: string, road: [to: ParcelState, when: number, why?: string][], more: Partial<Parcel> = {}) => {
    const o = byId.get(orderId)
    if (!o) return
    const [place, phone] = PLACES[orderId] ?? ['3 Harbour Street, London E14 9QT', '+44 20 7946 0118']
    const id = `pc-c${parcel.length + 1}`
    parcel.push({
      id, order: o.id, number: `${o.number}-1`,
      carrier: carrier === 'own' ? 'own' : carrier.id,
      ...(code ? { code } : {}),
      ...(carrier === 'own' ? { driver: 'linh' } : { fee: carrier.price! }),
      state: road.at(-1)![0],
      steps: road.map(([to, when, why], n) => ({ id: `${id}-${n}`, to, on: dayKey(when), from: 'hand', by: n ? 'marcus' : 'priya', at: when, ...(why ? { why } : {}) })),
      to: { name: o.who, phone, place },
      cod: 0, currency: o.currency, by: 'marcus', at: road[0]![1],
      ...more,
    })
  }
  const packed = (o: Order | undefined, when: number): Partial<Parcel> => ({ picked: o?.lines.map((l) => l.id) ?? [], packed: { by: 'marcus', at: when } })

  // 1. Quarry & Sons (ready, today 11:00) — packed, own van, already paid by transfer.
  add('o-quarry', 'own', '', [['made', at(0, 7.5)]], packed(byId.get('o-quarry'), at(0, 8)))
  // 2. Lantern Foods (ready, due YESTERDAY -> LATE) — half picked, waiting to finish packing.
  const lantern = byId.get('o-lantern')
  if (lantern) add('o-lantern', swift, '', [['made', at(-1, 16)]], { picked: ['a'], cod: owesOf(lantern) })
  // 3. Fjord Supply (confirmed, due today 15:30) — deposit paid, rest on delivery.
  const fjord = byId.get('o-fjord')
  if (fjord) add('o-fjord', harbour, '', [['made', at(-1, 14)]], { cod: owesOf(fjord) })
  // 4. Mira Print (confirmed, due +2) — waiting to pick.
  add('o-mira', swift, '', [['made', at(-1, 11)]])
  // 5. Orchard Clinic (over, due -4) — out with Swift Parcel, COD matches unpaid balance!
  const orchard = byId.get('o-orchard')
  const orchardCod = orchard ? owesOf(orchard) : 0
  if (orchard) add('o-orchard', swift, 'SP-44109', [['made', at(-5, 16)], ['taken', at(-4, 9)], ['out', at(-3, 8)]], { ...packed(orchard, at(-5, 17)), cod: orchardCod })
  // 6. Tideway Boats (over, due -6) — delivered by own van.
  add('o-tideway', 'own', '', [['made', at(-7, 13)], ['taken', at(-6, 9)], ['over', at(-6, 13)]], packed(byId.get('o-tideway'), at(-7, 14)))
  // 7. Northline (over, due -10) — delivered by Harbour Couriers.
  add('o-northline', harbour, 'HC-10824', [['made', at(-11, 15)], ['taken', at(-10, 9)], ['over', at(-10, 16)]], packed(byId.get('o-northline'), at(-11, 16)))

  const transit: Transit[] = []
  if (orchard && orchardCod > 0) {
    transit.push({
      id: 'tr-orchard', how: 'carrier', cents: orchardCod, currency: orchard.currency, order: orchard.id,
      holder: swift.name, code: 'SP-44109', on: on(-4), by: 'marcus', at: at(-4, 9),
      chased: [{ id: 'ch-1', by: 'tom', at: at(-1, 10), how: 'app', words: say(lang, 'They settle COD payouts every Friday.', 'Bên vận chuyển đối soát thu hộ mỗi thứ sáu.'), again: on(2) }],
    })
  }

  const order = allOrders.map((o) => (PLACES[o.id] ? { ...o, place: PLACES[o.id]![0] } : o))
  return { parcel, transit: [...(held.transit ?? []), ...transit], order, carriers }
}
