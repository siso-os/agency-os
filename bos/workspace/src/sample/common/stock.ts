// origin: siso build. Descriptions, materials, costs, suppliers, pictures and stock ledger (batches, trips, slips) for the 24 items at Common's counter, matching the real sales in sample-till.ts.
import { minorDigits } from '@siso-blocks/bos'
import type { Batch, Held, Lang, Order, Store, StoreSlip, Trip } from '../../base/model.ts'
import { dayStart } from '../../base/words.ts'
import { dayKey } from '../../fields/values.ts'
import { daysOn } from '../../time/hours.ts'

export interface CounterMeta {
  cost: number
  low: number
  came: number
  /** Days ago the opening batch arrived (older creates real aged/slow stock). */
  age: number
  unit: [en: string, vi: string]
  from: string
  stuff?: [en: string, vi: string]
  size?: [en: string, vi: string]
  words?: [en: string, vi: string]
  /** Listed on the web shop. */
  online?: true
  /** Split part of opening stock to Back store. */
  back?: number
}

// Leave toastie, salad, quiche, tote and card without descriptions so Product words (#words) has real drafts and queued items.
export const COUNTER_META: Record<string, CounterMeta> = {
  espresso: { cost: 0.62, low: 20, came: 120, age: 8, unit: ['cup', 'ly'], from: 'seller-roast', stuff: ['House espresso beans', 'Hạt espresso nhà rang'], size: ['30 ml', '30 ml'], words: ['Short, syrupy double shot pulled from our house roast with cocoa and toasted nut notes.', 'Ly espresso đậm đặc từ hạt rang nhà làm, hậu vị ca cao và hạt rang.'], online: true },
  flat: { cost: 0.95, low: 20, came: 110, age: 8, unit: ['cup', 'ly'], from: 'seller-roast', stuff: ['Espresso, whole milk', 'Espresso, sữa tươi'], size: ['180 ml', '180 ml'], words: ['Velvety steamed milk poured over a double shot, balanced and smooth.', 'Sữa đánh mịn rót lên espresso kép, cân bằng và êm dịu.'], online: true },
  latte: { cost: 1.05, low: 20, came: 100, age: 8, unit: ['cup', 'ly'], from: 'seller-roast', stuff: ['Espresso, steamed milk', 'Espresso, sữa nóng'], size: ['260 ml', '260 ml'], words: ['Milky, comforting espresso drink finished with a light layer of foam.', 'Cà phê sữa nhẹ nhàng với lớp bọt sữa mịn phía trên.'], online: true },
  filter: { cost: 0.68, low: 15, came: 85, age: 10, unit: ['cup', 'ly'], from: 'seller-roast', stuff: ['Single-origin coffee', 'Cà phê single-origin'], size: ['250 ml', '250 ml'], words: ['Clean morning batch brew roasted light for bright fruit notes.', 'Cà phê pha lọc buổi sáng, rang sáng giữ vị trái cây dịu nhẹ.'], online: true },
  tea: { cost: 0.55, low: 15, came: 60, age: 18, unit: ['pot', 'ấm'], from: 'seller-drinks', stuff: ['Loose-leaf black tea', 'Trà đen lá rời'], size: ['400 ml', '400 ml'], words: ['A small ceramic pot of loose-leaf tea steeped to order, enough for two cups.', 'Ấm trà lá rời pha mới theo yêu cầu, đủ cho hai tách.'], online: true },
  choc: { cost: 1.15, low: 12, came: 55, age: 16, unit: ['cup', 'ly'], from: 'seller-drinks', stuff: ['Dark cocoa, milk', 'Ca cao đen, sữa'], size: ['260 ml', '260 ml'], words: ['Rich dark chocolate flakes melted into hot milk with no extra syrup.', 'Sô cô la đen đun chảy cùng sữa nóng, ít ngọt đậm vị ca cao.'], online: true },
  lemonade: { cost: 1.35, low: 12, came: 48, age: 14, unit: ['bottle', 'chai'], from: 'seller-drinks', stuff: ['Lemon, water, cane sugar', 'Chanh, nước, đường mía'], size: ['330 ml', '330 ml'], words: ['Cloudy still lemonade pressed from whole lemons, sharp and cold.', 'Nước chanh ép nguyên quả vị chua thanh, ướp lạnh sẵn.'], online: true },
  iced: { cost: 1.1, low: 12, came: 50, age: 10, unit: ['glass', 'ly'], from: 'seller-roast', stuff: ['Espresso, cold milk, ice', 'Espresso, sữa lạnh, đá'], size: ['300 ml', '300 ml'], words: ['Double espresso poured over ice and cold milk for warmer afternoons.', 'Espresso kép rót lên sữa lạnh và đá cho buổi chiều mát lành.'], online: true },
  apple: { cost: 1.05, low: 18, came: 96, age: 15, unit: ['bottle', 'chai'], from: 'seller-farm', stuff: ['Pressed orchard apples', 'Táo tươi ép'], size: ['330 ml', '330 ml'], words: ['Unfiltered cloudy apple juice from Marsh Lane Farm, bottled the week it is pressed.', 'Nước táo ép nguyên chất không lọc từ Marsh Lane Farm.'], online: true },
  water: { cost: 0.58, low: 24, came: 120, age: 21, unit: ['bottle', 'chai'], from: 'seller-drinks', stuff: ['Spring water', 'Nước suối thiên nhiên'], size: ['500 ml', '500 ml'], words: ['Chilled still spring water in a returnable glass bottle.', 'Nước suối không ga ướp lạnh trong chai thuỷ tinh.'], online: true },
  croissant: { cost: 1.02, low: 10, came: 36, age: 3, unit: ['piece', 'cái'], from: 'seller-bakes', stuff: ['Flour, cultured butter', 'Bột mì, bơ lên men'], size: ['85 g', '85 g'], words: ['All-butter laminated croissant baked by Old Mill Bakery and delivered warm at seven.', 'Bánh sừng bò bơ giòn nhiều lớp, giao nóng lúc bảy giờ sáng từ Old Mill Bakery.'], online: true },
  // Low stock intentionally: only 1–2 left after today's sales!
  bun: { cost: 1.2, low: 8, came: 8, age: 2, unit: ['piece', 'cái'], from: 'seller-bakes', stuff: ['Sweet dough, cinnamon, butter', 'Bột ngọt, quế, bơ'], size: ['110 g', '110 g'], words: ['Soft knotted bun rolled with Ceylon cinnamon and brown sugar, out of the oven at eight.', 'Bánh cuộn quế mềm thơm đường nâu, ra lò lúc tám giờ sáng.'], online: true },
  // Low stock intentionally!
  sour: { cost: 2.45, low: 6, came: 7, age: 2, unit: ['loaf', 'ổ'], from: 'seller-bakes', stuff: ['Flour, water, salt', 'Bột mì, nước, muối'], size: ['750 g', '750 g'], words: ['Three-day fermented country sourdough with a blistered crust and chewy crumb.', 'Bánh mì chua lên men ba ngày, vỏ giòn ruột dai.'], online: true },
  cookie: { cost: 0.74, low: 12, came: 48, age: 9, unit: ['piece', 'cái'], from: 'seller-oats', stuff: ['Rolled oats, butter, honey', 'Yến mạch, bơ, mật ong'], size: ['70 g', '70 g'], words: ['Golden oat cookie baked crisp at the edge with a pinch of sea salt.', 'Bánh quy yến mạch giòn viền, điểm chút muối biển.'], online: true },
  banana: { cost: 1.25, low: 8, came: 28, age: 5, unit: ['slice', 'miếng'], from: 'seller-bakes', stuff: ['Ripe bananas, walnuts, flour', 'Chuối chín, óc chó, bột'], size: ['120 g', '120 g'], words: ['Thick slice of toasted walnut banana bread, lightly sweetened.', 'Lát bánh chuối óc chó dày, ít ngọt, thơm vị chuối chín.'], online: true },
  soup: { cost: 2.3, low: 8, came: 26, age: 3, unit: ['bowl', 'tô'], from: 'seller-farm', stuff: ['Seasonal vegetables, stock', 'Rau củ theo mùa, nước dùng'], size: ['350 ml', '350 ml'], words: ['Hot seasonal vegetable soup simmered each morning and served with sourdough.', 'Súp rau củ nóng nấu mỗi sáng, dùng kèm bánh mì chua.'], online: true },
  toastie: { cost: 2.8, low: 6, came: 24, age: 4, unit: ['portion', 'phần'], from: 'seller-bakes', online: true },
  salad: { cost: 3.1, low: 6, came: 22, age: 3, unit: ['bowl', 'tô'], from: 'seller-farm', online: true },
  quiche: { cost: 2.55, low: 8, came: 24, age: 4, unit: ['slice', 'miếng'], from: 'seller-farm', online: true },
  beans: { cost: 18.4, low: 4, came: 18, age: 12, unit: ['kg', 'kg'], from: 'seller-roast', stuff: ['100% Arabica beans', '100% hạt Arabica'], size: ['By weight', 'Cân ký'], words: ['Seasonal house espresso and filter blend roasted in small batches every Monday.', 'Cà phê hạt rang mới mỗi thứ hai, bán theo cân mang về.'], online: true, back: 10 },
  granola: { cost: 4.25, low: 8, came: 32, age: 24, unit: ['bag', 'túi'], from: 'seller-oats', stuff: ['Oats, almonds, honey', 'Yến mạch, hạnh nhân, mật ong'], size: ['500 g', '500 g'], words: ['Slow-toasted oat granola with flaked almonds, pumpkin seeds and local honey.', 'Ngũ cốc yến mạch nướng chậm cùng hạnh nhân lát, hạt bí và mật ong.'], online: true, back: 16 },
  // Aged stock (>65 days) so Stock shows real slow-moving goods!
  mug: { cost: 5.6, low: 6, came: 36, age: 74, unit: ['piece', 'cái'], from: 'seller-pots', stuff: ['Glazed stoneware', 'Gốm nung men lì'], size: ['320 ml', '320 ml'], words: ['Wheel-thrown stoneware mug made ten minutes down the street by Kiln & Clay.', 'Cốc gốm xoay tay từ xưởng Kiln & Clay ngay gần bến cảng.'], online: true, back: 20 },
  tote: { cost: 3.35, low: 10, came: 40, age: 96, unit: ['bag', 'túi'], from: 'seller-bags', online: true, back: 24 },
  card: { cost: 0, low: 10, came: 50, age: 30, unit: ['card', 'thẻ'], from: 'seller-card', stuff: ['Printed cotton card', 'Thiệp giấy cotton'], size: ['A6', 'A6'] },
}

export const COMMON_STORES = (lang: Lang): Store[] =>
  lang === 'vi'
    ? [{ id: 'front', name: 'Quầy trước', line: '3 Harbour Street', main: true }, { id: 'back', name: 'Kho sau', line: 'Sân sau, Harbour Street' }]
    : [{ id: 'front', name: 'Front counter', line: '3 Harbour Street', main: true }, { id: 'back', name: 'Back store', line: 'Rear yard, Harbour Street' }]

export function counterStock(
  currency: string,
  lang: Lang,
  orders: readonly Order[],
  by = 'marcus',
): Pick<Held, 'batch' | 'trip' | 'slip'> & { levels: Map<string, number> } {
  const small = minorDigits(currency) === 0
  const cents = (n: number) => (small ? Math.round(n * 10) * 1000 : Math.round(n * 100))
  const today = dayStart(Date.now())
  const at = (days: number, hour = 8) => Math.min(Date.now() - 60_000, daysOn(today, days) + hour * 3_600_000)
  const on = (days: number) => dayKey(daysOn(today, days) + 43_200_000)
  const frontName = COMMON_STORES(lang)[0]!.name
  const backName = COMMON_STORES(lang)[1]!.name

  const batch: Batch[] = []
  const trip: Trip[] = []
  const levels = new Map<string, number>()

  // Sold units by item id from real completed till orders (minus nothing for burnt returns — counted as waste).
  const soldBy = new Map<string, { order: Order; count: number }[]>()
  for (const order of orders) {
    if (order.state !== 'over') continue
    for (const line of order.lines) {
      if (!line.stock?.startsWith('shop-')) continue
      const list = soldBy.get(line.stock) ?? []
      list.push({ order, count: line.count })
      soldBy.set(line.stock, list)
    }
  }

  let tripSeq = 1
  for (const [id, meta] of Object.entries(COUNTER_META)) {
    const rowId = `shop-${id}`
    const batchId = `cb-${id}`
    const cameDay = on(-meta.age)
    const cameAt = at(-meta.age, 7.5)
    batch.push({ id: batchId, row: rowId, code: `C-${id.slice(0, 3).toUpperCase()}`, came: cameDay, cents: cents(meta.cost), from: meta.from, by, at: cameAt })
    trip.push({ id: `ct-${tripSeq++}`, row: rowId, batch: batchId, do: 'in', n: meta.came, on: cameDay, at: cameAt, by, place: frontName })
    if (meta.back) {
      trip.push({ id: `ct-${tripSeq++}`, row: rowId, batch: batchId, do: 'move', n: meta.back, on: on(-Math.max(1, meta.age - 1)), at: at(-Math.max(1, meta.age - 1), 9), by, place: frontName, to: backName })
    }
    let left = meta.came
    for (const { order, count } of soldBy.get(rowId) ?? []) {
      const orderDay = dayKey(order.at)
      trip.push({ id: `ct-${tripSeq++}`, row: rowId, batch: batchId, do: 'out', n: count, on: orderDay, at: order.at, by: order.by, place: frontName, order: order.id, why: lang === 'vi' ? 'bán' : 'sold' })
      left = Math.round((left - count) * 1000) / 1000
    }
    levels.set(rowId, Math.max(0, left))
  }

  const slip: StoreSlip[] = [
    {
      id: 'sl-c-out', number: 'OUT000001', do: 'out', state: 'done', why: 'waste', store: frontName,
      note: lang === 'vi' ? 'Bánh chuối mẻ chiều bị cháy cạnh' : 'Burnt slice returned from counter',
      lines: [{ row: 'shop-banana', words: lang === 'vi' ? 'Bánh chuối' : 'Banana bread', n: 1 }],
      steps: [{ to: 'done', by: 'hana', at: at(-1, 15) }], by: 'hana', at: at(-1, 15),
    },
    {
      id: 'sl-c-count', number: 'CNT000001', do: 'count', state: 'done', store: frontName,
      note: lang === 'vi' ? 'Kiểm kê sáng đầu tuần' : 'Morning shelf check',
      lines: [{ row: 'shop-sour', words: lang === 'vi' ? 'Bánh mì chua' : 'Sourdough loaf', n: levels.get('shop-sour') ?? 3, was: levels.get('shop-sour') ?? 3 }],
      steps: [{ to: 'done', by: 'marcus', at: at(-2, 8) }], by: 'marcus', at: at(-2, 8),
    },
    {
      id: 'sl-c-move', number: 'TRN000001', do: 'carry', state: 'done', store: backName, to: frontName,
      note: lang === 'vi' ? 'Bổ sung cốc gốm ra quầy trước' : 'Restocked mugs at the front counter',
      lines: [{ row: 'shop-mug', words: lang === 'vi' ? 'Cốc Harbour' : 'Harbour mug', n: 6 }],
      steps: [{ to: 'done', by: 'marcus', at: at(-3, 9) }], by: 'marcus', at: at(-3, 9),
    },
  ]

  return { batch, trip, slip, levels }
}
