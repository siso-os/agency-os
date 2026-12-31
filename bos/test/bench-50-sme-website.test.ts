// Fifty made-up small businesses on the ten ways a website is usually built, read offline. Every name, address and picture here is invented and every host
// ends in `.example`. Each stack writes its page the way that stack does: where it keeps the logo, which variables hold its colours, what it says about
// money, and the noise it brings along. Every second site of a stack is a thin one: no site name, no structured data, a title that starts with its line.
import { describe, expect, it, vi } from 'vitest'
import { readWebsite, type Seen } from '../workspace/src/website/read.ts'
import { tradesOf } from '../workspace/src/website/trade.ts'

type Stack = 'shopify' | 'woocommerce' | 'haravan' | 'sapo' | 'next' | 'webflow' | 'squarespace' | 'wordpress' | 'wix' | 'static'
interface Sme { stack: Stack; kind: string; name: string; host: string; trade: string; type: string; colour: string; money: string; lang: string; line: string; heads: string[]; words: string; prices: string[] }
interface Built { html: string; sheets: string[]; logo: string }

const sme = (stack: Stack, kind: string, name: string, host: string, trade: string, type: string, colour: string, money: string, lang: string, line: string, heads: string, words: string, prices: string): Sme => ({ stack, kind, name, host: `${host}.example`, trade, type, colour, money, lang, line, heads: heads.split('|'), words, prices: prices.split('|') })
/** `trade` is the ready-made business a person would pick for them out of the sixteen there are: a dentist gets the clinic, a potter with a basket the shop. */
export const SMES: Sme[] = [
  sme('shopify', 'ceramics', 'Tidemark Pottery', 'tidemarkpottery', 'shop', 'Store', '#1f6f78', 'GBP', 'en-GB', 'Stoneware for slow mornings', 'New mugs|Dinner plates|Seconds sale', 'Hand-thrown stoneware mugs, bowls and vases. Free shipping over £60. Add to cart. Returns within 30 days.', '£24.00|£38.00'),
  sme('shopify', 'retail', 'Oat & Anchor', 'oatandanchor', 'shop', 'ClothingStore', '#8a3b2a', 'USD', 'en-US', 'Workwear cut to last', 'Jackets|Shirts|The denim collection', 'Clothing made in small runs. Jackets, shirts and dresses. Checkout, shipping and returns.', '$120.00|$68.00'),
  sme('shopify', 'cafes', 'Second Kettle', 'secondkettle', 'roastery', 'CafeOrCoffeeShop', '#7a4a1d', 'AUD', 'en-AU', 'Beans roasted every Tuesday', 'Single origin beans|Espresso blends|Wholesale', 'We roast coffee beans in small batches for espresso and filter. Wholesale for cafes.', '$22.00|$54.00'),
  sme('shopify', 'bakeries', 'Crumb Harbour', 'crumbharbour', 'roastery', 'Bakery', '#b5482f', 'GBP', 'en-GB', 'Sourdough by post', 'Loaves|Pastry boxes|Our bakers', 'A small bakery. Sourdough bread, buns and cakes baked before dawn.', '£7.50|£18.00'),
  sme('shopify', 'pharmacies', 'Willow Lane Pharmacy', 'willowlanepharmacy', 'shop', 'Pharmacy', '#0f7a5a', 'EUR', 'en-IE', 'Your chemist, online', 'Vitamins|Skincare|Baby', 'Order vitamins, skincare and remedies. Add to basket, next-day shipping, easy returns.', '€12.95|€8.50'),

  sme('woocommerce', 'wholesale', 'Barrow & Sack', 'barrowandsack', 'roastery', 'WholesaleStore', '#9a5b13', 'GBP', 'en-GB', 'Dry goods for bakers and cafes', 'Flour and grain|Chocolate and cacao|Trade accounts', 'Wholesale flour, sugar, cacao and coffee beans for bakeries. Ordered by the sack.', '£31.00|£112.00'),
  sme('woocommerce', 'ceramics', 'Gốm Bến Sỏi', 'gombensoi', 'shop', 'Store', '#a34a1f', 'VND', 'vi', 'Gốm mộc làm tay cho bữa cơm nhà', 'Chén dĩa|Bình hoa|Giỏ hàng', 'Gốm sứ thủ công nung củi. Thêm vào giỏ hàng, giao hàng toàn quốc, đổi trả trong 7 ngày.', '185.000 ₫|320.000 ₫'),
  sme('woocommerce', 'retail', 'Pebble & Pine', 'pebbleandpine', 'shop', 'HomeGoodsStore', '#2f5d3a', 'EUR', 'en-IE', 'Things for a calm home', 'Blankets|Candles|Your basket', 'Blankets, candles and baskets. Add to basket. Shipping across Ireland, free returns.', '€45.00|€19.00'),
  sme('woocommerce', 'pharmacies', 'Nhà thuốc Hoa Sen Trắng', 'hoasentrang', 'shop', 'Pharmacy', '#0a7d8c', 'VND', 'vi', 'Thuốc và chăm sóc sức khoẻ tại nhà', 'Vitamin|Chăm sóc da|Giỏ hàng', 'Nhà thuốc trực tuyến: vitamin, dược mỹ phẩm. Thêm vào giỏ hàng, giao trong ngày.', '95.000 ₫|240.000 ₫'),
  sme('woocommerce', 'workshops', 'Chainring Yard', 'chainringyard', 'bikes', 'BikeStore', '#d1471c', 'NZD', 'en-NZ', 'Bikes built, mended and hired', 'Bike repair|Wheels|Cargo bikes', 'A bicycle workshop. Bike servicing, wheel building, parts and gravel bikes.', '$95.00|$1,450.00'),

  sme('haravan', 'retail', 'Mây Lụa', 'mayluashop', 'shop', 'ClothingStore', '#7b2d5b', 'VND', 'vi', 'Áo dài và váy lụa may sẵn', 'Váy mới|Áo sơ mi|Bộ sưu tập', 'Thời trang nữ may tại xưởng. Áo, váy, quần áo lụa. Thêm vào giỏ, giao hàng, đổi trả 15 ngày.', '690.000₫|1.250.000₫'),
  sme('haravan', 'cafes', 'Cà phê Hiên Sau', 'caphehiensau', 'restaurant', 'CafeOrCoffeeShop', '#6b3f1a', 'VND', 'vi', 'Cà phê, trà và một góc hiên yên', 'Thực đơn|Cà phê|Trà trái cây', 'Quán cà phê nhỏ sau nhà. Thực đơn có cà phê sữa đá, trà sen, bánh ngọt. Đặt bàn cho nhóm.', '35.000₫|49.000₫'),
  sme('haravan', 'bakeries', 'Tiệm bánh Mộc Mì', 'banhmocmi', 'roastery', 'Bakery', '#c2701e', 'VND', 'vi', 'Bánh mì men tự nhiên mỗi sáng', 'Bánh mì|Bánh ngọt|Bánh kem đặt trước', 'Tiệm bánh nướng mỗi sáng: bánh mì, bánh sừng bò, bánh kem sinh nhật.', '45.000₫|380.000₫'),
  sme('haravan', 'wholesale', 'Kho Sỉ Đồng Xanh', 'khosidongxanh', 'roastery', 'WholesaleStore', '#2c7a3f', 'VND', 'vi', 'Nông sản khô bán sỉ tận xưởng', 'Cà phê nhân|Hạt điều|Bảng giá sỉ', 'Bán sỉ cà phê nhân, hạt điều, tiêu cho xưởng rang và nhà sản xuất. Đặt từ 50 kg.', '92.000₫|210.000₫'),
  sme('haravan', 'ceramics', 'Lò Gốm Sân Đình', 'logomsandinh', 'shop', 'Store', '#355c7d', 'VND', 'vi', 'Men xanh vẽ tay', 'Bộ ấm trà|Chén dĩa|Quà tặng', 'Gốm sứ men xanh vẽ tay. Thêm vào giỏ hàng, đóng gói cẩn thận, giao hàng toàn quốc.', '260.000₫|1.100.000₫'),

  sme('sapo', 'pharmacies', 'Nhà thuốc Cây Bàng', 'nhathuoccaybang', 'shop', 'Pharmacy', '#17805c', 'VND', 'vi', 'Dược sĩ tư vấn, giao tận nơi', 'Thực phẩm chức năng|Mẹ và bé|Khuyến mãi', 'Nhà thuốc đạt chuẩn: thuốc không kê đơn, vitamin, mẹ và bé. Thêm vào giỏ hàng, giao hàng nhanh.', '120.000₫|78.000₫'),
  sme('sapo', 'retail', 'Giày Bước Êm', 'giaybuocem', 'shop', 'ShoeStore', '#b3261e', 'VND', 'vi', 'Giày da khâu tay cho bàn chân Việt', 'Giày nam|Giày nữ|Sandal', 'Giày da thật, bảo hành keo chỉ 12 tháng. Thêm vào giỏ, giao hàng và đổi size miễn phí.', '890.000₫|1.190.000₫'),
  sme('sapo', 'workshops', 'Xe đạp Vòng Quay', 'xedapvongquay', 'bikes', 'BikeStore', '#e0641a', 'VND', 'vi', 'Sửa, bán và cho thuê xe đạp', 'Sửa xe đạp|Phụ tùng|Thuê xe theo ngày', 'Tiệm xe đạp: sửa xe, thay phụ tùng, xe đạp địa hình và xe trẻ em.', '150.000₫|4.500.000₫'),
  sme('sapo', 'salons', 'Tóc Mây Studio', 'tocmay', 'salon', 'HairSalon', '#a83e6c', 'VND', 'vi', 'Cắt, uốn, nhuộm theo khuôn mặt', 'Cắt tóc|Nhuộm tóc|Đặt lịch', 'Salon tóc với thợ mười năm nghề. Cắt tóc, gội đầu, uốn và nhuộm. Đặt lịch trước.', '180.000₫|950.000₫'),
  sme('sapo', 'wholesale', 'Bao Bì Tre Việt', 'baobitreviet', 'shop', 'WholesaleStore', '#5b7f1f', 'VND', 'vi', 'Hộp giấy, túi giấy cho cửa hàng', 'Hộp giấy|Túi giấy|Báo giá', 'Bao bì giấy in theo yêu cầu cho cửa hàng thời trang. Thêm vào giỏ hàng, giao hàng tận nơi.', '2.500₫|4.200₫'),

  sme('next', 'agencies', 'Fathom Field', 'fathomfield', 'studio', 'ProfessionalService', '#4b3bd1', 'USD', 'en-US', 'Brand and product design for climate teams', 'Selected work|Branding|Capabilities', 'A design studio. Branding, identity, typography and web design. See our portfolio.', '$9,000|$24,000'),
  sme('next', 'clinics', 'Marlow Dental Rooms', 'marlowdental', 'vet', 'Dentist', '#127fa3', 'GBP', 'en-GB', 'Calm dentistry in the old bank', 'Check-ups|Hygienist|New patients', 'A dental clinic taking new patients. Dentist appointments, implants and whitening.', '£65|£95'),
  sme('next', 'cafes', 'Paper Lantern Noodles', 'paperlantern', 'restaurant', 'Restaurant', '#c22b34', 'SGD', 'en-SG', 'Hand-pulled noodles until late', 'Menu|Book a table|Private dining', 'A noodle restaurant. Lunch and dinner, our chef pulls noodles to order. Table reservations.', '$14.00|$18.00'),
  sme('next', 'salons', 'The Quiet Chair', 'thequietchair', 'salon', 'HairSalon', '#8c5a7a', 'CAD', 'en-CA', 'Haircuts without the small talk', 'Haircuts|Balayage|Our stylists', 'A hair salon for people who like silence. Cut, colour and balayage by senior stylists.', '$70|$190'),
  sme('next', 'workshops', 'Dovetail Yard', 'dovetailyard', 'builders', 'HomeAndConstructionBusiness', '#a8611b', 'GBP', 'en-GB', 'Kitchens and stairs, made and fitted', 'Kitchens|Loft stairs|Renovation', 'Joinery workshop and builders. We design, make and fit: renovation, loft and extension work.', '£4,200|£11,500'),

  sme('webflow', 'agencies', 'Northbound Type', 'northboundtype', 'studio', 'Organization', '#e2502b', 'EUR', 'en-IE', 'Identity systems that travel', 'Work|Branding|Contact', 'A branding agency of six. Identity, typography, packaging. A portfolio of forty brands.', '€8,000|€15,000'),
  sme('webflow', 'clinics', 'Fernhill Physio', 'fernhillphysio', 'vet', 'MedicalClinic', '#1d8a72', 'AUD', 'en-AU', 'Back to running, properly', 'Sports injuries|Post-surgery|Book a visit', 'A physio clinic with three practitioners. Book a health check, bring your doctor letter.', '$95|$140'),
  sme('webflow', 'cafes', 'Marble Spoon', 'marblespoon', 'restaurant', 'CafeOrCoffeeShop', '#b8860b', 'GBP', 'en-GB', 'Brunch until it runs out', 'Brunch menu|Lunch|Find us', 'A cafe on the corner. Brunch, lunch and cakes. Walk in or reserve a table.', '£9.50|£12.00'),
  sme('webflow', 'workshops', 'Kiln & Kin', 'kilnandkin', 'shop', 'LocalBusiness', '#9c4a2f', 'USD', 'en-US', 'Pottery classes and a small shop', 'Shop mugs|Evening classes|Gift cards', 'A pottery studio with a shop: ceramic mugs, bowls and plates. Add to cart, shipping in the US.', '$38.00|$65.00'),
  sme('webflow', 'wholesale', 'Saltbox Supply', 'saltboxsupply', 'roastery', 'WholesaleStore', '#2b6a99', 'CAD', 'en-CA', 'Pantry staples by the pallet', 'Coffee beans|Chocolate|Wholesale terms', 'A food wholesaler for bakeries: flour, chocolate, coffee beans. Factory direct.', '$48.00|$310.00'),

  sme('squarespace', 'salons', 'Fig & Fringe', 'figandfringe', 'salon', 'BeautySalon', '#6d3b8e', 'GBP', 'en-GB', 'Colour, cut and a cup of tea', 'Haircut|Colour|Nails', 'An independent hair and beauty salon. Haircuts, balayage, blow dry and nails.', '£48|£120'),
  sme('squarespace', 'cafes', 'Low Tide Cafe', 'lowtidecafe', 'restaurant', 'Restaurant', '#157a8a', 'AUD', 'en-AU', 'Breakfast with sand on your feet', 'Menu|Dinner on Fridays|Catering', 'Beach cafe. Breakfast, lunch and Friday dinner. See the menu, book a table.', '$18|$26'),
  sme('squarespace', 'ceramics', 'Ash Glaze Studio', 'ashglaze', 'shop', 'Store', '#7d5a3c', 'USD', 'en-US', 'Wood-fired pots by one pair of hands', 'Shop|Vases|Commissions', 'Wood-fired ceramics: vases, bowls and tea sets. Add to cart. Ships in a week, returns welcome.', '$85.00|$140.00'),
  sme('squarespace', 'agencies', 'Common Margin', 'commonmargin', 'studio', 'ProfessionalService', '#c9356e', 'EUR', 'en-IE', 'Editorial design for quiet brands', 'Portfolio|Branding|Journal', 'Design studio for books, identity and typography. Creative direction and branding.', '€2,400|€6,000'),
  sme('squarespace', 'bakeries', 'Morning Bannock', 'morningbannock', 'roastery', 'Bakery', '#a4561c', 'CAD', 'en-CA', 'Bannock, bread and butter', 'Bread|Cakes|Our bakery', 'A bakery on the prairie. Bread, bannock and cakes, baked daily and gone by noon.', '$9|$32'),

  sme('wordpress', 'clinics', 'Phòng khám Nắng Mai', 'phongkhamnangmai', 'vet', 'MedicalClinic', '#1a7fb5', 'VND', 'vi', 'Khám nhi và gia đình', 'Khám nhi|Tiêm chủng|Đặt lịch khám', 'Phòng khám gia đình: bác sĩ nhi, nội tổng quát, tiêm phòng. Đặt lịch khám trong ngày.', '250.000 đ|400.000 đ'),
  sme('wordpress', 'workshops', 'Rowan & Rafter', 'rowanandrafter', 'builders', 'RoofingContractor', '#8b2f1e', 'GBP', 'en-GB', 'Roofs mended before the rain', 'Roof repair|Loft conversions|Free quote', 'Roofers and builders since 1998. Roofing, renovation, extension and loft work.', '£180|£5,400'),
  sme('wordpress', 'salons', 'Tiệm nail Hồng Phấn', 'nailhongphan', 'salon', 'NailSalon', '#d0457b', 'VND', 'vi', 'Móng xinh trong một giờ', 'Sơn gel|Đắp móng|Đặt lịch', 'Tiệm nail và làm đẹp: sơn gel, đắp móng, chăm sóc da tay. Đặt lịch qua điện thoại.', '150.000 đ|350.000 đ'),
  sme('wordpress', 'agencies', 'Xưởng Chữ', 'xuongchu', 'studio', 'Organization', '#3a3fbf', 'VND', 'vi', 'Thiết kế nhận diện cho quán nhỏ', 'Dự án|Thiết kế logo|Liên hệ', 'Studio thiết kế nhận diện thương hiệu, bao bì và bảng hiệu. Quảng cáo và sáng tạo.', '12.000.000 đ|35.000.000 đ'),
  sme('wordpress', 'cafes', 'Hearth & Heron', 'hearthandheron', 'restaurant', 'Restaurant', '#5a6b1c', 'NZD', 'en-NZ', 'Fire-cooked dinner by the river', 'Dinner menu|Wine|Reservations', 'A restaurant with one oven. Dinner menu changes daily, our chef cooks over fire. Reserve a table.', '$34|$48'),

  sme('wix', 'salons', 'Copper Comb Barbers', 'coppercomb', 'salon', 'HairSalon', '#b4561f', 'GBP', 'en-GB', 'Fades, shaves and a flat white', 'Haircuts|Beard trims|Book now', 'Barber shop. Haircut, fade, beard trim and hot towel shave with a barber you know.', '£22|£35'),
  sme('wix', 'clinics', 'Nha khoa Răng Khểnh', 'nhakhoarangkhenh', 'vet', 'Dentist', '#0c8f8f', 'VND', 'vi', 'Nhổ răng êm, niềng răng chậm mà chắc', 'Niềng răng|Trám răng|Đặt hẹn', 'Nha khoa gia đình. Bác sĩ khám, trám, niềng và cấy ghép răng. Phòng khám mở cả chủ nhật.', '300.000 ₫|1.500.000 ₫'),
  sme('wix', 'bakeries', 'Butter Lane Bakes', 'butterlanebakes', 'roastery', 'Bakery', '#c4527a', 'USD', 'en-US', 'Celebration cakes and weekday buns', 'Cakes|Bread|Order ahead', 'Home bakery. Custom cakes, bread and buns baked to order.', '$45|$6'),
  sme('wix', 'agencies', 'Kite & Compass', 'kiteandcompass', 'studio', 'Organization', '#256d9b', 'AUD', 'en-AU', 'Marketing for places people visit', 'Branding|Campaigns|Portfolio', 'A small creative agency. Branding, web design and photography for tourism.', '$3,500|$12,000'),
  sme('wix', 'retail', 'Little Larch Toys', 'littlelarch', 'shop', 'ToyStore', '#2f8f4e', 'EUR', 'en-IE', 'Wooden toys that outlive childhood', 'Shop all|Puzzles|Gift sets', 'Wooden toys and puzzles. Add to cart, free shipping over €50 and returns for 60 days.', '€28.00|€42.00'),

  sme('static', 'workshops', 'Gable End Joinery', 'gableend', 'builders', 'GeneralContractor', '#7c3f12', 'GBP', 'en-GB', 'Windows and doors made to measure', 'Sash windows|Doors|Extensions', 'Joinery and building work. Renovation, extension, windows. Ask our builders for a quote.', '£640|£1,200'),
  sme('static', 'clinics', 'Harrow Lane Vets', 'harrowlanevets', 'vet', 'VeterinaryCare', '#2a7f62', 'GBP', 'en-GB', 'Looking after pets since 1987', 'Vaccinations|Puppy checks|Emergencies', 'Veterinary clinic for dogs, cats and rabbits. Vaccination, neutering and pet health plans.', '£42|£55'),
  sme('static', 'cafes', 'Quán Cơm Bà Sáu Hiền', 'combasauhien', 'restaurant', 'Restaurant', '#b8331f', 'VND', 'vi', 'Cơm nhà nấu, đổi món mỗi ngày', 'Thực đơn hôm nay|Đặt tiệc|Chỉ đường', 'Quán ăn gia đình. Thực đơn đổi mỗi ngày, có món chay. Nhận đặt bàn và đặt tiệc.', '45.000đ|60.000đ'),
  sme('static', 'pharmacies', 'Bridgegate Chemist', 'bridgegatechemist', 'shop', 'Pharmacy', '#19693f', 'GBP', 'en-GB', 'Prescriptions and good advice', 'Prescriptions|Remedies|Delivery', 'Independent pharmacy. Order remedies and vitamins, add to basket, free shipping in town.', '£6.20|£11.00'),
  sme('static', 'wholesale', 'Millrace Grain Co', 'millracegrain', 'roastery', 'WholesaleStore', '#a07414', 'USD', 'en-US', 'Flour milled the week you order', 'Bread flour|Bulk grain|Trade prices', 'Wholesale flour for bakers. Bread flour, rye and beans by the pallet, from our own factory mill.', '$38.00|$96.00'),
]

// ---- the ten ways a page is written

const DRAWN = 'M4 4h40v40H4z'.repeat(14)
const rgb = (hex: string) => [1, 3, 5].map((n) => Number.parseInt(hex.slice(n, n + 2), 16)), slug = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '')
const hsl = (hex: string) => { const [r, g, b] = rgb(hex).map((n) => n / 255) as [number, number, number], top = Math.max(r, g, b), low = Math.min(r, g, b), l = (top + low) / 2, d = top - low, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = d ? 60 * (top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0; return [h, s * 100, l * 100].map((n) => Math.round(n * 10) / 10) as [number, number, number] }
const esc = (text: string) => text.replaceAll('&', '&amp;'), body = (one: Sme, price = (said: string) => `<span class="price">${said}</span>`) => `${one.heads.map((head) => `<h2>${esc(head)}</h2>`).join('')}<p>${esc(one.words)}</p>${one.prices.map(price).join('')}`
const ld = (value: object) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`, FOOT = '<footer><img src="/pay/visa.png" alt="Visa"><a href="https://www.facebook.com/x"><img src="/social/facebook.svg" alt="Facebook"></a>'
/** A thin site says less of itself. */
const BUILD: Record<Stack, (one: Sme, at: string, thin: boolean) => Built> = {
  shopify: (one, at, thin) => {
    const logo = `${at}cdn/shop/files/${thin ? 'Untitled_design_4' : `${slug(one.name)}-logo`}.png`
    return { logo: `${logo}?v=1712&width=600`, sheets: [`.button{background-color:rgba(var(--color-button),1)}.shopify-payment-button__button{background:#5a31f4}.field{border-color:#121212}`], html: `<!doctype html><html class="no-js" lang="${one.lang.split('-')[0]}"><head><meta name="theme-color" content=""><title>${esc(thin ? `${one.line} – ${one.name}` : one.name)}</title><link rel="icon" type="image/png" href="//${one.host}/cdn/shop/files/fav.png?width=32"><meta property="og:site_name" content="${esc(one.name)}"><meta property="og:title" content="${esc(one.line)}"><script>var Shopify = Shopify || {};Shopify.shop = "a1b2-c3.myshopify.example";Shopify.locale = "en";Shopify.currency = {"active":"${one.money}","rate":"1.0"};Shopify.country = "${one.lang.split('-')[1]}";</script><style>:root,.color-background-1{--color-background:255,255,255;--color-foreground:18,18,18;--color-shadow:18,18,18;--color-button:${rgb(one.colour).join(',')};--color-button-text:255,255,255}</style></head><body><div class="announcement-bar">Welcome</div><header class="header"><details><img src="/cdn/shop/files/brands-banner.jpg?width=900" alt="" width="900"></details><h1 class="header__heading"><a href="/" class="header__heading-link"><img src="${logo}?v=1712&amp;width=600" srcset="${logo}?v=1712&amp;width=300 300w, ${logo}?v=1712&amp;width=600 600w" alt="${thin ? '' : esc(one.name)}" class="header__heading-logo"></a></h1></header>${body(one)}${thin ? '' : ld({ '@context': 'http://schema.org', '@type': 'Organization', name: one.name, sameAs: [''], url: at })}${FOOT}<small>© 2026, ${esc(one.name)} Powered by Shopify</small></footer></body></html>` }
  },
  woocommerce: (one, at, thin) => {
    const logo = `${at}wp-content/uploads/2025/03/${thin ? 'cropped-IMG_2041' : `${slug(one.name)}`}.png`
    return { logo, sheets: [`.single_add_to_cart_button.button.alt{background-color:#7f54b3}a{color:#2271b1}`], html: `<!DOCTYPE html><html lang="${one.lang}"><head><title>${esc(thin ? `${one.line} - ${one.name}` : `${one.name} - ${one.line}`)}</title><link rel="icon" href="${at}wp-content/uploads/fav-32x32.png" sizes="32x32"><meta name="generator" content="WooCommerce 9.4.1"><style>:root{--wp--preset--color--vivid-red:#cf2e2e;--wp--preset--color--luminous-vivid-orange:#ff6900;--wp--preset--color--primary:${one.colour};--wp--preset--color--base:#ffffff}</style>${thin ? '' : `<script type="application/ld+json" class="yoast-schema-graph">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', '@id': at, name: `Home - ${one.name}` }, { '@type': 'WebSite', name: one.name, publisher: { '@id': `${at}#organization` } }, { '@type': 'Organization', '@id': `${at}#organization`, name: one.name, logo: { '@id': `${at}#/schema/logo/image/` } }, { '@type': 'ImageObject', '@id': `${at}#/schema/logo/image/`, contentUrl: logo, url: logo }] })}</script>`}</head><body><header id="masthead"><div class="site-branding"><a href="${at}" class="custom-logo-link" rel="home"><img width="240" height="80" src="${logo}" class="custom-logo" alt="${esc(one.name)}"></a></div></header>${body(one, (said) => `<span class="woocommerce-Price-amount amount"><bdi>${said}</bdi></span>`)}<script>var wcSettings = {"currency":{"code":"${one.money}","precision":2}};</script>${FOOT}<p>&copy; ${esc(one.name)} 2026</p><a href="https://theme.example/">Built with Storefront &amp; WooCommerce</a></footer></body></html>` }
  },
  haravan: (one, at, thin) => {
    const logo = `https://theme.hstatic.example/20000/100/14/${thin ? 'logo' : `${slug(one.name)}`}.png?v=88`
    return { logo, sheets: [`:root{--mainColor:${one.colour}}.btn-buy{background:${one.colour}}.zalo{background:#0068ff}.price{color:#ff0000}`], html: `<!DOCTYPE html><html lang="vi"><head><title>${thin ? `Trang chủ | ${one.name}` : `${one.name} – ${one.line}`}</title>${thin ? '' : `<meta property="og:site_name" content="${one.name}">`}<meta property="og:type" content="website"><link rel="shortcut icon" href="https://theme.hstatic.example/20000/100/14/favicon.png"><script>var Haravan = Haravan || {};Haravan.shop = '${one.host.split('.')[0]}.myharavan.example';Haravan.theme = {"name":"Suplo","id":100,"role":"main"};</script></head><body><header class="main-header"><div class="wrap-logo"><a href="/"><img src="//theme.hstatic.example/20000/100/14/${thin ? 'logo' : slug(one.name)}.png?v=88" alt="${one.name}"></a></div></header><img class="banner" src="/slide_1.jpg" alt="banner 1" width="1600">${body(one)}${FOOT}<p>Copyright © 2026 ${one.name}. Powered by Haravan</p></footer></body></html>` }
  },
  sapo: (one, at, thin) => {
    const logo = `https://bizweb.dktcdn.example/100/522/themes/90/assets/logo.png?1699`
    return { logo, sheets: [`.btn-primary{background-color:${one.colour};border-color:${one.colour}}.header{background:${one.colour}}.label-sale{background:#ff0000}`], html: `<!DOCTYPE html><html lang="vi"><head><title>${thin ? `${one.name} | ${one.line}` : one.name}</title><meta name="description" content="${one.line}. ${one.name}."><meta property="og:title" content="${one.name}">${thin ? '' : ld({ '@context': 'http://schema.org', '@type': one.type, name: one.name, url: at, currenciesAccepted: 'VND', address: { '@type': 'PostalAddress', streetAddress: '12 Đường Hoa Sứ' } })}<script>var Bizweb = Bizweb || {};Bizweb.store = 'shop-1.mysapo.example';Bizweb.template = 'index';</script></head><body><div class="header"><div class="logo-wrapper"><a href="/" class="logo-link"><img class="img-responsive lazy" src="data:image/png;base64,R0lG" data-src="//bizweb.dktcdn.example/100/522/themes/90/assets/logo.png?1699" alt="${thin ? '' : one.name}"></a></div></div>${body(one)}${FOOT}<span>© Bản quyền thuộc về ${one.name} | Cung cấp bởi Sapo</span></footer></body></html>` }
  },
  next: (one, at, thin) => {
    const file = `/${thin ? 'mark' : 'logo'}.svg`, [h, s, l] = hsl(one.colour), logo = `${at}_next/image?url=${encodeURIComponent(file)}&w=384&q=75`
    return { logo, sheets: [`:root{--background:0 0% 100%;--foreground:222 47% 11%;--primary:${h} ${s}% ${l}%;--ring:215 20% 65%}.bg-primary{background-color:hsl(var(--primary))}`], html: `<!DOCTYPE html><html lang="${one.lang}"><head><meta charSet="utf-8"/><title>${esc(thin ? `${one.line} | ${one.name}` : `Home | ${one.name}`)}</title><meta name="description" content="${esc(one.line)}. ${esc(one.words)}"/>${thin ? '' : `<meta name="application-name" content="${esc(one.name)}"/><meta property="og:site_name" content="${esc(one.name)}"/>`}<link rel="icon" href="/favicon.ico" sizes="any"/>${thin ? '' : ld({ '@context': 'https://schema.org', '@type': one.type, name: one.name, priceRange: '££' })}</head><body><div id="__next"><header class="sticky top-0"><a class="flex items-center" aria-label="${esc(one.name)} home" href="/"><img alt="${thin ? '' : esc(one.name)}" loading="lazy" width="160" height="40" decoding="async" srcSet="/_next/image?url=${encodeURIComponent(file)}&amp;w=256&amp;q=75 1x, /_next/image?url=${encodeURIComponent(file)}&amp;w=384&amp;q=75 2x" src="/_next/image?url=${encodeURIComponent(file)}&amp;w=384&amp;q=75"/></a></header><main>${body(one)}<img alt="Trusted by Acme logo" src="/clients/acme-logo.svg"/></main><footer>© 2026 ${esc(one.name)}. All rights reserved.</footer></div><script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"currency":"${one.money}"}},"locale":"${one.lang}"}</script></body></html>` }
  },
  webflow: (one, _at, thin) => {
    const logo = `https://cdn.website-files.example/65f0/${thin ? '65f1_Frame%2012.svg' : `65f1_${slug(one.name)}-logo.svg`}`
    return { logo, sheets: [`:root{--base-color-brand--${thin ? 'accent' : 'primary'}:${one.colour};--white:#fff}.w-button{background-color:#3898ec}.button{background-color:var(--base-color-brand--primary)}.w-form-done{background-color:#ddd}`], html: `<!DOCTYPE html><!-- Last Published: Tue Mar 03 2026 --><html data-wf-domain="${one.host}" data-wf-page="65f0" data-wf-site="65ef" lang="${thin ? 'en' : one.lang}"><head><meta charset="utf-8"/><title>${esc(thin ? one.line : `${one.name} | ${one.line}`)}</title><meta content="${esc(one.line)}" property="og:title"/><meta content="Webflow" name="generator"/><link href="https://cdn.website-files.example/65f0/fav.png" rel="shortcut icon" type="image/x-icon"/>${thin ? `<meta property="og:locale" content="${one.lang.replace('-', '_')}"/>` : ''}</head><body><div data-animation="default" class="navbar w-nav" role="banner"><a href="/" aria-current="page" class="navbar_logo-link w-nav-brand w--current"><img src="${logo}" loading="lazy" alt="" class="navbar_img"/></a><nav role="navigation" class="w-nav-menu"><a href="/work">Work</a></nav></div>${body(one)}<section class="logos"><img src="https://cdn.website-files.example/65f0/client-logo-1.svg" alt="Client logo"/></section>${FOOT}<div>© 2026 ${esc(one.name)}. All rights reserved.</div></footer></body></html>` }
  },
  squarespace: (one, _at, thin) => {
    const [h, s, l] = hsl(one.colour), logo = `https://images.squarespace-cdn.example/content/v1/60a/${thin ? 'IMG_0031.png' : `${slug(one.name)}.png`}?format=1500w`
    return { logo, sheets: [`:root{--accent-hsl:${h},${s}%,${l}%;--black-hsl:0,0%,0%;--safeLightAccent-hsl:${h},${s}%,${l}%}.sqs-block-button-element{background:hsla(var(--accent-hsl),1)}`], html: `<!doctype html><html xmlns:og="http://opengraphprotocol.org/schema/" lang="${one.lang}"><head><title>${esc(thin ? `Home — ${one.name}` : one.name)}</title><link rel="shortcut icon" type="image/x-icon" href="https://images.squarespace-cdn.example/content/v1/60a/favicon.ico"/>${thin ? '' : `<meta property="og:site_name" content="${esc(one.name)}"/>`}<meta property="og:title" content="${esc(thin ? 'Home' : one.name)}"/><script>Static.SQUARESPACE_CONTEXT = {"website":{"siteTitle":"${one.name}","currencyCode":"${one.money}"},"websiteSettings":{"storeSettings":{"storeCurrency":"${one.money}"}}};</script>${ld({ '@context': 'http://schema.org', '@type': 'WebSite', url: `https://${one.host}`, name: one.name, image: `//${logo.slice(8)}` })}</head><body><header id="header" class="header"><div class="header-title-logo"><a href="/" data-animation-role="header-element"><img elementtiming="nbf-header-logo-desktop" src="//${logo.slice(8)}" alt="${thin ? '' : esc(one.name)}" fetchpriority="high"></a></div></header>${body(one)}${FOOT}</footer></body></html>` }
  },
  wordpress: (one, at, thin) => {
    const svg = `<svg class="${thin ? 'header-mark' : 'site-logo'}" viewBox="0 0 220 48"><path fill="${one.colour}" d="${DRAWN}"/></svg>`
    return { logo: svg, sheets: [`:root{--e-global-color-primary:${one.colour};--e-global-color-secondary:#54595f;--e-global-color-accent:#61ce70}.wp-block-button__link{background-color:#32373c}`], html: `<!DOCTYPE html><html lang="${one.lang}"><head><title>${esc(thin ? `${one.line} | ${one.name}` : `${one.name} | ${one.line}`)}</title><meta name="generator" content="WordPress 6.8">${thin ? '' : `<meta property="og:locale" content="${one.lang === 'vi' ? 'vi_VN' : one.lang.replace('-', '_')}"><meta property="og:site_name" content="${esc(one.name)}">${ld({ '@context': 'https://schema.org', '@type': one.type, name: one.name, url: at })}`}<link rel="icon" href="${at}wp-content/uploads/cropped-fav-192x192.png" sizes="192x192"></head><body><header class="wp-block-template-part"><p class="site-title"><a href="${at}" rel="home">${svg}<span class="screen-reader-text">${esc(one.name)}</span></a></p><button><svg viewBox="0 0 24 24"><path d="${DRAWN}"/></svg></button></header>${body(one)}${FOOT}<p>© ${esc(one.name)}</p><a href="https://wordpress.example">Proudly powered by WordPress</a></footer></body></html>` }
  },
  wix: (one, _at, thin) => {
    const file = `https://static.wixstatic.example/media/ab12_9f~mv2.png/v1/fill`, end = thin ? 'ab12_9f~mv2.png' : `${encodeURIComponent(`${one.name} logo`)}.png`, logo = `${file}/w_360,h_120,al_c,q_85/${end}`
    return { logo: new URL(logo).href, sheets: [], html: `<!DOCTYPE html><html lang="${one.lang.split('-')[0]}"><head><meta name="generator" content="Wix.com Website Builder"/><title>${esc(thin ? `HOME | ${one.name}` : `${one.name} | ${one.line}`)}</title><meta property="og:title" content="${esc(thin ? `HOME | ${one.name}` : one.name)}"/><meta property="og:site_name" content="${thin ? 'My Site' : esc(one.name)}"/><meta property="og:locale" content="${one.lang === 'vi' ? 'vi_VN' : one.lang.replace('-', '_')}"/><link rel="shortcut icon" href="https://static.wixstatic.example/ficons/ab12.ico" type="image/png"/><style data-url="theme">:root{--color_0:255,255,255;--color_1:255,255,255;--color_2:0,0,0;--color_3:237,28,36;--color_4:0,136,203;--color_11:255,255,255;--color_15:32,32,32;--color_18:${rgb(one.colour).join(',')}}</style></head><body><header id="SITE_HEADER"><div id="comp-kx1"><a data-testid="linkElement" href="https://${one.host}" target="_self"><wow-image id="img_comp-kx1"><img src="${file}/w_180,h_60,al_c,q_85/${end}" srcSet="${file}/w_180,h_60,al_c,q_85/${end} 1x, ${file}/w_360,h_120,al_c,q_85/${end} 2x" alt="${thin ? 'ab12.png' : `${esc(one.name)} logo`}" style="width:180px;height:60px"></wow-image></a></div></header>${body(one)}<footer>©2026 by ${esc(one.name)}. Proudly created with Wix.com</footer></body></html>` }
  },
  static: (one, at, thin) => ({ logo: `${at}images/${thin ? 'header.gif' : 'logo.gif'}`, sheets: [], html: `<HTML><HEAD><TITLE>${esc(thin ? `Welcome to ${one.name}` : `${one.name} - ${one.line}`)}</TITLE><META NAME="description" CONTENT="${esc(one.line)}">${thin ? '' : `<META HTTP-EQUIV="Content-Language" CONTENT="${one.lang}">`}<STYLE>BODY{font-family:Georgia,serif;color:#222}H1{color:${one.colour}}.bar{background:${one.colour}}</STYLE></HEAD><BODY BGCOLOR="#FFFFFF"><TABLE><TR><TD><A HREF="index.html"><IMG SRC='images/${thin ? 'header.gif' : 'logo.gif'}' ALT='${esc(one.name)}' WIDTH=300></A></TD></TR></TABLE><H1>${esc(thin ? one.line : one.name)}</H1>${body(one)}<IMG SRC="images/front.jpg" WIDTH=640><P>Copyright 2026 ${esc(one.name)}</P></BODY></HTML>` }),
}

// ---- how well it is read

const PARTS = ['brand', 'logo', 'colour', 'money', 'locale', 'trade'] as const
type Score = Record<typeof PARTS[number], boolean>
const near = (a: string | undefined, z: string) => !!a && rgb(a).every((n, at) => Math.abs(n - rgb(z)[at]!) <= 3)
function score(one: Sme, built: Built, seen: Seen): Score {
  return { brand: seen.name === one.name, logo: (seen.marks[0]?.url ?? seen.marks[0]?.svg) === built.logo, colour: near(seen.colours[0], one.colour), money: seen.currency === one.money, locale: seen.locale === one.lang || seen.locale?.split('-')[0] === one.lang, trade: tradesOf(seen.words).slice(0, 2).some(({ one: ready, points }) => points > 0 && ready.id === one.trade) }
}
const build = (one: Sme, n: number) => BUILD[one.stack](one, `https://${one.host}/`, n % 2 === 1)
type Less = (html: string) => string
function run(read: typeof readWebsite = readWebsite, less: Less = (html) => html) {
  const rows = SMES.map((one, n) => { const whole = build(one, n), built = { ...whole, html: less(whole.html) }, seen = read(built.html, `https://${one.host}/`, built.sheets); return { one, seen, got: score(one, built, seen) } })
  return { rows, share: Object.fromEntries(PARTS.map((part) => [part, rows.filter(({ got }) => got[part]).length / rows.length])) as Record<typeof PARTS[number], number>, missed: rows.flatMap(({ one, seen, got }) => PARTS.filter((part) => !got[part]).map((part) => `${one.stack} ${one.name}: ${part} (${part === 'brand' ? seen.name : part === 'logo' ? seen.marks[0]?.url ?? seen.marks[0]?.svg?.slice(0, 40) : part === 'colour' ? seen.colours[0] : part === 'money' ? seen.currency : part === 'locale' ? seen.locale : tradesOf(seen.words).slice(0, 2).map(({ one: ready }) => ready.id).join()})`)) }
}

/** One thing a page says of itself, taken away from all fifty: a real site leaves out what it likes. */
const WITHOUT: Record<string, Less> = {
  title: (html) => html.replace(/<title>[^]*?<\/title>/i, ''),
  meta: (html) => html.replace(/<meta[^>]+(?:og:|application-name)[^>]*>/gi, ''),
  data: (html) => html.replace(/<script type="application\/ld\+json"[^]*?<\/script>/g, ''),
  alt: (html) => html.replace(/\salt=(?:"[^"]*"|'[^']*')/gi, ''),
  holder: (html) => html.replace(/(?:©|&copy;|Copyright)[^<]*/g, ''),
}

describe('fifty made-up businesses on ten stacks', () => {
  it('are fifty, five to a stack, of every kind, and nobody real', () => {
    expect(SMES).toHaveLength(50); expect(new Set(SMES.map((one) => one.name)).size).toBe(50); expect(new Set(SMES.map((one) => one.host)).size).toBe(50)
    for (const stack of Object.keys(BUILD)) expect(SMES.filter((one) => one.stack === stack), stack).toHaveLength(5)
    expect([...new Set(SMES.map((one) => one.kind))].sort()).toEqual(['agencies', 'bakeries', 'cafes', 'ceramics', 'clinics', 'pharmacies', 'retail', 'salons', 'wholesale', 'workshops'])
    for (const [n, one] of SMES.entries()) { const { html } = build(one, n); expect(one.host).toMatch(/^[a-z]+\.example$/); expect(html).not.toMatch(/tel:|mailto:|[\w.]+@[\w-]+\.\w+/) }
  })
  it('are read for their name, logo, colour, money, language and trade, in under two seconds and without the internet', () => {
    const out = vi.fn(() => { throw new Error('No reading goes outside') }); vi.stubGlobal('fetch', out)
    try {
      const from = performance.now(), { share, missed } = run(), took = performance.now() - from, why = missed.join('\n')
      expect(share.brand, why).toBeGreaterThanOrEqual(.92); expect(share.logo, why).toBeGreaterThanOrEqual(.88); expect(share.trade, why).toBeGreaterThanOrEqual(.85)
      expect(share.colour, why).toBeGreaterThanOrEqual(.9); expect(share.money, why).toBeGreaterThanOrEqual(.92); expect(share.locale, why).toBeGreaterThanOrEqual(.9)
      expect(took).toBeLessThan(2_000); expect(out).not.toHaveBeenCalled()
    } finally { vi.unstubAllGlobals() }
  })
  it('no stack is left behind: each reads at least four names and four logos of its five', () => {
    const { rows } = run(); for (const stack of Object.keys(BUILD)) for (const part of ['brand', 'logo'] as const) expect(rows.filter(({ one, got }) => one.stack === stack && got[part]).length, `${stack} ${part}`).toBeGreaterThanOrEqual(4)
  })
  it.each(Object.entries(WITHOUT))('stand on more than one leg: without their %s most are still known', (gone, less) => {
    const { share, missed } = run(readWebsite, less), why = `${gone}\n${missed.join('\n')}`
    expect(share.brand, why).toBeGreaterThanOrEqual(.8); expect(share.logo, why).toBeGreaterThanOrEqual(.8); expect(share.trade, why).toBeGreaterThanOrEqual(.8)
  })
})

describe('the measure itself', () => {
  it('tells a reader that is wrong: one planted fault, one part that falls to nothing, and the others stand', () => {
    const whole = run().share, wrong: [typeof PARTS[number], (seen: Seen) => Seen][] = [
      ['brand', (seen) => ({ ...seen, name: `${seen.name} Ltd` })], ['logo', (seen) => ({ ...seen, marks: seen.marks.slice(1) })], ['colour', (seen) => ({ ...seen, colours: ['#0d6efd'] })], ['money', (seen) => ({ ...seen, currency: 'XXX' })], ['locale', (seen) => ({ ...seen, locale: 'xx' })], ['trade', (seen) => ({ ...seen, words: '' })],
    ]
    for (const [part, spoil] of wrong) { const { share } = run((...asked) => spoil(readWebsite(...asked))); expect(share[part], part).toBeLessThan(.1); for (const other of PARTS) if (other !== part) expect(share[other], `${part} left ${other}`).toBe(whole[other]) }
  })
})

describe('what a page hides', () => {
  const AT = 'https://quay.example/', read = (html: string, sheets: string[] = []) => readWebsite(html, AT, sheets)
  it('never calls a business after its builder', () => { for (const one of ['My Site', 'My WordPress Blog', 'Home', 'Untitled', 'Trang chủ', 'quay.example']) expect(read(`<title>${one}</title><meta property="og:site_name" content="${one}">`).name, one).toBe('Quay') })
  it('forgives structured data a comment and a comma, and finds a logo that is only named', () => {
    const seen = read('<script type="application/ld+json"><!-- {"@graph":[{"@type":"Organization","name":"Molly Oak","logo":{"@id":"#l"},},{"@type":"ImageObject","@id":"#l","contentUrl":"/oak.png"}],} --></script>')
    expect([seen.name, seen.marks[0]?.url]).toEqual(['Molly Oak', `${AT}oak.png`])
  })
  it('takes no partner for the logo', () => { expect(read('<header><a href="/"><img src="/a1.png" alt=""></a><img src="/brands-x.png"></header><img src="/client-logo.svg">').marks.map((one) => one.url)).toEqual([`${AT}a1.png`]) })
  it('believes a bare "en" less than whatever says more', () => {
    expect([read('<html lang="en"><meta property="og:locale" content="vi_VN">').locale, read('<html lang="en-GB"><meta property="og:locale" content="en_US">').locale, read('<html lang="en"><p>Chào mừng bạn đến với quán cơm nhà nấu, đặt bàn trước để được phục vụ tốt hơn</p>').locale, read('<html lang="fr"><p>Bonjour</p>').locale, read('<p>Hello</p>').locale]).toEqual(['vi-VN', 'en-GB', 'vi', 'fr', undefined])
  })
  it('takes the colour a theme calls its own, not the ones every theme comes with', () => {
    expect(read('', [':root{--wp--preset--color--vivid-red:#cf2e2e;--wp--preset--color--primary:#0b4f5c}']).colours).toEqual(['#0b4f5c']); expect(read('', [':root{--color-button:11,79,92;--color-button-text:200,40,40}']).colours).toEqual(['#0b4f5c'])
  })
})
