// origin: a partner's matching engine, taken over as code and told in more than one language. The word lists it reads names with: kinds of thing, colours,
// units, and the words that say nothing. No brand stands here: whose brands there are, the business's own rows and its suppliers' lists say.
import { fold } from '../../base/fold.ts'

/** What a word is called in English and in Vietnamese, for whoever looks. */
export type Told = readonly [en: string, vi: string]
const VIET = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i
/** Vietnamese has many words of three letters that are other words elsewhere ("bat", "chai"), so those are read in Vietnamese only. */
export const isViet = (text: string) => { const said = text.normalize('NFC'); return VIET.test(said) || (/[àáèéìíòóùúýãõũĩ]/i.test(said) && said.toLowerCase().split(/[^\p{L}]+/u).some((one) => VIET_KIND.has(one))) }

/** Words that fill a name and tell nothing apart: how it is sold, what for, what of. */
export const FILL: ReadonlySet<string> = new Set('chinh hang nhap khau cao cap sale freeship new hot genuine original authentic official imported'.split(' '))
export const COMMON: ReadonlySet<string> = new Set(`kem cho voi cua bang loai mau bo set combo gia dung dinh thong minh chong khong inox thep nhua thuy tinh gom go sieu day dua led usb mini lon nho van nang tang kep doi don
 tieu chuan dep ben nhat han duc phap quoc tau ban nam hang moi hieu nguyen ngoai that mon kit tool tools pcs pce piece pieces pack box size with for and the from pro plus max ultra smart digital premium classic wireless portable
 steel stainless plastic glass wood wooden cotton leather ceramic silicone small large medium black mat matt matte color colour und mit fur aus der die das avec pour sans con para per della`.split(/\s+/))

/** Kinds of thing: its name in both languages, then every way it is written, in plain letters. The longest that fits a place is taken, so a rice cooker is not
 *  a pot. Words of one syllable in Vietnamese are read in a Vietnamese name only. */
const KIND_LIST: readonly (readonly [en: string, vi: string, also: string])[] = [
  ['meat grinder', 'máy xay thịt', 'meat mincer, may xay thit, may xay thit da nang'], ['blender', 'máy xay sinh tố', 'smoothie blender, hand blender, stick blender, may xay sinh to, may xay sinh to cong nghiep, may xay dinh duong, may xay cam tay'],
  ['grinder', 'máy xay', 'may xay'], ['juicer', 'máy ép trái cây', 'slow juicer, may ep trai cay, may ep cham, may ep hoa qua'], ['hand mixer', 'máy đánh trứng', 'stand mixer, may danh trung, may tron bot, may nhao bot'], ['soy milk maker', 'máy làm sữa hạt', 'may lam sua hat, may lam sua dau nanh'],
  ['rice cooker', 'nồi cơm điện', 'noi com dien, noi com cao tan, noi com tach duong'], ['air fryer', 'nồi chiên không dầu', 'noi chien khong dau, noi chien khong khi'], ['pressure cooker', 'nồi áp suất', 'noi ap suat, noi ap suat dien'], ['hotpot', 'nồi lẩu', 'hot pot, noi lau, noi lau dien'], ['slow cooker', 'nồi nấu chậm', 'noi nau cham, noi ham'],
  ['pot', 'nồi', 'saucepot, cooking pot, noi, bo noi, bo noi inox, bo noi chong dinh'], ['pan', 'chảo', 'frying pan, fry pan, skillet, wok, chao, chao chong dinh, chao sau long, bo chao'], ['saucepan', 'quánh', 'milk pan, quanh, quanh dun sua'], ['kettle', 'ấm đun nước', 'electric kettle, am dun nuoc, am dun, binh dun, binh dun nuoc, am sieu toc, am dien'],
  ['vacuum flask', 'bình giữ nhiệt', 'thermos flask, insulated bottle, thermal mug, travel mug, binh giu nhiet, binh giu lanh, ly giu nhiet'], ['microwave', 'lò vi sóng', 'microwave oven, lo vi song, lo vi ba'], ['oven', 'lò nướng', 'mini oven, lo nuong, lo nuong dien, lo nuong thung'], ['induction hob', 'bếp từ', 'induction cooker, bep tu, bep tu doi, bep tu don, bep dien tu'],
  ['gas hob', 'bếp ga', 'gas stove, bep ga, bep ga am'], ['infrared hob', 'bếp hồng ngoại', 'bep hong ngoai, bep dien quang'], ['vacuum cleaner', 'máy hút bụi', 'hoover, may hut bui, may hut bui cam tay'], ['cooker hood', 'máy hút mùi', 'range hood, may hut mui, may hut khoi'], ['water purifier', 'máy lọc nước', 'may loc nuoc, may loc nuoc ro'], ['air purifier', 'máy lọc không khí', 'may loc khong khi'],
  ['coffee machine', 'máy pha cà phê', 'coffee maker, espresso machine, may pha ca phe, may pha cafe, may espresso'], ['toaster', 'máy nướng bánh mì', 'may nuong banh mi, lo nuong banh mi'], ['clothes dryer', 'máy sấy quần áo', 'tumble dryer, may say quan ao, may say'], ['washing machine', 'máy giặt', 'may giat, may giat cua tren, may giat cua truoc'],
  ['fridge', 'tủ lạnh', 'refrigerator, freezer, tu lanh, tu dong, tu mat'], ['dishwasher', 'máy rửa chén', 'may rua chen, may rua bat'], ['fan', 'quạt', 'quat, quat dieu hoa, quat cay'], ['air conditioner', 'điều hòa', 'dieu hoa, may lanh'], ['steam iron', 'bàn ủi', 'clothes iron, ban ui, ban la, ban ui hoi nuoc'], ['hair clipper', 'máy cắt tóc', 'may cat toc, tong do'], ['hair dryer', 'máy sấy tóc', 'hairdryer, may say toc'],
  ['toothbrush', 'bàn chải điện', 'electric toothbrush, ban chai dien, ban chai danh rang, ban chai'], ['toothbrush head', 'đầu bàn chải', 'brush head, dau ban chai, dau ban chai dien, dau chai, dau thay the ban chai'], ['steriliser', 'máy tiệt trùng', 'sterilizer, bottle steriliser, may tiet trung, may tiet trung binh sua, may tiet trung say kho, may say tiet trung, may say binh sua'],
  ['mattress vacuum', 'máy hút đệm', 'may hut dem, may hut bui dem, may hut bui giuong nem, may hut bui giuong, may hut mat dem, may diet khuan dem, may hut bui diet khuan'], ['breast pump', 'máy hút sữa', 'may hut sua, may vat sua'], ['bottle warmer', 'máy hâm sữa', 'may ham sua, may ham nuoc, may ham binh sua'], ['baby bottle', 'bình sữa', 'feeding bottle, binh sua, binh sua cho be'], ['teat', 'núm ti', 'pacifier, num ti, ti gia, ti binh sua'],
  ['steamer blender', 'máy hấp xay', 'may hap xay, may hap va xay, may hap xay an dam'], ['dehumidifier', 'máy hút ẩm', 'may hut am, may lam kho khong khi'], ['humidifier', 'máy phun sương', 'oil diffuser, may phun suong, may tao am, may xong tinh dau, may khuech tan tinh dau'], ['hotpot hob', 'bếp lẩu', 'bep lau, bep lau dien, bep lau nuong'], ['electric cooking pot', 'nồi điện đa năng', 'noi dien da nang, noi nau dien, noi dien, ca dien, noi nau mi, noi dien mini'],
  ['coffee pot', 'bình pha cà phê', 'french press, moka pot, cafetiere, binh pha ca phe, binh french press, binh ca phe'], ['coffee grinder', 'máy xay cà phê', 'may xay ca phe, may xay hat ca phe'], ['robot vacuum', 'robot hút bụi', 'robot hut bui, robot lau nha, robot lau san'], ['shaver', 'máy cạo râu', 'electric shaver, may cao rau, may cao long'], ['hair styler', 'máy uốn tóc', 'curling iron, hair straightener, may uon toc, may duoi toc, may la toc, may cuon toc, luoc dien'],
  ['massager', 'máy massage', 'massage gun, may massage, may mat xa, sung massage, sung mat xa'], ['bathroom scale', 'cân sức khỏe', 'body scale, can suc khoe, can thong minh, can phan tich co the'], ['kitchen scale', 'cân nhà bếp', 'can nha bep, can dien tu'], ['bottle', 'chai', 'water bottle, chai, chai thuy tinh, chai nuoc, chai nhua'], ['spice jar', 'lọ gia vị', 'lo gia vi, hu gia vi, hu dung gia vi, bo hu gia vi'], ['filter cartridge', 'lõi lọc', 'water filter, loi loc, loi loc nuoc'],
  ['knife', 'dao', 'kitchen knife, chef knife, knives, dao, bo dao, dao bep, dao got'], ['scissors', 'kéo', 'keo, keo nha bep'], ['cutting board', 'thớt', 'chopping board, thot, thot go, thot nhua'], ['cup', 'ly', 'mug, tumbler, drinking glass, water glass, wine glass, ly, coc, ly thuy tinh, coc thuy tinh'], ['jug', 'bình', 'pitcher, binh, binh nuoc'],
  ['bowl', 'bát chén', 'bat, chen, bat to, bat an com, bat su, bat tan, chen su, chen com, bo bat, bo chen, bo bat chen'], ['tureen', 'thố', 'tho, tho su, tho com, tho dung, tho thuy tinh, tho nhua, tho inox, bo tho'], ['plate', 'đĩa', 'dinner plate, dia, dia an, dia su, dia tron, dia thuy tinh, bo dia'], ['dinner set', 'chén dĩa', 'dinnerware set, bo chen dia, bo bat dia, bo bat chen dia, chen dia, bat dia'],
  ['storage box', 'hộp đựng', 'food container, lunch box, hop, hop dung, hop com, hop thuc pham'], ['tray', 'khay', 'baking tray, khay, khay nuong, khay inox'], ['spoon', 'thìa muỗng', 'thia, muong, muong ca phe, bo thia'], ['chopsticks', 'đũa', 'dua, dua an, bo dua'], ['cutlery', 'dao dĩa', 'cutlery set, dao dia, bo dao dia, dao nia, bo dao nia'], ['lid', 'nắp', 'nap noi, nap chao, nap kinh, nap thuy tinh, nap hap, nap day'],
  ['steamer basket', 'xửng hấp', 'xung hap, khay hap, vi hap'], ['handle', 'tay cầm', 'tay cam, tay nam, tay nhac'], ['grill plate', 'vỉ nướng', 'vi nuong, vi nuong dien'], ['grill', 'bếp nướng', 'barbecue, bep nuong, bep nuong dien'], ['teapot', 'ấm trà', 'am tra, am pha tra, binh pha tra'], ['filter jug', 'bình lọc nước', 'binh loc nuoc'],
  ['speaker', 'loa', 'bluetooth speaker, soundbar, loa, loa bluetooth, loa karaoke, loa keo, loa di dong, loa vi tinh, loa thanh'], ['ashtray', 'gạt tàn', 'gat tan, gat tan thuoc, gat tan thuoc la'], ['dish rack', 'giá úp bát', 'gia up bat, gia up bat dia, gia up chen, ke up bat, ke up chen, ke up bat dia'],
  ['cooking tools', 'dụng cụ nấu ăn', 'dung cu nau an, bo dung cu nau an, dung cu bep, bo dung cu bep, cooking tool set, cooking utensil set'], ['barbecue tools', 'dụng cụ nướng', 'dung cu nuong, dung cu nuong bbq, bo dung cu nuong, bo dung cu nuong bbq, bbq tool set, bbq tool, grill tool set'],
  ['juicer core', 'lõi máy ép', 'loi am may ep cham, loi am may ep, loi am, loi ep may ep cham, loi ep may ep, loi ep, loi may ep'], ['vacuum sealer', 'máy hút chân không', 'may hut chan khong'], ['ice cream maker', 'máy làm kem đá', 'ice maker, may lam kem, may lam da'],
  // Other trades: what a café, an office, a garage or a clothes shop buys in.
  ['coffee beans', 'cà phê hạt', 'whole bean, ca phe hat, hat ca phe'], ['ground coffee', 'cà phê bột', 'ca phe bot, ca phe xay'], ['tea', 'trà', 'loose tea, tea bag'], ['paper', 'giấy', 'printer paper, copy paper, giay in, giay photo'], ['toner', 'mực in', 'ink cartridge, toner cartridge, muc in, hop muc'], ['tape', 'băng keo', 'label tape, bang keo, bang dinh, bang nhan'], ['sensor', 'cảm biến', 'cam bien'],
  ['lamp', 'đèn', 'desk lamp, floor lamp, den ban, den cay'], ['bulb', 'bóng đèn', 'light bulb, bong den'], ['charger', 'bộ sạc', 'power adapter, bo sac, cuc sac, cu sac'], ['cable', 'dây cáp', 'charging cable, day cap, day sac, cap sac'], ['headphones', 'tai nghe', 'earphones, earbuds, headset, tai nghe'], ['phone case', 'ốp lưng', 'op lung'], ['keyboard', 'bàn phím', 'ban phim'], ['mouse', 'chuột máy tính', 'chuot may tinh, chuot khong day'], ['monitor', 'màn hình', 'man hinh'],
  ['shirt', 'áo sơ mi', 'ao so mi'], ['t-shirt', 'áo thun', 't shirt, tshirt, tee, ao thun, ao phong'], ['trousers', 'quần dài', 'jeans, quan dai, quan jean, quan tay'], ['jacket', 'áo khoác', 'ao khoac'], ['shoes', 'giày', 'trainers, sneakers, giay the thao, giay da'], ['bag', 'túi xách', 'handbag, tote bag, tui xach'], ['backpack', 'ba lô', 'ba lo'], ['towel', 'khăn', 'khan tam, khan mat'], ['pillow', 'gối', 'goi nam, vo goi'], ['blanket', 'chăn', 'duvet, chan long, chan bong'],
  ['chair', 'ghế', 'office chair, ghe an, ghe van phong, ghe xoay'], ['table', 'bàn', 'desk, ban an, ban lam viec, ban tra'], ['tyre', 'lốp xe', 'tire, lop xe, vo xe'], ['oil', 'dầu nhớt', 'engine oil, motor oil, dau nhot, nhot xe'], ['shampoo', 'dầu gội', 'dau goi'], ['soap', 'xà phòng', 'xa phong, xa bong'], ['cream', 'kem dưỡng', 'face cream, hand cream, kem duong, kem duong da'],
]
/** A family's name goes with each of its members; every other kind goes only with itself. */
const FAMILY: Readonly<Record<string, readonly string[]>> = { grinder: ['meat grinder', 'blender', 'coffee grinder'], jug: ['vacuum flask', 'coffee pot', 'filter jug'] }
export const goTogether = (a: string, b: string) => a === b || !!FAMILY[a]?.includes(b) || !!FAMILY[b]?.includes(a)
/** One of many: "pans" is a pan. */
export const single = (word: string) => (/^[a-z]{4,}s$/.test(word) && !/(ss|us|is)$/.test(word) ? word.slice(0, -1) : word)
const phrase = (words: string) => words.split(' ').map(single).join(' ')
export const KIND_WORDS: ReadonlyMap<string, { kind: string; viet: boolean }> = new Map(KIND_LIST.flatMap(([en, vi, also]) => [en, ...also.split(', '), fold(vi)].map((one) => [phrase(one), { kind: en, viet: !one.includes(' ') && one !== en && one.length <= 5 && fold(vi).split(' ').includes(one) }] as const)))
const VIET_KIND = new Set(KIND_LIST.flatMap(([, vi]) => vi.split(' ')).filter((one) => /[^a-z]/.test(one)))
const KIND_NAME = new Map(KIND_LIST.map(([en, vi]) => [en, [en, vi] as Told]))
export const kindName = (kind: string): Told => KIND_NAME.get(kind) ?? [kind, kind]

/** Colours, each under one name whatever the language. `viet`: plain letters that are a colour in Vietnamese only. */
const COLOURS: readonly (readonly [en: string, vi: string, also: string, viet?: string])[] = [
  ['black', 'đen', 'đen schwarz noir negro nero preto zwart 黑 黒', 'den'], ['white', 'trắng', 'trắng weiß weiss blanc blanche blanco bianco branco wit 白', 'trang'], ['red', 'đỏ', 'đỏ rot rouge rojo rosso vermelho rood 红 紅 赤'],
  ['blue', 'xanh dương', 'navy blau bleu azul blu blauw 蓝 藍 青|xanh dương|xanh navy|xanh biển|navy blue'], ['green', 'xanh lá', 'grün gruen vert verde groen 绿 綠 緑|xanh lá'], ['blue or green', 'xanh', 'xanh'], ['teal', 'xanh ngọc', 'teal turquoise|xanh ngọc'], ['mint', 'xanh mint', 'mint|xanh mint'], ['olive', 'xanh rêu', 'olive|xanh rêu'],
  ['yellow', 'vàng', 'vàng gelb jaune amarillo giallo amarelo geel 黄', 'vang'], ['gold', 'vàng kim', 'golden doré dorado oro dourado goud 金'], ['silver', 'bạc', 'bạc silber argent argento plateado prata zilver 银 銀', 'bac'], ['grey', 'xám', 'xám ghi gray grau gris grigio cinza grijs 灰', 'xam'], ['pink', 'hồng', 'hồng rosa 粉', 'hong'],
  ['purple', 'tím', 'tím violet lila morado viola roxo paars 紫'], ['brown', 'nâu', 'nâu braun marron marrón marrone marrom bruin 棕'], ['orange', 'cam', 'cam naranja arancione laranja oranje 橙'], ['cream', 'kem', 'ivory creme crème|màu kem'], ['beige', 'be', 'nude|màu be'], ['rose gold', 'vàng hồng', 'rosegold|rose gold|vàng hồng'],
  ['champagne', 'champagne', 'champagne'], ['copper', 'đồng', 'bronze kupfer cobre|màu đồng|vàng đồng'], ['titanium', 'titan', 'titan'], ['clear', 'trong suốt', 'transparent|trong suốt'],
  ['oak', 'gỗ sồi', 'eiche|gỗ sồi|sồi'], ['walnut', 'óc chó', 'nussbaum|óc chó|gỗ óc chó'], ['sand', 'cát', '|màu cát'], ['charcoal', 'than', 'anthracite|màu than|xám than'], ['brass', 'đồng thau', 'messing|đồng thau'], ['chrome', 'crôm', 'chrom|crôm'], ['stainless', 'inox', 'inox'], ['bamboo', 'tre', '|màu tre|gỗ tre'],
]
export const COLOUR_WORDS: ReadonlyMap<string, string> = new Map(COLOURS.flatMap(([en, , also]) => [en, ...also.split('|').flatMap((part, n) => (n ? [part] : part.split(' ')))].filter(Boolean).map((one) => [one, en] as const)))
/** Read in a Vietnamese name that was typed without its accents. */
export const COLOUR_PLAIN: ReadonlyMap<string, string> = new Map(COLOURS.flatMap(([en, , , plain]) => (plain ? [[plain, en] as const] : [])))
/** A colour in one language and an everyday word in Vietnamese, or the other way round. */
export const NOT_IN_VIET: ReadonlySet<string> = new Set(['rot', 'wit']), ONLY_VIET: ReadonlySet<string> = new Set(['cam', 'ghi', 'xanh'])
export const colourName = (colour: string): Told => { const one = COLOURS.find(([en]) => en === colour); return one ? [one[0], one[1]] : [colour, colour] }
/** The two letters a maker's code ends in. */
export const COLOUR_TAIL: Readonly<Record<string, string>> = { BK: 'black', BL: 'blue', RD: 'red', WH: 'white', GY: 'grey', PK: 'pink', SL: 'silver', GD: 'gold', GN: 'green', BR: 'brown', YL: 'yellow', PU: 'purple', CR: 'cream' }
/** "Xanh" is blue and green alike. */
const NEAR: Readonly<Record<string, readonly string[]>> = { 'blue or green': ['blue', 'green', 'teal', 'mint', 'olive'], yellow: ['gold'], gold: ['yellow', 'blue or green'].slice(0, 1) }
export const sameColour = (a: string, b: string) => a === b || !!NEAR[a]?.includes(b) || !!NEAR[b]?.includes(a)

/** What a thing is counted in. */
const UNITS: readonly (readonly [en: string, vi: string, also: string])[] = [
  ['piece', 'cái', 'chiec, cai, pc, pcs, pce, ea, each, unit, stuck, stk, piece, pieza, pezzo'], ['set', 'bộ', 'bo, kit, combo, satz'], ['pack', 'gói', 'goi, packet, pkt, paquete, paquet'], ['carton', 'thùng', 'thung, case, ctn, karton, crate'], ['box', 'hộp', 'hop, boite, caja, schachtel'], ['bottle', 'chai', 'btl, flasche, botella'],
  ['jar', 'lọ', 'lo, hu'], ['bag', 'túi', 'tui, beutel, sachet'], ['roll', 'cuộn', 'cuon, rolle, rollo'], ['pair', 'đôi', 'doi, cap, paar'], ['can', 'lon', 'tin, dose'], ['sack', 'bao', ''], ['stick', 'cây', 'cay'], ['sheet', 'tấm', 'tam, to'], ['kg', 'kg', 'kilo, kilogram'], ['m', 'm', 'met, metre, meter'], ['litre', 'lít', 'lit, liter, l'],
]
const UNIT_WORDS = new Map(UNITS.flatMap(([en, vi, also]) => [en, fold(vi), ...also.split(', ').filter(Boolean)].map((one) => [single(one), en] as const)))
/** The unit a word stands for. A word that names none we know says nothing. */
export const unitOf = (word: string | undefined): string | undefined => (word?.trim() ? UNIT_WORDS.get(single(fold(word).replace(/[^a-z ]+/g, ' ').trim())) : undefined)
export const unitName = (unit: string): Told => { const one = UNITS.find(([en]) => en === unit); return one ? [one[0], one[1]] : [unit, unit] }

/** One side is a spare part, a gift with something, or the small one: a person has to look, or it is another thing. */
export const APART: readonly string[] = ['combo', 'tặng', 'quà', 'kèm', 'mini', 'phụ kiện', 'nắp rời', 'thay thế', 'lưỡi dao', 'linh kiện', 'cối xay', 'lõi lọc', 'bộ lọc', 'túi lọc', 'bundle', 'accessory', 'accessories', 'replacement', 'spare part', 'spare parts', 'refill', 'ersatz', 'zubehör']
/** Without its marks this is a colour and something to eat as well (kem), so it says nothing by itself. "Tặng kèm" is still found by its other word. */
export const APART_MARKED: ReadonlySet<string> = new Set(['kèm'])
