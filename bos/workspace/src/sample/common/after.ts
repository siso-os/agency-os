// origin: siso build. After-sales at Common: claims tied to real orders and real customers, two site errands on the calendar, and a warranty rule on hardware and mugs.
import type { Claim, Day, Errand, Held, Lang, Order, Row } from '../../base/model.ts'
import { coverOf } from '../../after/sold.ts'
import { titleFor, usualSteps } from '../../after/errand.ts'
import { dayStart } from '../../base/words.ts'
import type { World } from '../../base/line.ts'
import { dayKey } from '../../fields/values.ts'
import { daysOn } from '../../time/hours.ts'

const HOUR = 3_600_000
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

export function afterOf(held: Held, lang: Lang = 'en'): Pick<Held, 'row' | 'claim' | 'errand' | 'day'> {
  const now = Date.now()
  const today = dayStart(now)
  const at = (days: number, hour: number) => Math.min(now - 60_000, daysOn(today, days) + hour * HOUR)
  const on = (days: number) => dayKey(daysOn(today, days) + 12 * HOUR)
  const vi = lang === 'vi'

  // Add warranty months on the mug, hardware sensor, and coffee beans (sold from storeroom/counter).
  const WARRANTY: Record<string, number> = { 'shop-mug': 12, sensor: 24 }
  const rows: Row[] = (held.row ?? []).map((one) => (WARRANTY[one.id] ? { ...one, after: { ...one.after, months: WARRANTY[one.id] } } : one))
  const byId = new Map(rows.map((one) => [one.id, one]))
  const orders = new Map((held.order ?? []).map((one) => [one.id, one]))
  const world = {
    all: (of: string) => (of === 'row' ? rows : held[of as 'order'] ?? []),
    one: (of: string, id: string) => (of === 'row' ? byId.get(id) : of === 'order' ? orders.get(id) : (held[of as 'order'] ?? []).find((x) => (x as { id: string }).id === id)),
  } as unknown as World

  const phoneOf = (rowId: string | undefined) => {
    const p = rowId ? byId.get(rowId)?.values.phone : undefined
    return p ? { phone: String(p) } : {}
  }
  const cover = (orderId: string | undefined, lineId: string | undefined, goodId: string | undefined, day: string) =>
    coverOf(world, { ...(orderId ? { order: orderId } : {}), ...(lineId ? { line: lineId } : {}), ...(goodId ? { good: goodId } : {}) }, day)

  const order = (id: string): Order | undefined => orders.get(id)
  const claim: Claim[] = []

  // 1. Tideway Boats (o-tideway): boat name lettering peeling -> waiting on parts.
  const tide = order('o-tideway')
  if (tide) {
    claim.push({
      id: 'cl-1', number: '1001', who: tide.who, ...(tide.row ? { row: tide.row } : {}), ...phoneOf(tide.row),
      what: say(lang, 'Boat names, cut letters', 'Chữ cắt dán tên thuyền'),
      order: tide.id, line: 'a',
      words: say(lang, 'One letter started lifting after the first wash.', 'Một chữ bị bong mép sau lần rửa đầu tiên.'),
      state: 'parts',
      cover: cover(tide.id, 'a', undefined, on(-3)),
      steps: [
        { id: 'cl-1-0', to: 'in', by: 'hana', at: at(-3, 10) },
        { id: 'cl-1-1', to: 'seen', by: 'marcus', at: at(-2, 11) },
        { id: 'cl-1-2', to: 'parts', by: 'marcus', at: at(-2, 14), why: say(lang, 'Fresh vinyl sheet ordered from Threadneedle Print', 'Đang chờ decal mới từ Threadneedle Print') },
      ],
      day: on(3), whose: 'marcus', lies: say(lang, 'Workshop bench 1', 'Bàn xưởng 1'),
      key: 'common-claim-1001-tideway', by: 'hana', at: at(-3, 10),
    })
  }

  // 2. Northline (o-northline): lanyard clip snapped -> asked on web, waiting for yes!
  const north = order('o-northline')
  if (north) {
    claim.push({
      id: 'cl-2', number: '1002', who: north.who, ...(north.row ? { row: north.row } : {}), ...phoneOf(north.row),
      what: say(lang, 'Lanyards (order 1032)', 'Dây đeo thẻ (đơn 1032)'),
      order: north.id, line: 'b',
      words: say(lang, 'Three lanyard clips snapped in the first week.', 'Ba móc dây đeo bị gãy trong tuần đầu.'),
      state: 'asked', web: true,
      cover: cover(north.id, 'b', undefined, on(0)),
      steps: [{ id: 'cl-2-0', to: 'asked', by: '', at: at(0, 7) }],
      key: 'common-claim-1002-northline', by: 'hana', at: at(0, 7),
    })
  }

  // 3. Orchard Clinic (o-orchard): card stand wobbles -> seen, quote waiting for customer yes.
  const orchard = order('o-orchard')
  if (orchard) {
    claim.push({
      id: 'cl-3', number: '1003', who: orchard.who, ...(orchard.row ? { row: orchard.row } : {}), ...phoneOf(orchard.row),
      what: say(lang, 'Card stand', 'Kệ đựng thẻ hẹn'),
      order: orchard.id, line: 'b',
      words: say(lang, 'One corner chip after being dropped on the desk.', 'Bị sứt góc sau khi làm rơi xuống bàn.'),
      state: 'seen',
      cover: cover(orchard.id, 'b', undefined, on(-1)),
      fault: { why: say(lang, 'Impact damage on the base corner', 'Vết va đập ở góc đế kệ'), by: 'marcus', at: at(-1, 15) },
      quote: { lines: [{ id: 'cl-3-q', words: say(lang, 'Replace stand base and re-sand', 'Thay đế kệ mới và đánh bóng lại'), count: 1, price: 1800 }], currency: orchard.currency, by: 'marcus', at: at(-1, 15.5) },
      steps: [
        { id: 'cl-3-0', to: 'in', by: 'hana', at: at(-2, 9) },
        { id: 'cl-3-1', to: 'seen', by: 'marcus', at: at(-1, 15) },
      ],
      day: on(4), whose: 'marcus', lies: say(lang, 'Shelf 2', 'Kệ 2'),
      key: 'common-claim-1003-orchard', by: 'hana', at: at(-2, 9),
    })
  }

  // 4. Northline sensor (storeroom serial sp-1) -> in workshop, due TODAY (late/today check).
  claim.push({
    id: 'cl-4', number: '1004', who: 'Northline', row: 'northline', ...phoneOf('northline'),
    what: say(lang, 'Site sensor FS-2041', 'Cảm biến hiện trường FS-2041'),
    good: 'sensor', piece: 'sp-1',
    words: say(lang, 'Stops logging when carried into the basement.', 'Mất tín hiệu ghi nhận khi mang xuống tầng hầm.'),
    state: 'in',
    cover: cover(undefined, undefined, 'sensor', on(-1)),
    steps: [{ id: 'cl-4-0', to: 'in', by: 'priya', at: at(-1, 13) }],
    day: on(0), whose: 'leo', lies: say(lang, 'Locker 2', 'Tủ khoá 2'),
    key: 'common-claim-1004-sensor', by: 'priya', at: at(-1, 13),
  })

  // 5. Harbour mug from till sale-6 -> ready for pickup.
  const mugSale = order('sale-6')
  if (mugSale) {
    const mugLine = mugSale.lines.find((one) => one.stock === 'shop-mug')
    claim.push({
      id: 'cl-5', number: '1005', who: say(lang, 'Walk-in customer (1-0006)', 'Khách lẻ tại quầy (1-0006)'),
      what: say(lang, 'Harbour mug', 'Cốc gốm Harbour'),
      good: 'shop-mug', order: mugSale.id, ...(mugLine ? { line: mugLine.id } : {}),
      words: say(lang, 'Hairline crack near the handle.', 'Vết nứt nhỏ gần quai cầm.'),
      state: 'ready', end: 'replaced',
      cover: cover(mugSale.id, mugLine?.id, 'shop-mug', on(-2)),
      steps: [
        { id: 'cl-5-0', to: 'in', by: 'hana', at: at(-2, 16) },
        { id: 'cl-5-1', to: 'seen', by: 'marcus', at: at(-1, 10) },
        { id: 'cl-5-2', to: 'ready', by: 'marcus', at: at(0, 8), end: 'replaced' },
      ],
      whose: 'hana', lies: say(lang, 'Behind front counter', 'Sau quầy thu ngân'),
      key: 'common-claim-1005-mug', by: 'hana', at: at(-2, 16),
    })
  }

  // 6. Orchard Clinic appointment cards (o-orchard) -> done & returned.
  if (orchard) {
    claim.push({
      id: 'cl-6', number: '1006', who: orchard.who, ...(orchard.row ? { row: orchard.row } : {}), ...phoneOf(orchard.row),
      what: say(lang, 'Appointment cards (first box)', 'Thiệp hẹn khám (hộp đầu)'),
      order: orchard.id, line: 'a',
      words: say(lang, 'Outer box arrived damp; top 50 cards curled.', 'Thùng ngoài bị ẩm, 50 tấm đầu cong mép.'),
      state: 'back', end: 'replaced',
      cover: cover(orchard.id, 'a', undefined, on(-4)),
      steps: [
        { id: 'cl-6-0', to: 'in', by: 'hana', at: at(-4, 12) },
        { id: 'cl-6-1', to: 'ready', by: 'marcus', at: at(-3, 15), end: 'replaced' },
        { id: 'cl-6-2', to: 'back', by: 'linh', at: at(-2, 11), end: 'replaced' },
      ],
      whose: 'linh',
      key: 'common-claim-1006-cards', by: 'hana', at: at(-4, 12),
    })
  }

  // Two scheduled errands tied to real calendar days.
  const day: Day[] = []
  const errand: Errand[] = []
  const quarry = order('o-quarry')
  if (quarry) {
    const start = daysOn(today, 2) + 10 * HOUR
    day.push({ id: 'e-fit-quarry', title: titleFor(vi, 'fit', say(lang, 'Safety signs, outdoor', 'Biển an toàn ngoài trời'), quarry.who), start, end: start + 2 * HOUR, people: ['marcus', 'linh'], place: say(lang, 'Quarry Lane yard, gate B', 'Sân Quarry Lane, cổng B'), tone: 'info', by: 'priya', books: ['van'] })
    errand.push({
      id: 'er-1', number: '1001', what: 'fit', about: say(lang, 'Safety signs, outdoor (40 pcs)', 'Biển an toàn ngoài trời (40 tấm)'),
      who: quarry.who, ...(quarry.row ? { row: quarry.row } : {}), ...phoneOf(quarry.row),
      place: say(lang, 'Quarry Lane yard, gate B', 'Sân Quarry Lane, cổng B'),
      day: 'e-fit-quarry', order: quarry.id,
      note: say(lang, 'Ask for Helen at the gate. Bring masonry plugs.', 'Hỏi cô Helen ở cổng. Mang theo tắc kê tường.'),
      steps: usualSteps('fit', vi).map((s) => ({ ...s })), answers: {}, state: 'open',
      trail: [{ id: 'er-1-0', to: 'open', by: 'priya', at: at(-1, 14) }],
      key: 'common-errand-1001-quarry', by: 'priya', at: at(-1, 14),
    })
  }
  if (north) {
    const start = daysOn(today, 1) + 14 * HOUR
    day.push({ id: 'e-check-north', title: titleFor(vi, 'mend', say(lang, 'Site sensor FS-2041', 'Cảm biến FS-2041'), north.who), start, end: start + HOUR, people: ['leo'], place: say(lang, '4 Quay House, Oslo (remote check)', '4 Quay House, Oslo (kiểm tra từ xa)'), tone: 'warn', by: 'priya' })
    errand.push({
      id: 'er-2', number: '1002', what: 'mend', about: say(lang, 'Site sensor FS-2041', 'Cảm biến hiện trường FS-2041'),
      who: north.who, ...(north.row ? { row: north.row } : {}), ...phoneOf(north.row),
      place: say(lang, '4 Quay House (basement test)', '4 Quay House (kiểm tra tầng hầm)'),
      day: 'e-check-north', order: north.id, claim: 'cl-4', good: 'sensor', piece: 'sp-1',
      note: say(lang, 'Check firmware retry when signal drops.', 'Kiểm tra lưu dữ liệu tạm khi mất sóng.'),
      steps: usualSteps('mend', vi).map((s) => ({ ...s })), answers: {}, state: 'open',
      trail: [{ id: 'er-2-0', to: 'open', by: 'priya', at: at(0, 8) }],
      key: 'common-errand-1002-north', by: 'priya', at: at(0, 8),
    })
  }

  return { row: rows, claim, errand, day: [...(held.day ?? []), ...day] }
}
