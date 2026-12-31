// origin: siso build. Which of the ready-made businesses a website belongs to, from what stands on it.
import { fold } from '../base/fold.ts'
import { READY, type Ready } from '../ready/list.ts'

/** Said by everybody, whatever they do. */
const ANY = new Set(['food', 'service', 'services', 'maker', 'online', 'store', 'shop', 'home', 'care', 'team', 'office', 'company', 'studio', 'small', 'and', 'the', 'custom', 'order', 'orders', 'product', 'products', 'work', 'sell', 'web', 'health', 'property', 'management', 'facility', 'maintenance', 'transport', 'moving', 'creative', 'brand', 'agency', 'trades', 'planner', 'party', 'practice', 'nha', 'cua', 'hang', 'dich', 'vu', 'ban'])
/** Only one of them says these. */
const OWN: Record<string, string> = {
  restaurant: 'restaurant menu pizza burger barbecue brunch lunch dinner dine dining chef table reservation sushi ramen noodle tapas cocktail cafe phe tra', roastery: 'roast roaster roastery bakery bread beans espresso brew brewery chocolate cacao wholesale',
  builders: 'plumber plumbing boiler heating electrician roof roofing renovation loft extension builder joinery', salon: 'salon hair hairdresser barber balayage haircut stylist nail blow', studio: 'branding identity typography designer portfolio',
  shop: 'cart basket shipping returns checkout wear shoe sneaker dress jacket clothing collection', vet: 'vet veterinary pet dog cat puppy vaccination neutering', law: 'solicitor lawyer attorney litigation court claim conveyancing', groomer: 'groomer grooming groom dog shampoo coat clip kennel',
  bikes: 'bike bicycle cycle cycling ebike gravel mtb',
  nursery: 'plant garden gardening flower pot seed shrub tree nursery bouquet', lettings: 'landlord tenant rent letting tenancy bedroom estate valuation', gym: 'gym fitness workout membership yoga pilates training class trainer', events: 'wedding event venue ceremony catering guest bride',
  vans: 'van truck rental fleet courier delivery haulage pickup vehicle car', cleaning: 'clean cleaner maid housekeeping carpet laundry deep dust',
}
/** Words that only mean it together. Vietnamese is written in syllables, and one alone says little: "cắt" is a haircut and "cat" a pet. */
const TOGETHER: Record<string, string> = {
  shop: 'gio hang|doi tra|giao hang toan quoc|thoi trang|quan ao|giay da|gom su|nha thuoc|duoc my pham|add to cart|add to basket|free shipping|ceramics|stoneware|pharmacy|chemist|skincare', restaurant: 'thuc don|dat ban|quan an|quan com|quan ca phe|nha hang|book a table|reserve a table', roastery: 'tiem banh|banh mi|banh kem|lo banh|rang xay|xuong rang|ca phe nhan|ban si|gia si|coffee beans|bread flour',
  salon: 'cat toc|lam toc|nhuom toc|uon toc|goi dau|tiem nail|son gel|lam dep|barber shop|beauty salon', vet: 'phong kham|nha khoa|bac si|tiem phong|tiem chung|thu y|dental clinic|new patients', bikes: 'xe dap|sua xe', studio: 'thiet ke|nhan dien|thuong hieu|quang cao|brand identity|web design', builders: 'xay dung|sua nha|dien nuoc|sash windows', nursery: 'cay canh|vuon uom|hoa tuoi', gym: 'phong tap|the hinh', lettings: 'cho thue nha|can ho|bat dong san', law: 'luat su|van phong luat|ke toan', events: 'tiec cuoi|to chuc su kien', vans: 'van chuyen|chuyen phat', cleaning: 've sinh|giat ui', groomer: 'cat tia|thu cung',
}
/** What a page calls itself for machines (schema.org), written as one word, so nobody says it in passing. */
const KIND: [string, RegExp][] = [
  ['restaurant', /^(?:restaurant|cafeorcoffeeshop|barorpub|fastfoodrestaurant|foodestablishment)$/], ['roastery', /^(?:bakery|brewery|distillery|wholesalestore)$/], ['salon', /^(?:hairsalon|beautysalon|nailsalon|dayspa|healthandbeautybusiness)$/], ['vet', /^(?:veterinarycare|dentist|physician|medicalclinic|medicalbusiness|physiotherapy)$/], ['bikes', /^(?:bikestore|autorepair|motorcyclerepair)$/], ['nursery', /^(?:gardenstore|florist)$/], ['gym', /^(?:exercisegym|healthclub|sportsactivitylocation)$/], ['law', /^(?:legalservice|attorney|notary|accountingservice)$/], ['lettings', /^(?:realestateagent|apartmentcomplex)$/], ['vans', /^movingcompany$/],
  ['builders', /^(?:homeandconstructionbusiness|generalcontractor|roofingcontractor|electrician|plumber|hvacbusiness|housepainter)$/], ['shop', /^(?:onlinestore|pharmacy|(?:clothing|shoe|toy|homegoods|furniture|jewelry|book|hobby|electronics|sportinggoods|grocery)store)$/],
]
const stem = (word: string) => word.replace(/(?:ing|ers|er|ies|es|s|y)$/, '')
const split = (words: string) => fold(words).split(/[^\p{L}\d]+/u)
const KNOWN = READY.map((one) => ({ one, own: new Set((OWN[one.id] ?? '').split(' ').map(stem)), also: new Set(split(`${one.trade.join(' ')} ${one.also}`).filter((word) => word.length > 2 && !ANY.has(word)).map(stem)) }))
/** How near each is. The top of a page says more than its foot, and one word said over and over is still one word. */
export function tradesOf(words: string): { one: Ready; points: number }[] {
  const heard = split(words).filter((one) => one.length > 2).map(stem), first = new Set(heard.slice(0, 80)), many = new Map<string, number>()
  for (const one of heard) many.set(one, (many.get(one) ?? 0) + 1)
  const worth = (word: string) => { const said = many.get(word) ?? 0; return said ? Math.log2(1 + said) + (first.has(word) ? 1.5 : 0) : 0 }
  const all = split(words), line = ` ${all.join(' ')} `, kinds = new Set(all.flatMap((word) => KIND.filter(([, is]) => is.test(word)).map(([id]) => id)))
  const more = (id: string) => (TOGETHER[id] ?? '').split('|').reduce((sum, said) => sum + (said && line.includes(` ${said} `) ? 2.6 : 0), 0) + (kinds.has(id) ? 5 : 0)
  return KNOWN.map(({ one, own, also }) => ({ one, points: more(one.id) + [...own].reduce((sum, word) => sum + worth(word) * 1.6, 0) + [...also].reduce((sum, word) => sum + (own.has(word) ? 0 : worth(word) * .6), 0) })).sort((a, z) => z.points - a.points)
}
/** The nearest, when it is clearly that one. */
export function tradeOf(words: string): Ready | null { const [one, next] = tradesOf(words); return one!.points >= 7 && one!.points > next!.points * 1.1 ? one!.one : null }
