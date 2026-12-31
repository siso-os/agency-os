// origin: siso build. The words of the made-up home and kitchen shop, in English and Vietnamese: its rooms, colours, what things are made of, and where they lie.
import type { Lang, Tone } from '../../base/model.ts'

export type Both = [en: string, vi: string]
export const say = (lang: Lang, both: Both): string => both[lang === 'vi' ? 1 : 0]

/** The rooms the shop is laid out by. */
export const GROUPS: Record<string, { say: Both; tone: Tone }> = {
  kitchen: { say: ['Cooking', 'Nấu nướng'], tone: 'crit' }, table: { say: ['At the table', 'Bàn ăn'], tone: 'ok' },
  living: { say: ['Living room', 'Phòng khách'], tone: 'action' }, dining: { say: ['Tables and chairs', 'Bàn ghế'], tone: 'warn' }, storage: { say: ['Storage', 'Tủ kệ'], tone: 'neutral' },
  bedroom: { say: ['Bedroom', 'Phòng ngủ'], tone: 'info' }, rugs: { say: ['Rugs', 'Thảm'], tone: 'crit' }, light: { say: ['Lighting', 'Đèn'], tone: 'warn' }, decor: { say: ['Mirrors, vases and pots', 'Gương, bình và chậu'], tone: 'ok' },
  textile: { say: ['Cushions and curtains', 'Gối và rèm'], tone: 'action' }, bath: { say: ['Bathroom', 'Phòng tắm'], tone: 'info' }, garden: { say: ['Garden', 'Sân vườn'], tone: 'ok' },
}
/** The five lines the shop sells under. All made up. */
export const LINES: Record<string, string> = { O: 'Orrendale', T: 'Tovik', M: 'Maresby', Q: 'Quillow', H: 'Hobbern' }
export const COLOURS: Record<string, [en: string, vi: string, dot: string]> = {
  aqua: ['Aqua', 'Xanh ngọc nhạt', '#7cc4c4'], bamboo: ['Bamboo', 'Tre', '#d8b27a'], beige: ['Beige', 'Be', '#cbb994'], berry: ['Berry', 'Đỏ mận', '#8e3b52'], black: ['Black', 'Đen', '#26262a'], 'black-marble': ['Black marble', 'Đá đen', '#1d1d20'],
  blue: ['Blue', 'Xanh dương', '#3f6fb5'], blush: ['Blush', 'Hồng phấn', '#e9c3b6'], brass: ['Brass', 'Đồng thau', '#b8954a'], bronze: ['Bronze', 'Đồng đen', '#5b4636'], brown: ['Brown', 'Nâu', '#6e4b32'], charcoal: ['Charcoal', 'Xám than', '#4a4c50'], chrome: ['Chrome', 'Crôm', '#c3c7cc'],
  clear: ['Clear', 'Trong suốt', '#e8f0f2'], cognac: ['Cognac', 'Nâu cognac', '#a7693a'], concrete: ['Concrete', 'Bê tông', '#8d8b86'], copper: ['Copper', 'Đồng đỏ', '#c77b52'], coral: ['Coral', 'San hô', '#e07a5c'], cream: ['Cream', 'Kem', '#efe6d2'], 'dark-brown': ['Dark brown', 'Nâu đậm', '#4a2f25'],
  delft: ['Delft blue', 'Hoa lam', '#3a5a9b'], denim: ['Denim', 'Xanh bò', '#4d6a85'], emerald: ['Emerald', 'Ngọc lục bảo', '#2f5d4a'], evergreen: ['Evergreen', 'Xanh thông', '#1d5a45'], espresso: ['Espresso', 'Nâu cà phê', '#3a2a24'], garden: ['Garden', 'Vườn hoa', '#3a62a8'], gold: ['Gold', 'Vàng ánh kim', '#c9a03a'], green: ['Green', 'Xanh lá', '#4f7f55'],
  grey: ['Grey', 'Xám', '#8b8d90'], harbour: ['Harbour', 'Bến cảng', '#2d4f86'], hemp: ['Hemp', 'Màu gai', '#cfc09a'], honey: ['Honey', 'Mật ong', '#cc8f43'], hydrangea: ['Hydrangea', 'Cẩm tú cầu', '#7a86c4'], indigo: ['Indigo', 'Chàm', '#33456f'], ivory: ['Ivory', 'Ngà', '#f1ebdc'],
  lagoon: ['Lagoon', 'Đầm nước', '#62bcc6'], 'light-blue': ['Light blue', 'Xanh nhạt', '#b9cdd6'], 'light-grey': ['Light grey', 'Xám nhạt', '#c4c5c6'], lime: ['Lime', 'Xanh chanh', '#9ab536'], mahogany: ['Mahogany', 'Gỗ gụ', '#5e2a22'], marble: ['Marble', 'Vân đá', '#d5d3cf'], marine: ['Marine', 'Xanh biển', '#2b5f80'],
  mauve: ['Mauve', 'Tím hoa cà', '#b08a9a'], merlot: ['Merlot', 'Đỏ rượu', '#7f2f33'], mint: ['Mint', 'Bạc hà', '#a5dcc8'], moss: ['Moss', 'Rêu', '#59663a'], multi: ['Many colours', 'Nhiều màu', '#c07a55'], mustard: ['Mustard', 'Vàng mù tạt', '#c99a2e'], natural: ['Natural', 'Tự nhiên', '#cfa873'], navy: ['Navy', 'Xanh hải quân', '#27345a'],
  nickel: ['Nickel', 'Niken', '#a9a8a3'], oak: ['Oak', 'Gỗ sồi', '#c39a68'], oat: ['Oat', 'Yến mạch', '#ddd5c4'], orange: ['Orange', 'Cam', '#dc6a33'], pebble: ['Pebble', 'Sỏi', '#b4b5ae'], pink: ['Pink', 'Hồng', '#e3aaa4'], plum: ['Plum', 'Tím mận', '#70506a'], red: ['Red', 'Đỏ', '#b5382f'], rose: ['Rose', 'Hồng khô', '#d29a90'],
  rust: ['Rust', 'Gỉ sắt', '#a1492a'], saddle: ['Saddle', 'Nâu yên ngựa', '#8f5a34'], sage: ['Sage', 'Xanh xô thơm', '#a5b79c'], sand: ['Sand', 'Cát', '#d8c39e'], sky: ['Sky', 'Xanh trời', '#a9cfdb'], slate: ['Slate', 'Xám xanh', '#55646e'], smoke: ['Smoke', 'Khói', '#8f938d'], steel: ['Steel', 'Thép', '#b7bbbf'], stone: ['Stone', 'Đá', '#b8ada2'],
  storm: ['Storm', 'Xám bão', '#7a7071'], taupe: ['Taupe', 'Nâu xám', '#a08e7d'], teal: ['Teal', 'Xanh cổ vịt', '#2b7f86'], terracotta: ['Terracotta', 'Đất nung', '#bf5a34'], terrazzo: ['Terrazzo', 'Đá mài', '#d9b9ae'], walnut: ['Walnut', 'Gỗ óc chó', '#7b5234'], 'warm-grey': ['Warm grey', 'Xám ấm', '#7d7268'], wenge: ['Wenge', 'Gỗ mun', '#332a27'],
  white: ['White', 'Trắng', '#fafafa'], 'white-marble': ['White marble', 'Đá trắng', '#eceae6'], whitewash: ['Whitewash', 'Trắng vôi', '#ece7dd'], yellow: ['Yellow', 'Vàng', '#e2bd3c'],
}
export const MADE: Record<string, Both> = {
  aluminium: ['aluminium', 'nhôm'], bamboo: ['bamboo', 'tre'], board: ['wood board', 'ván gỗ'], brass: ['brass', 'đồng thau'], ceramic: ['ceramic', 'gốm'], cloth: ['woven cloth', 'vải dệt'], concrete: ['concrete', 'bê tông'], copper: ['copper', 'đồng'], cotton: ['cotton', 'cotton'], fabric: ['fabric', 'vải bọc'], 'faux-leather': ['faux leather', 'da nhân tạo'],
  glass: ['glass', 'thủy tinh'], jute: ['jute', 'đay'], leather: ['leather', 'da thật'], linen: ['linen', 'vải lanh'], marble: ['marble', 'đá cẩm thạch'], melamine: ['melamine', 'melamine'], metal: ['metal', 'kim loại'], oak: ['oak', 'gỗ sồi'], pine: ['pine', 'gỗ thông'], plastic: ['plastic', 'nhựa'], porcelain: ['porcelain', 'sứ'], rattan: ['rattan', 'mây'],
  steel: ['steel', 'thép'], stoneware: ['stoneware', 'gốm nung già'], terrazzo: ['terrazzo', 'đá mài'], velvet: ['velvet', 'nhung'], wicker: ['wicker', 'sợi mây'], wood: ['wood', 'gỗ'], wool: ['wool', 'len'],
}
/** The three stores. */
export const STORES: { shop: Both; back: Both; second: Both } = { shop: ['Mill Lane shop', 'Cửa hàng Mill Lane'], back: ['Back store', 'Kho sau'], second: ['Quayside shop', 'Cửa hàng Quayside'] }
export type Store = keyof typeof STORES
