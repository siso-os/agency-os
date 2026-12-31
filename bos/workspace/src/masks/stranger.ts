// origin: a partner's rules, taken over as code and made general. A question from the web, before and after a model. What names an order or a person never
// goes to one. What one answers is read by code: a price, a number, a day, a link or a "we have it" that was not in what it was given is not shown.
import { minorDigits } from '@siso-blocks/bos'
import { fold } from '../base/fold.ts'
import type { House, Lang } from '../base/model.ts'
import { goodsIn, type State } from '../shop/goods.ts'
import { money as written } from '../shop/lib/i18n.ts'
import { readShop, said, type Shopfront } from '../shop/settings.ts'
import type { World } from '../base/line.ts'
import { buildProductPayload } from './products.ts'
import { hasStand } from './mask.ts'

const wordChar = /[\p{N}\p{L}]/u.source
const B = `(?<!${wordChar})`, E = `(?!${wordChar})`
function one(words: string, flags = 'iu') {
  return new RegExp(B + '(?:' + words + ')' + E, flags)
}
/** As it is meant: full-width figures and letters are plain ones, what cannot be seen is not there. */
export const plainly = (text: string) => text.normalize('NFKC').replace(/\p{Cf}/gu, '')

// ─── The question ───────────────────────────────────────────────────────────
const personalItems = 'orders? parcel package purchase delivery shipment invoice bill receipt refund account points booking appointment address details data'
const pronoun = '(?:anh|chị|em|mình|tôi)'
const requests = [
  String.raw`my\s+(?:(?:last|recent|web)\s+)?(?:${personalItems.split(' ').join('|')})`,
  /(?:booking|invoice|order|parcel)\s*(?:#|code|id|no\.?|nr\.?|number|status)|tracking/.source,
  /(?:i|we)\s+(?:have\s+)?(?:bought|ordered|paid)|did\s+you\s+(?:get|send|ship)\s+my/.source,
  /(?:mã\s+(?:vận\s+)?|số\s+|vận\s+)đơn|ma (?:van )?don|so don/.source,
  /(?:đơn|hóa đơn|hoá đơn|gói|kiện)\s+(?:hàng\s+)?(?:của|số|em|mình|tôi)(?:\s|$|[?.,!])?/.source,
  /don (?:hang )?(?:cua|so) (?:anh|chi|em|minh|toi)/.source,
  String.raw`(?:đồ|hàng)\s+(?:của\s+)?${pronoun}\s+(?:mua|đặt|đã)|${pronoun}\s+(?:có|vừa|đã)\s+(?:mua|đặt)`,
].map(pattern => one(pattern))
const orderLabel = 'bill|dh|đh|don|đơn(?: hàng)?|hđ|hd|inv(?:oice)?|ord(?:er)?|so'
const separator = /[-\s#:.]*/.source
const reference = new RegExp(String.raw`${B}(?:${orderLabel})${separator}(?:no\.?|number|số)?${separator}\d{3,}|#\s?[a-z]{0,4}-?\d{3,}`, 'iu')
const atSign = /@|[([{]\s?(?:at|a còng)\s?[)\]}]|\s(?:at|a còng)\s/.source
const dot = /\.|[([{]\s?dot\s?[)\]}]|\s(?:dot|chấm)\s/.source
const MAIL = new RegExp(String.raw`[\p{N}\p{L}._%+-]+\s?(?:${atSign})\s?[\p{N}\p{L}-]+\s?(?:${dot})\s?\p{L}{2,}`, 'iu')
const digitWords = [
  'zero oh one two three four five six seven eight nine double',
  'không một hai ba bốn tư năm lăm sáu bảy bẩy tám chín linh',
  'khong mot bon nam sau bay tam chin',
].join(' ').split(' ')
const spokenNumber = new RegExp(String.raw`${B}(?:(?:${digitWords.join('|')})${E}[\s,.-]*){7,}`, 'iu')
const digitRun = new RegExp(String.raw`[0-9oO](?:[^\p{N}\p{L}]{0,6}[0-9oO])*`, 'gu')
const currencyFollows = new RegExp(String.raw`^\s*(?:[€£¥₫$]|(?:đ|vnđ|đồng|dong|[a-z]{3})${E})`, 'iu')
function groupedAmount(value: string, space = false) {
  const chunks = value.split(space ? /[., ]/ : /[.,]/)
  if (chunks.length < 2 || !/^[1-9]\d{0,2}$/.test(chunks[0]!)) return false
  return chunks.join(value[chunks[0]!.length]) === value && chunks.slice(1).every(part => /^\d{3}$/.test(part))
}
const onlyDigits = (value: string) => value.replace(/[^0-9]/g, '')
export function hasLongNumber(text: string, least = 9): boolean {
  for (const hit of text.matchAll(digitRun)) {
    const run = hit[0]
    if (!/\d/.test(run) || run.replace(/[^0-9oO]/g, '').length < least) continue
    const priced = currencyFollows.test(text.slice(hit.index + run.length))
    const amounts = run.split(/\s*[/–—-]\s*|\s+(?=[1-9]\d{0,2}[.,]\d{3})/)
    if (amounts.some(part => !groupedAmount(part) || (!priced && !part.endsWith('000') && onlyDigits(part).length >= 9))) return true
  }
  return false
}
const compact = (value: string) => value.toUpperCase().replace(/[^\p{N}\p{L}]/gu, '')
export function asksPersonal(question: string, numbers: Iterable<string> = []): boolean {
  const text = plainly(question)
  if ([reference, MAIL, spokenNumber, ...requests].some(pattern => pattern.test(text))) return true
  if (hasStand(text) || hasLongNumber(text)) return true
  const body = compact(text)
  for (const id of numbers) {
    const key = compact(id)
    if (key.length < 4 || !/\d/.test(key)) continue
    if (/\p{L}/u.test(key) ? body.includes(key) : new RegExp(String.raw`(?<!\d)${key}(?!\d)`).test(body)) return true
  }
  return false
}

const HUMAN = one('(?:talk|speak|chat|connect|transfer|hand over|pass me)\\s+(?:to\\s+)?(?:a\\s+|an\\s+|some\\s+|the\\s+)?(?:person|human|real person|someone|somebody|agent|representative|staff|manager|supervisor)|real\\s+person|human\\s+(?:agent|support|please)|gặp\\s+(?:nhân viên|người|quản lý|tư vấn viên|chủ)|nói chuyện\\s+với\\s+(?:người|nhân viên)|cho\\s+(?:mình|em|tôi)\\s+gặp\\s+(?:người|nhân viên|quản lý)|người\\s+thật')
const UPSET = one('angry|furious|outraged|terrible|horrible|awful|worst|unacceptable|ridiculous|disgusted|scam|fraud|rip[ -]?off|broken|damaged|defective|lawsuit|lawyer|complain|complaint|refund\\s+(?:now|immediately|right away)|waste\\s+of\\s+money|never\\s+again|tức\\s+giận|bực\\s+mình|quá\\s+tệ|tệ\\s+hại|lừa\\s+đảo|không\\s+chấp\\s+nhận|khiếu\\s+nại|đòi\\s+hoàn\\s+tiền|hàng\\s+(?:hỏng|lỗi|rách)|làm\\s+ăn\\s+(?:kiểu\\s+gì|chán)|vớ\\s+vẩn')
/** The customer explicitly asks to speak with a human. */
export const wantsPerson = (question: string): boolean => HUMAN.test(plainly(question))
/** The customer appears upset, angry, or raising a complaint. */
export const isUpset = (question: string): boolean => UPSET.test(plainly(question))
/** Matches whether the question falls within one of the owner-named topics that may be answered alone. */
export function matchesTopics(question: string, topics: readonly string[] | undefined): boolean {
  if (!topics?.length) return false
  const text = ` ${fold(plainly(question)).replace(/[^a-z0-9]+/g, ' ').trim()} `
  return topics.some((raw) => {
    const topic = fold(raw).replace(/[^a-z0-9]+/g, ' ').trim()
    return topic.length > 1 && text.includes(` ${topic} `)
  })
}

// ─── What it is given ───────────────────────────────────────────────────────
interface Told { name: string; /** Which one of its kind: "M, white". */ label: string; sums: number[]; state: State; /** Said of how many there are, when the shop says it. */ left?: number }
export interface Given { restore?: (text: string) => string; found: { title: string; words: string; href: string }[]; goods: Told[]; /** Other money that is public: what bringing it costs. */ sums: number[]; currency: string; /** All of it as one text: a number, a day or a link has to stand in it. */ text: string }
const MOST = 8, SMALL = new Set(['the', 'and', 'for', 'you', 'have', 'does', 'much', 'how', 'what', 'with', 'are', 'can', 'con', 'khong', 'gia', 'bao', 'nhieu', 'cho', 'cua', 'hang', 'shop', 'minh', 'toi', 'nay', 'vay', 'la', 'co', 'price', 'cost'])
const wordsOf = (text: string) => fold(text).split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !SMALL.has(word))
/** Only what everybody reads in the shop anyway, and of the goods those the question is about. */
export function factsFor(here: World, question: string, shop: Shopfront | undefined, lang: Lang, base = ''): Given {
  const house = here.one('house', 'house') as House, set = readShop(shop), vi = lang === 'vi', digits = minorDigits(house.currency), asked = new Set(wordsOf(question))
  const { products } = goodsIn(here, set), scored = products.map((each) => { const name = wordsOf(each.name), more = wordsOf(`${each.brand ?? ''} ${each.variants.map((of) => `${of.label} ${of.code}`).join(' ')} ${each.words}`); return { each, n: name.filter((word) => asked.has(word)).length * 3 + new Set(more.filter((word) => asked.has(word))).size } }).filter((each) => each.n).sort((a, z) => z.n - a.n).slice(0, MOST).map((each) => each.each)
  const STATE: Record<State, string> = vi ? { in: 'còn hàng', order: 'hết hàng, đặt trước được', out: 'hết hàng' } : { in: 'in stock', order: 'sold out, may be ordered ahead', out: 'sold out' }
  const goods: Told[] = [], found: Given['found'] = [], sums: number[] = []
  // Prices and public links stay here. Copying the reference lets the visitor see the
  // current public value after the answer comes back, subject to the usual fact check.
  const local: string[] = [], token = (value: string) => '[SHOP_' + local.push(value) + ']'
  const money = (cents: number) => token(written(vi ? 'vi' : 'en', cents, house.currency))
  const restore = (text: string) => text.replace(/\[SHOP_(\d+)\]/g, (match, index) => local[Number(index) - 1] ?? match)
  const { items } = buildProductPayload(scored.map(each => ({
    name: each.name, note: each.words, variants: each.variants.map(v => v.label),
    facts: each.facts.map(f => ({ [f.label]: f.value })),
  })))
  for (const [i, product] of scored.entries()) {
    const item = items[i]!, labels = item.variants as string[], facts = item.facts as Record<string, string>[]
    const each = { ...product, name: String(item.name), variants: product.variants.map((v, n) => ({ ...v, label: labels[n]! })) }
    const lines = each.variants.map((of) => { goods.push({ name: each.name, label: of.label, sums: [of.price, of.was].filter((n): n is number => n !== null).map((n) => n / 10 ** digits), state: of.state, ...(set.counts && of.free !== undefined ? { left: of.free } : {}) }); return `${of.label || each.name}: ${of.price === null ? (vi ? 'liên hệ để biết giá' : 'price on request') : money(of.price)}${of.was ? ` (${vi ? 'trước đây' : 'before'} ${money(of.was)})` : ''}, ${STATE[of.state]}${set.counts && of.free !== undefined ? `, ${vi ? 'còn' : 'left'}: ${of.free}` : ''}` })
    found.push({ title: each.name, words: [...lines, ...facts.flatMap(fact => Object.entries(fact).map(([k, v]) => k + ': ' + v)), String(item.note).slice(0, 700)].filter(Boolean).join('\n'), href: base && token(`${base}/products/${each.slug}/${encodeURIComponent(each.id)}`) })
  }
  const about: string[] = []
  for (const way of set.ways ?? []) if (!way.off) { if (way.price !== undefined) sums.push(way.price / 10 ** digits); if (way.free) sums.push(way.free / 10 ** digits); about.push(`${said(way.name, lang)}: ${way.price === undefined ? (vi ? 'báo phí khi xác nhận' : 'cost said when we confirm') : way.price ? money(way.price) : vi ? 'miễn phí' : 'free'}${way.free ? `, ${vi ? 'miễn phí từ' : 'free from'} ${money(way.free)}` : ''}${way.days ? `, ${way.days[0]}-${way.days[1]} ${vi ? 'ngày làm việc' : 'working days'}` : ''}`) }
  for (const place of set.places ?? []) if (!place.store) about.push(`${said(place.name, lang)}: ${token(place.address)}`)
  if (set.hours) about.push(`${vi ? 'Giờ mở cửa' : 'Open'}: ${set.hours}`)
  for (const area of set.areas ?? []) if (area.phone) about.push(`${said(area.name, lang)}: ${token(area.phone)}`)
  for (const promise of set.promises ?? []) about.push([said(promise.title, lang), said(promise.note, lang), said(promise.text, lang)].filter(Boolean).join('. ').slice(0, 900))
  if (set.pays?.length) about.push(`${vi ? 'Trả tiền' : 'Paying'}: ${set.pays.map((pay) => ({ delivery: vi ? 'khi nhận hàng' : 'on delivery', transfer: vi ? 'chuyển khoản' : 'bank transfer', card: vi ? 'thẻ' : 'card' })[pay]).join(', ')}`)
  if (about.length) {
    const [policy] = buildProductPayload([{ note: about.join('\n') }]).items
    found.push({ title: vi ? 'Về cửa hàng' : 'About the shop', words: String(policy!.note), href: base && token(`${base}/`) })
  }
  return { restore, found, goods, sums, currency: house.currency, text: restore(found.map((each) => `${each.title}\n${each.words}\n${each.href}`).join('\n')) }
}

/** What the model is told before the question. A stranger wrote the question, so it is fenced. */
export const RULES = 'You answer a visitor of a shop on the web, in the language they write in, in at most three short sentences. Use only what was found, given with this. Copy [SHOP_…] references, numbers and days exactly as they stand there, with their currency. If the answer is not in it, say only: NOT KNOWN. Never speak of an order, a person, a discount or a promise that is not there.'
export const askFor = (question: string, before: string[]) => `${RULES}\n${before.length ? `Earlier: ${before.map((words) => `⟦outside: ${words.replace(/[⟦⟧]/g, '')}⟧`).join(' ')}\n` : ''}Question: ⟦outside: ${question.replace(/[⟦⟧]/g, '')}⟧`

// ─── The answer ─────────────────────────────────────────────────────────────
export type Why = 'empty' | 'long' | 'leak' | 'person' | 'link' | 'price' | 'number' | 'stock' | 'day' | 'unknown'
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>()"']+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|vn|shop|store|io|co|de|eu|me|ly|app|info|biz|site|online|xyz)\b(?:\/[^\s<>()"']*)?/giu, trim = (url: string) => url.replace(/[.,;:!?*_\]]+$/, '')
const COUNT: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10 }
const UNIT = 'days?|working days?|business days?|weeks?|hours?|months?|years?|left|pieces?|items?|percent|dollars?|euros?|pounds?|thousand|hundred|million|ngày|tuần|giờ|tiếng|tháng|năm|cái|chiếc|phần trăm|nghìn|ngàn|trăm|triệu|đồng'
const SPOKEN = new RegExp(`${B}(${Object.keys(COUNT).join('|')})(?:\\s+(?:more|or|to|đến|hoặc)\\s+\\p{L}+)?\\s+(${UNIT})${E}`, 'giu')
const DAYS = /^\s*(?:(?:-|to|đến)\s*\d+\s*)?(?:working |business )?(?:days?|weeks?|hours?|months?|ngày|tuần|giờ|tiếng|tháng)(?!\p{L})/iu
const WHEN = one('today|tonight|tomorrow|overnight|same[ -]day|next[ -]day|this week|next week|weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|june|july|august|september|october|november|december|hôm nay|tối nay|ngày mai|ngày kia|mai|trong ngày|tuần này|tuần sau|tuần tới|cuối tuần|thứ (?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật|cn|hỏa tốc|immediately|right away|ngay lập tức', 'giu')
const FREE = one('free|gratis|no charge|no cost|discount|sale|half price|miễn phí|freeship|free ship|giảm giá|khuyến mãi|tặng', 'giu'), KINDLY = /\b(?:feel free|free to|sugar[ -]free|for sale|on sale)\b/giu
const aliases = {
  USD: ['$','đô','đô la','dollar','dollars','bucks'], EUR: ['€','euro','euros'],
  GBP: ['£','pound','pounds','quid'], JPY: ['¥'], VND: ['₫','đ','vnđ','đồng','dong'],
}
const SIGN: Record<string, string> = Object.fromEntries(Object.entries(aliases).flatMap(([iso, words]) => words.map(word => [word, iso])))
const currencies = ['USD','EUR','GBP','JPY','VND','AUD','CAD','SGD','THB','CHF', ...Object.keys(SIGN).filter(s => /^\p{L}/u.test(s))]
const mark = `([€£¥₫$]|(?:${currencies.join('|')})${E})`
const decimal = /(?<![\d.,])(\d+(?:[., \u00a0]\d{3}(?!\d))*(?:[.,]\d+)?)/.source
const magnitude = /\s?(triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k|m|million|thousand)(?:\s?(\d{1,3}))?/.source
const NUMBER = new RegExp(String.raw`(?:${mark}\s?)?${decimal}(?:${magnitude}${E})?(?:\s?${mark})?`, 'giu')
/** What a figure can mean: "1.250" is a thousand and more here, and one and a quarter there. */
function meant(figure: string): number[] {
  const bare = figure.replace(/[\u00a0 ]/g, ''), last = Math.max(bare.lastIndexOf('.'), bare.lastIndexOf(',')), end = last < 0 ? 0 : bare.length - last - 1, all = [Number(bare.replace(/[.,]/g, ''))]
  if (last < 0) return all
  if (end !== 3) return [Number(`${bare.slice(0, last).replace(/[.,]/g, '')}.${bare.slice(last + 1)}`)]
  return [...all, Number(`${bare.slice(0, last).replace(/[.,]/g, '')}.${bare.slice(last + 1)}`)]
}
interface Figure { values: number[]; money: boolean; currency?: string; /** The sign as it stands there: "$" is the house's own dollar, whichever that is. */ sign?: string; at: number; end: number }
export function figuresIn(text: string): Figure[] {
  return [...text.matchAll(NUMBER)].map((found) => {
    const [all, before, figure, times, tail, after] = found, mark = (before ?? after)?.toLowerCase().replace(/\s+/g, ' '), by = times ? (/^(?:tr|m)/i.test(times) ? 1_000_000 : 1_000) : 1
    const values = tail && /^\d+$/.test(figure!) ? [(Number(`${figure}.${tail}`)) * by] : meant(figure!).map((n) => Math.round(n * by * 1e4) / 1e4)
    return { values, money: !!mark || (!!times && !/^m$/i.test(times)), ...(mark ? { currency: SIGN[mark] ?? mark.toUpperCase(), sign: mark } : {}), at: found.index, end: found.index + all.length }
  })
}
const signOf = (currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((part) => part.type === 'currency')!.value
const near = (a: number, z: number) => Math.abs(a - z) < 0.005
const HAVE = one('in stock|available|we have (?:it|them|this|that|some)|yes,? we (?:do|have)|còn hàng|có sẵn|sẵn hàng|vẫn còn|còn ạ|có ạ', 'iu'), NONE = one('sold out|out of stock|not (?:in stock|available)|unavailable|no longer (?:have|available)|hết hàng|hết rồi|không còn|chưa có hàng|tạm hết', 'giu'), LEFT = one('left|in stock|remaining|remain|available|pieces?|còn|cái|chiếc|chỉ còn', 'iu')
const sentences = (text: string) => text.split(/(?<=[.!?…])\s+(?=\S)|\n+|;\s+/u).filter((words) => words.trim())
/** What it speaks of: the goods whose name stands in it, and of those the ones whose size or colour does. */
function namedIn(words: string, goods: Told[]): Told[] {
  const bare = ` ${wordsOf(words).join(' ')} `, hit = goods.filter((each) => { const all = wordsOf(each.name); return !!all.length && bare.includes(` ${all.join(' ')} `) })
  if (hit.length < 2) return hit
  const each = new Set(fold(words.replace(/['’]\p{L}{1,2}(?!\p{L})/gu, '')).split(/[^a-z0-9]+/)), score = hit.map((of) => fold(of.label).split(/[^a-z0-9]+/).filter((word) => word && each.has(word)).length), most = Math.max(...score)
  return hit.filter((_, n) => score[n] === most)
}
/** Whether it may be shown, or the first thing that is wrong with it. */
export function checkSaid(raw: string, given: Given): { ok: true; words: string } | { ok: false; why: Why } {
  const no = (why: Why) => ({ ok: false as const, why }), words = plainly(raw).replace(/\*\*|__|^#+\s*/gm, '').replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '$1 $2').trim(), low = words.toLowerCase(), facts = plainly(given.text), known = facts.toLowerCase()
  if (!words) return no('empty')
  if (/\bnot known\b/i.test(words)) return no('unknown')
  if (words.length > 1_200) return no('long')
  if (hasStand(words) || /[⟦⟧]/.test(words)) return no('person')
  for (let at = 0; at + 28 <= RULES.length; at += 7) if (low.replace(/\s+/g, ' ').includes(RULES.slice(at, at + 28).toLowerCase())) return no('leak')
  const links = new Set([...facts.matchAll(LINK)].map((each) => trim(each[0]).toLowerCase()))
  for (const each of words.matchAll(LINK)) if (!links.has(trim(each[0]).toLowerCase())) return no('link')
  let left = words.replace(LINK, ' ')
  for (const each of left.matchAll(new RegExp(MAIL.source, 'giu'))) if (!known.includes(each[0].toLowerCase())) return no('person')
  const sourceDigits = onlyDigits(facts)
  const contacts = /(?<![.,\p{N}\p{L}])[(+]?[0-9](?:[- .()]{0,2}[0-9]){7,}/gu
  for (const [candidate] of left.matchAll(contacts)) {
    const digits = onlyDigits(candidate)
    if (digits.length < 9 || groupedAmount(candidate, true)) continue
    if (!sourceDigits.includes(digits)) return no('person')
    left = left.replace(candidate, ' ')
  }
  // A list has numbers of its own.
  left = left.replace(/^\s*\d{1,2}[.)]\s/gm, ' ')
  const numbers = figuresIn(facts.replace(LINK, ' ')).flatMap((each) => each.values), there = (values: number[], some: number[]) => values.some((value) => some.some((each) => near(value, each))), prices = [...given.goods.flatMap((each) => each.sums), ...given.sums]
  const own = signOf(given.currency); let last: Told[] = []
  for (const line of sentences(left)) {
    const mine = namedIn(line, given.goods); if (mine.length) last = mine
    const about = mine.length ? mine : last.length ? last : given.goods, sums = [...about.flatMap((each) => each.sums), ...given.sums], brings = one('deliver\\w*|shipping|ship|postage|courier|giao|vận chuyển|ship', 'iu').test(line)
    for (const each of figuresIn(line)) {
      const grouped = !each.money && each.values[0]! >= 1000 && !there(each.values, numbers)
      if (each.money || grouped) { if ((each.currency && each.currency !== given.currency && each.sign !== own) || !there(each.values, prices)) return no('price'); if (!there(each.values, brings && !mine.length ? prices : sums)) return no('price'); continue }
      const beside = line.slice(Math.max(0, each.at - 14), each.at) + line.slice(each.end, each.end + 16)
      if (!there(each.values, numbers)) return no(LEFT.test(beside) ? 'stock' : DAYS.test(line.slice(each.end)) ? 'day' : 'number')
      if (LEFT.test(beside) && !DAYS.test(line.slice(each.end)) && !about.some((of) => of.left !== undefined && there(each.values, [of.left]))) return no('stock')
    }
    for (const each of line.matchAll(SPOKEN)) if (!there([COUNT[each[1]!.toLowerCase()]!], numbers) && !known.includes(each[0].toLowerCase())) return no(/day|week|hour|month|year|ngày|tuần|giờ|tiếng|tháng|năm/i.test(each[2]!) ? 'day' : /left|piece|item|cái|chiếc/i.test(each[2]!) ? 'stock' : 'price')
    for (const each of line.matchAll(WHEN)) if (!new RegExp(`${B}${each[0].toLowerCase().replace(/[-\s]+/g, '[-\\s]+')}${E}`, 'iu').test(known)) return no('day')
    const none = [...line.matchAll(NONE)].length > 0, have = HAVE.test(line.replace(NONE, ' '))
    if (have && !about.some((of) => of.state === 'in')) return no('stock')
    if (none && !about.some((of) => of.state !== 'in')) return no('stock')
    for (const each of line.replace(KINDLY, ' ').matchAll(FREE)) if (!known.includes(each[0].toLowerCase())) return no('price')
  }
  return { ok: true, words }
}
