// origin: siso build. A home and kitchen shop for looking at Products and Stock: fifty things of made-up brands, four places they are sold at, three
// places they lie at, and the comings and goings of a quarter. It is not part of the workspace: whoever wants to look around pours it in.
import { ean13Check, minorDigits } from '@siso-blocks/bos'
import type { Batch, Held, Lang, Row, Store, Table, Trip } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { dayKey } from './fields/values.ts'

type Kind = 'pan' | 'pot' | 'knife' | 'box' | 'glass' | 'bed' | 'light' | 'clean'
const KINDS: [Kind, string, string, string][] = [['pan', 'Pans', 'Chảo', 'PN'], ['pot', 'Pots', 'Nồi', 'PT'], ['knife', 'Knives and boards', 'Dao và thớt', 'KN'], ['box', 'Food boxes', 'Hộp trữ', 'BX'], ['glass', 'Glasses and cups', 'Ly và cốc', 'GL'], ['bed', 'Bed and bath', 'Phòng ngủ, phòng tắm', 'BB'], ['light', 'Light', 'Đèn', 'LT'], ['clean', 'Cleaning', 'Dọn dẹp', 'CL']]
/** Name, maker, kind, price in pounds, how many came, how many go in a month, the days since the last batch, and what is left out of it. */
type Good = [en: string, vi: string, maker: string, kind: Kind, price: number, came: number, month: number, days: number, less?: string]
const GOODS: Good[] = [
  ['Steel pot, 24 cm', 'Nồi inox 24 cm', 'Kelmora', 'pot', 49, 18, 9, 61, 'sold'], ['Vacuum flask, 500 ml', 'Bình giữ nhiệt 500 ml', 'Lumdal', 'glass', 19.5, 24, 12, 58, 'sold brand'], ['Fast kettle, 1.7 l', 'Ấm đun siêu tốc 1,7 l', 'Brinholt', 'pot', 32, 12, 6, 60, 'sold words'], ['Hot air fryer, 5 l', 'Nồi chiên không dầu 5 l', 'Brinholt', 'pot', 84, 8, 4, 59, 'sold'], ['Everyday pan, 28 cm', 'Chảo chống dính 28 cm', 'Tavoque', 'pan', 36, 20, 10, 57, 'sold group'], ['Searing pan, 26 cm', 'Chảo áp chảo 26 cm', 'Kelmora', 'pan', 64.5, 10, 5, 62, 'sold code'],
  ['Everyday pan, 26 cm', 'Chảo chống dính 26 cm', 'Tavoque', 'pan', 31, 50, 14, 12], ['Everyday pan, 30 cm', 'Chảo chống dính 30 cm', 'Tavoque', 'pan', 42.9, 48, 9, 12], ['Stone griddle, 28 cm', 'Chảo nướng vân đá 28 cm', 'Tavoque', 'pan', 49.9, 30, 5, 26], ['Knife set, 6 pieces', 'Bộ dao 6 món', 'Kelmora', 'knife', 64.9, 26, 6, 26], ['Beech board', 'Thớt gỗ sồi', 'Kelmora', 'knife', 18.9, 52, 8, 26], ['Freezer tray', 'Khay trữ đông', 'Ostrevi', 'box', 11.9, 60, 16, 26],
  ['Six water glasses', 'Bộ 6 ly thuỷ tinh', 'Lumdal', 'glass', 25.9, 40, 13, 33], ['Three-layer pot, 22 cm', 'Nồi inox 3 đáy 22 cm', 'Kelmora', 'pot', 72.9, 14, 7, 40], ['Three-layer pot, 18 cm', 'Nồi inox 3 đáy 18 cm', 'Kelmora', 'pot', 58, 22, 4, 40], ['Steam basket', 'Xửng hấp inox', 'Kelmora', 'pot', 23.5, 34, 3, 71], ['Pressure cooker, 6 l', 'Nồi áp suất 6 l', 'Brinholt', 'pot', 119, 9, 2, 45], ['Soup ladle', 'Muôi canh inox', 'Kelmora', 'pot', 7.8, 80, 21, 19],
  ['Wok, 32 cm', 'Chảo sâu lòng 32 cm', 'Tavoque', 'pan', 46, 24, 7, 33], ['Pancake pan, 24 cm', 'Chảo làm bánh 24 cm', 'Tavoque', 'pan', 27.5, 26, 0, 134], ['Small egg pan', 'Chảo trứng mini', 'Tavoque', 'pan', 14.9, 44, 11, 18], ['Bread knife', 'Dao cắt bánh mì', 'Kelmora', 'knife', 21, 30, 4, 48], ['Paring knife', 'Dao gọt hoa quả', 'Kelmora', 'knife', 9.9, 70, 18, 22], ['Knife sharpener', 'Dụng cụ mài dao', 'Kelmora', 'knife', 16.5, 28, 3, 52, 'words'],
  ['Bamboo board, large', 'Thớt tre cỡ lớn', 'Ostrevi', 'knife', 24, 18, 0, 118, 'words'], ['Glass boxes, set of 4', 'Bộ 4 hộp thuỷ tinh', 'Ostrevi', 'box', 34.5, 46, 15, 15], ['Glass box, 1 l', 'Hộp thuỷ tinh 1 l', 'Ostrevi', 'box', 9.8, 90, 28, 15], ['Lunch box, 2 layers', 'Hộp cơm 2 tầng', 'Ostrevi', 'box', 17.9, 38, 9, 29], ['Cereal jar, 2 l', 'Hũ ngũ cốc 2 l', 'Ostrevi', 'box', 13.4, 40, 2, 88], ['Spice jars, set of 8', 'Bộ 8 hũ gia vị', 'Ostrevi', 'box', 22, 25, 5, 41],
  ['Coffee cup, 200 ml', 'Cốc cà phê 200 ml', 'Lumdal', 'glass', 8.5, 96, 26, 21], ['Tea pot with sieve', 'Ấm trà có lọc', 'Lumdal', 'glass', 28, 20, 4, 37], ['Wine glasses, set of 2', 'Bộ 2 ly vang', 'Lumdal', 'glass', 19, 32, 0, 149], ['Travel cup, 350 ml', 'Cốc giữ nhiệt 350 ml', 'Lumdal', 'glass', 16.9, 54, 17, 14], ['Water jug, 1.5 l', 'Bình nước 1,5 l', 'Lumdal', 'glass', 15.2, 22, 6, 30], ['Linen sheet, double', 'Ga lanh giường đôi', 'Fennoway', 'bed', 79, 16, 3, 64],
  ['Cotton pillow case', 'Vỏ gối cotton', 'Fennoway', 'bed', 12.5, 64, 12, 24], ['Bath towel, large', 'Khăn tắm lớn', 'Fennoway', 'bed', 18, 72, 19, 17], ['Hand towel', 'Khăn tay', 'Fennoway', 'bed', 7.5, 90, 24, 17], ['Wool throw', 'Chăn len mỏng', 'Fennoway', 'bed', 58, 14, 0, 171], ['Bath mat', 'Thảm nhà tắm', 'Fennoway', 'bed', 21.5, 28, 5, 39], ['Desk lamp', 'Đèn bàn', 'Lumdal', 'light', 39, 18, 5, 28],
  ['Paper shade, 40 cm', 'Chao đèn giấy 40 cm', 'Lumdal', 'light', 14, 36, 4, 55], ['Night light', 'Đèn ngủ', 'Lumdal', 'light', 11.5, 40, 8, 32, 'words'], ['Candle holder, brass', 'Đế nến đồng', 'Ostrevi', 'light', 17, 26, 1, 97], ['Floor mop', 'Cây lau nhà', 'Brinholt', 'clean', 26, 30, 9, 20], ['Mop heads, 3 pieces', 'Bộ 3 đầu lau', 'Brinholt', 'clean', 9, 85, 22, 20], ['Dish rack, steel', 'Giá úp bát inox', 'Kelmora', 'clean', 33, 21, 6, 35],
  ['Laundry basket', 'Giỏ đựng đồ giặt', 'Ostrevi', 'clean', 24.5, 17, 4, 44], ['Soap dish, stone', 'Khay xà phòng đá', 'Fennoway', 'clean', 8.9, 0, 0, 0, 'new price'],
]
/** A plain drawing of the kind of thing it is, in a few tones: whoever has photos puts them in. */
const DRAWN: Record<Kind, string> = {
  pan: '<ellipse cx="82" cy="112" rx="62" ry="20" fill="A"/><path d="M20 108c2 26 26 36 62 36s60-10 62-36z" fill="B"/><rect x="138" y="100" width="52" height="11" rx="5" fill="C"/>', pot: '<path d="M42 82h116v58c0 12-8 18-20 18H62c-12 0-20-6-20-18z" fill="B"/><ellipse cx="100" cy="82" rx="58" ry="14" fill="A"/><path d="M42 96H28c-8 0-8 16 0 16h14M158 96h14c8 0 8 16 0 16h-14" fill="none" stroke="C" stroke-width="7"/><circle cx="100" cy="64" r="8" fill="C"/>',
  knife: '<path d="M22 108c40-26 78-30 112-30v30z" fill="A"/><rect x="132" y="82" width="52" height="24" rx="9" fill="C"/>', box: '<rect x="38" y="78" width="124" height="70" rx="12" fill="A"/><rect x="32" y="64" width="136" height="18" rx="7" fill="C"/><path d="M52 124h96" stroke="B" stroke-width="22"/>', glass: '<path d="M64 48h72l-10 104c-1 8-6 12-12 12H86c-6 0-11-4-12-12z" fill="A"/><path d="M69 96h62l-5 56c-1 8-6 12-12 12H86c-6 0-11-4-12-12z" fill="B"/>',
  bed: '<rect x="36" y="56" width="128" height="34" rx="12" fill="A"/><rect x="36" y="86" width="128" height="34" rx="12" fill="B"/><rect x="36" y="116" width="128" height="34" rx="12" fill="C"/>', light: '<path d="M70 44h60l22 56H48z" fill="A"/><rect x="96" y="100" width="8" height="48" fill="C"/><rect x="68" y="146" width="64" height="12" rx="6" fill="B"/>', clean: '<rect x="94" y="30" width="12" height="88" rx="6" fill="C"/><path d="M62 118h76l12 40H50z" fill="B"/><path d="M70 130v26M90 130v26M110 130v26M130 130v26" stroke="A" stroke-width="5"/>',
}
const TONES3 = [['#c9ced6', '#8a93a1', '#3b424d'], ['#d9c7a8', '#b48f5a', '#4a3a24'], ['#b9d0c9', '#6f9c8f', '#2e4a43'], ['#e2bdb0', '#b9705a', '#4f2a20'], ['#bccbe6', '#6d88bd', '#28375a']]
const drawn = (kind: Kind, n: number) => { const [a, b, c] = TONES3[n % TONES3.length]!; return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#fff"/>${DRAWN[kind].replace(/"([ABC])"/g, (_, one: string) => `"${{ A: a, B: b, C: c }[one]}"`)}</svg>`)}` }
export const STORES: Record<Lang, Store[]> = {
  en: [{ id: 'shop', name: 'Harbour shop', line: '3 Harbour Street', main: true }, { id: 'back', name: 'Back store', line: 'Unit 6, Mill Lane' }, { id: 'market', name: 'Market hall', line: 'Stand 14' }],
  vi: [{ id: 'shop', name: 'Cửa hàng Bến Cảng', line: 'Số 3 đường Bến Cảng', main: true }, { id: 'back', name: 'Kho sau', line: 'Lô 6, ngõ Xay' }, { id: 'market', name: 'Quầy chợ', line: 'Quầy 14' }],
}
export function homeware(currency: string, lang: Lang = 'en', by = 'marcus'): Pick<Held, 'table' | 'row' | 'batch' | 'trip'> & { stores: Store[] } {
  const vi = lang === 'vi', small = minorDigits(currency) === 0, worth = (n: number) => (small ? Math.round(n * 10) * 1000 : Math.round(n * 100) / 100), cents = (n: number) => (small ? worth(n) : Math.round(n * 100)), say = (en: string, viet: string) => (vi ? viet : en)
  const day = (days: number, hour = 9) => { const at = new Date(dayStart(Date.now())); at.setDate(at.getDate() + days); return at.getTime() + hour * 3_600_000 }, on = (days: number) => dayKey(day(days)), since = day(-180)
  const table: Table = {
    id: 'homeware', name: say('Home and kitchen', 'Đồ gia dụng'), one: say('Product', 'Sản phẩm'), icon: 'Store:action', order: 5, by, at: since,
    fields: [
      { id: 'name', name: say('Name', 'Tên'), type: 'text' }, { id: 'face', name: say('Pictures', 'Ảnh'), type: 'picture' }, { id: 'code', name: say('Code', 'Mã'), type: 'text' }, { id: 'here', name: say('In stock', 'Tồn kho'), type: 'number' }, { id: 'low', name: say('Order at', 'Đặt khi còn'), type: 'number' }, { id: 'unit', name: say('Unit', 'Đơn vị'), type: 'text' },
      { id: 'maker', name: say('Brand', 'Hãng'), type: 'text' }, { id: 'kind', name: say('Group', 'Nhóm'), type: 'choice', options: KINDS.map(([id, en, viet], n) => ({ id, label: say(en, viet), tone: (['action', 'info', 'warn', 'ok', 'neutral', 'crit', 'warn', 'neutral'] as const)[n]! })) },
      { id: 'price', name: say('Shop price', 'Giá bán lẻ'), type: 'money', currency }, { id: 'web', name: say('Web price', 'Giá web'), type: 'money', currency }, { id: 'stall', name: say('Marketplace price', 'Giá sàn'), type: 'money', currency }, { id: 'trade', name: say('Trade price', 'Giá sỉ'), type: 'money', currency }, { id: 'before', name: say('Price before', 'Giá trước'), type: 'money', currency },
      { id: 'cost', name: say('Bought at', 'Giá nhập'), type: 'money', currency }, { id: 'from', name: say('Bought from', 'Nhà cung cấp'), type: 'text' }, { id: 'words', name: say('What it is', 'Mô tả'), type: 'long' }, { id: 'stuff', name: say('Made of', 'Chất liệu'), type: 'text' }, { id: 'size', name: say('Size', 'Kích thước'), type: 'text' }, { id: 'care', name: say('Warranty', 'Bảo hành'), type: 'text' }, { id: 'family', name: say('Family', 'Dòng'), type: 'text' }, { id: 'online', name: say('Online', 'Trên web'), type: 'check' },
    ],
    views: [{ id: 'all', name: say('Everything', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }, { id: 'shelf', name: say('Shelf', 'Kệ hàng'), kind: 'shelf', tests: [], sort: [], hidden: [] }],
    sell: { price: 'price', group: 'kind', picture: 'face', code: 'code', was: 'before', brand: 'maker', words: 'words', facts: ['stuff', 'size', 'care'], family: 'family', options: ['size'], online: 'online', channels: [{ id: 'web', name: say('Web price', 'Giá web'), field: 'web' }, { id: 'stall', name: say('Marketplace price', 'Giá sàn'), field: 'stall', less: -8 }, { id: 'trade', name: say('Trade price', 'Giá sỉ'), field: 'trade', less: 18 }] },
    stock: { field: 'here', low: 'low', unit: 'unit', from: 'from', cost: 'cost', moves: [] },
  }
  const STUFF: Record<Kind, [string, string]> = { pan: ['Aluminium, stone coating', 'Nhôm phủ vân đá'], pot: ['Steel 304', 'Inox 304'], knife: ['Steel, beech', 'Thép, gỗ sồi'], box: ['Glass, steel lid', 'Thuỷ tinh, nắp inox'], glass: ['Glass', 'Thuỷ tinh'], bed: ['Cotton', 'Cotton'], light: ['Brass, paper', 'Đồng, giấy'], clean: ['Steel', 'Inox'] }
  const row: Row[] = [], batch: Batch[] = [], trip: Trip[] = [], places = ['', '', 'back', 'market'], suppliers = ['Mill Lane Trading', 'Osprey Imports', 'Fairhaven Goods']
  GOODS.forEach(([en, viet, maker, kind, price, came, month, days, less = ''], n) => {
    const id = `hw-${n + 1}`, short = KINDS.find((one) => one[0] === kind)![3], digits = `952100000${String(n + 1).padStart(3, '0')}`, cost = worth(price * 0.58), size = / (\d[\d.,]* ?(?:cm|ml|l))$/.exec(vi ? viet : en)?.[1] ?? '', no = (what: string) => less.split(' ').includes(what)
    const made = no('new') ? day(-1) : since + n * 3_600_000, lots = !no('new') && kind !== 'clean'
    row.push({
      id, table: 'homeware', order: n + 1, by, at: made, made, ...(lots ? { lots: { by: 'first', at: since, on: on(-180) } } : {}), values: {
        name: vi ? viet : en, ...(no('new') || n % 17 === 13 ? {} : { face: drawn(kind, n) }), ...(no('code') ? {} : { code: `${maker.slice(0, 3).toUpperCase()}${short}${String(n + 1).padStart(4, '0')}, ${digits}${ean13Check(digits)}` }), low: Math.max(2, Math.round(month / 2)), unit: say('piece', 'cái'), ...(no('brand') ? {} : { maker }), ...(no('group') ? {} : { kind }),
        ...(no('price') ? {} : { price: worth(price) }), ...(n % 3 === 1 ? { web: worth(price * 0.94) } : {}), ...(n % 9 === 7 ? { before: worth(price * 1.2) } : {}), cost, from: suppliers[n % 3], stuff: STUFF[kind][vi ? 1 : 0], ...(size ? { size } : {}), care: kind === 'pot' || kind === 'light' ? say('24 months', '24 tháng') : say('12 months', '12 tháng'),
        ...(no('words') || no('new') ? {} : { words: say(`${en}. For every day, easy to clean and made to last.`, `${viet}. Dùng hằng ngày, dễ rửa và bền.`) }), ...(/\d+ cm$/.test(en) ? { family: `${maker}-${en.replace(/,? \d+ cm$/, '')}` } : {}), ...(n % 5 === 4 || no('new') ? {} : { online: true }),
        ...(lots || no('new') ? {} : { here: { n: came, on: on(-days), at: day(-days), by } }),
      },
      ...(!lots && !no('new') && month ? { slips: Array.from({ length: Math.min(6, Math.round(days / 8)) }, (_, k) => ({ id: `${id}-s${k}`, n: -Math.max(1, Math.round(month / 4)), at: day(-days + 4 + k * 7, 11), by, why: say('sold', 'bán') })) } : {}),
    })
    if (!lots) return
    // An older batch with a few left where something goes slowly, and the last one.
    const went = (from: string, what: Trip['do'], many: number, ago: number, more: Partial<Trip> = {}) => { trip.push({ id: `ht-${trip.length + 1}`, row: id, batch: from, do: what, n: many, on: on(-ago), at: day(-ago, 9) + trip.length * 1000, by, ...more }) }
    const lot = (key: string, ago: number, at: number) => { batch.push({ id: `${id}-${key}`, row: id, code: `${short}-${on(-ago).slice(2, 7).replace('-', '')}${key.toUpperCase()}`, came: on(-ago), cents: cents(at), from: suppliers[n % 3]!, by, at: day(-ago) }); return `${id}-${key}` }
    const old = n % 4 === 2 && days < 60, first = old ? lot('a', days + 48, price * 0.55) : '', last = lot('b', days, price * 0.58), part = Math.round(came / 4)
    if (old) went(first, 'in', part, days + 48)
    went(last, 'in', came, days)
    const away = places[n % 4]!, there = away && came > 20 ? Math.round(came / 5) : 0
    if (there) went(last, 'move', there, days, { to: away })
    const spare = came - there, all = no('sold') ? came : Math.min(Math.max(0, spare - 1), Math.round(month * Math.min(days, 90) / 30))
    let done = 0, own = 0
    for (let k = 0; done < all && k < 60; k += 1) {
      const many = Math.min(all - done, Math.max(1, Math.round(all / 9))), ago = Math.max(no('sold') ? 4 : 1, days - 2 - Math.round(k * Math.max(1, (days - 3) / 9))), at = old && own < part - 3 ? Math.min(many, part - 3 - own) : 0
      if (at) { went(first, 'out', at, ago, { why: say('sold', 'bán') }); own += at }
      if (many > at) went(last, 'out', many - at, ago, { why: say('sold', 'bán') })
      done += many
    }
  })
  return { table: [table], row, batch, trip, stores: STORES[lang] }
}
