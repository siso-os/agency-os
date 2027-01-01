// origin: the ask box of a shop we built, taken over with every word of its trade left out. What a question asks for and which thing it means, read by rules: no model, no
// network. A thing is known by its name, its code, or the most words of its name; what is asked, by cues, the longest first. Pure.
import { fold } from '../../base/fold.ts'
import type { Lang } from '../../base/model.ts'

export type Topic = 'bring' | 'back' | 'open' | 'where' | 'pay' | 'stock' | 'price' | 'goes' | 'promise' | 'size' | 'made' | 'care' | 'weight' | 'person'
const CUES: Record<Topic, Record<Lang, string>> = {
  bring: { en: 'delivery, deliver, delivered, shipping, ship, shipped, post, postage, courier, arrive, get here, how long does it take, bring it', vi: 'phí giao hàng, giao hàng, giao, phí ship, ship, vận chuyển, bao lâu, khi nào nhận, nhận hàng' },
  back: { en: 'return, returns, refund, money back, exchange, swap, send back, send it back, bring it back, bring back, take it back, changed my mind, change my mind', vi: 'đổi trả, trả hàng, trả lại, đổi hàng, đổi size, đổi lại, hoàn tiền' },
  open: { en: 'open, opening, opening hours, hours, close, closes, closing, closed, shut, what time', vi: 'mở cửa, đóng cửa, giờ mở, mấy giờ, giờ làm' },
  where: { en: 'where are you, address, your shop, your store, showroom, visit, parking, park, pick up, pick it up, collect, collection, come by', vi: 'địa chỉ, ở đâu, đến lấy, tự lấy, tới lấy, ghé, xem trực tiếp, chỗ đậu xe, gửi xe' },
  pay: { en: 'pay, payment, paying, credit card, by card, cash, bank transfer, invoice', vi: 'thanh toán, trả tiền, chuyển khoản, tiền mặt, quẹt thẻ, thẻ, hoá đơn' },
  stock: { en: 'in stock, stock, available, left, sold out, do you have, have you got, back in', vi: 'còn hàng, hết hàng, còn không, còn, có sẵn, có hàng, hàng về' },
  price: { en: 'price, cost, costs, how much, discount, on offer, cheaper', vi: 'giá, bao nhiêu tiền, bao nhiêu, giảm giá, khuyến mãi' },
  goes: { en: 'go with, goes with, goes well, match, matches, together, pair, pairs, fits with, what else', vi: 'đi cùng, hợp với, phối, kết hợp, đi kèm, mua kèm' },
  promise: { en: 'warranty, guarantee, guaranteed, broken, breaks, repair, faulty', vi: 'bảo hành, bị hỏng, hỏng, sửa' },
  size: { en: 'how long is, how long are, size, sizes, how big, how large, how tall, how wide, dimensions, measure, measurements', vi: 'kích thước, kích cỡ, cỡ, to không, rộng, cao bao nhiêu' },
  made: { en: 'made of, made from, material, materials, what is in it, ingredients', vi: 'chất liệu, làm bằng, làm từ, thành phần' },
  care: { en: 'wash, washed, clean, cleaned, care, look after', vi: 'giặt, rửa, vệ sinh, bảo quản, chăm sóc' },
  weight: { en: 'weigh, weighs, weight, heavy, how light', vi: 'nặng, cân nặng, trọng lượng' },
  person: { en: 'speak to, talk to, a person, somebody, human, call you, phone, ring, contact, help me', vi: 'gặp người, nhân viên, gọi điện, số điện thoại, liên hệ, tư vấn' },
}
/** Words of a question that name nothing. */
const STOP: Record<Lang, string> = {
  en: 'a an the and or for with without of to in on at by from is are am was be been it its this that these those they them i me my you your we our us he she who what which when where why how can could do does did will would should may might have has had get got if so not no any some all one ones there here please thanks thank hello hi hey about more most much many very just also like want need looking look find know tell long come comes',
  vi: 'cho của không bao lâu nhiêu thế nào được một này kia đó tôi mình bạn em anh chị shop làm sao hay với như cần muốn hỏi mua đặt sản phẩm trong nhé vậy ạ à ơi là có và hoặc thì mà cái chiếc bộ loại những các khi nào đi ra vào xin chào cảm ơn gì ai nếu thêm nữa rất',
}
/** Words of a greeting, and words for something to give: they say nothing of what it should be. */
const GREETS = new Set('good morning afternoon evening day alo greetings help'.split(' ')), GIFTS = new Set('present presents gift gifts something anything idea ideas show sell sells qua tang mon'.split(' '))
/** One line of plain words with a space at each end, so a cue is found only as whole words. */
export const plain = (text: string) => ` ${fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
const wordsOf = (text: string) => plain(text).split(' ').filter(Boolean)
/** "mugs" and "mug" are one word. */
export const stem = (word: string) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word)
/** As `plain`, with its accents: "thẻ" (a card) and "thế" (so) are two words to whoever writes them. */
const spoken = (text: string) => ` ${text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim()} `
/** One short word that is another word without its accents: it counts as it is written, where the question has accents. */
const SHORT = 4
const list = (text: string) => text.split(',').map((one) => ({ cue: plain(one), ...(plain(one) !== spoken(one) && plain(one).trim().length <= SHORT ? { told: spoken(one) } : {}) }))
const LISTS = Object.fromEntries((['en', 'vi'] as const).map((lang) => [lang, Object.entries(CUES).flatMap(([topic, cues]) => list(cues[lang]).map((one) => ({ topic: topic as Topic, ...one }))).sort((a, z) => z.cue.length - a.cue.length)])) as Record<Lang, { topic: Topic; cue: string; told?: string }[]>
const STOPS = Object.fromEntries((['en', 'vi'] as const).map((lang) => [lang, new Set(wordsOf(STOP[lang]).map(stem))])) as Record<Lang, Set<string>>
/** "Are you open?" asks for the hours, and not for the open shelf: a word that asks for something names nothing when it is the only one. */
const ALONE = Object.fromEntries((['en', 'vi'] as const).map((lang) => [lang, new Set(LISTS[lang].filter((one) => !one.told && !one.cue.trim().includes(' ')).map((one) => stem(one.cue.trim())))])) as Record<Lang, Set<string>>
export const cuesOf = (topic: Topic, lang: Lang): string[] => LISTS[lang].filter((one) => one.topic === topic).map((one) => one.cue)

export interface Named { id: string; name: string; codes: string[] }
export interface Read { topics: Topic[]; /** They only said hello, or nothing that names anything. */ hello: boolean; /** What it may mean, the best first; one: that one. */ things: string[]; /** Its other words, for a look into what is written. */ rest: string[] }
/** The part of the name that tells it from the others. */
const nameOf = (name: string, lang: Lang) => [...new Set(wordsOf(name).map(stem).filter((one) => !STOPS[lang].has(one)))]
function thingsIn(text: string, all: readonly Named[], lang: Lang): Named[] {
  const whole = all.filter((one) => text.includes(plain(one.name))).sort((a, z) => z.name.length - a.name.length); if (whole.length) return whole.filter((one) => plain(one.name) === plain(whole[0]!.name) || !plain(whole[0]!.name).includes(plain(one.name)))
  const coded = all.filter((one) => one.codes.some((code) => plain(code).trim().length > 2 && text.includes(plain(code)))); if (coded.length) return coded
  const asked = new Set(wordsOf(text).map(stem).filter((one) => !STOPS[lang].has(one))), hits = all.map((one) => ({ one, n: nameOf(one.name, lang).filter((word) => asked.has(word)) })), best = Math.max(0, ...hits.map((one) => one.n.length)), top = hits.filter((one) => one.n.length === best)
  // One short word is too little to know a thing by, and one that many share names none of them for sure.
  return (best > 1 ? top : best === 1 ? top.filter((one) => one.n[0]!.length > 2 && !ALONE[lang].has(one.n[0]!)) : []).map((one) => one.one)
}
/** `open`: the thing whose page they come from. It is meant unless another is named. */
export function read(question: string, all: readonly Named[], lang: Lang): Read {
  let text = plain(question.slice(0, 400)); const said = spoken(question.slice(0, 400)), accents = said !== text, things = thingsIn(text, all, lang), topics = new Set<Topic>()
  // What a thing is called asks for nothing: the "travel post bag" is not about the post.
  if (things.length) { const own = new Set(things.flatMap((one) => [...nameOf(one.name, lang), ...one.codes.flatMap((code) => wordsOf(code))])); text = ` ${wordsOf(text).filter((one) => !own.has(stem(one))).join(' ')} ` }
  for (const { topic, cue, told } of LISTS[lang]) if (text.includes(cue) && (!told || !accents || said.includes(told))) { topics.add(topic); text = text.replaceAll(cue, '  ').replace(/ {3,}/g, '  ') }
  // "How much is delivery?" asks for one sum, and "how long is the delivery" for no length.
  if (topics.has('bring') || topics.has('back')) for (const one of ['price', 'open', 'size'] as const) topics.delete(one)
  // "Bảo hành bao lâu?" asks how long the guarantee is, and not how long the delivery takes.
  if (lang === 'vi' && topics.has('promise') && !CUES.bring.vi.split(',').some((one) => plain(one) !== plain('bao lâu') && plain(question).includes(plain(one)))) topics.delete('bring')
  const rest = [...new Set(wordsOf(text).map(stem).filter((one) => one.length > 2 && !STOPS[lang].has(one)))]
  return { topics: (Object.keys(CUES) as Topic[]).filter((one) => topics.has(one)), things: things.map((one) => one.id), rest, hello: !topics.size && !things.length && rest.every((one) => GREETS.has(one)) }
}
/** What they look for, as they wrote it: without what they ask about it, and without the words that name nothing. */
export function wanted(question: string, lang: Lang): string {
  const all = spoken(question.slice(0, 400)).trim().split(' ').filter(Boolean), bent = all.map((one) => plain(one).trim()), accents = all.join(' ') !== bent.join(' '), out = new Set<number>()
  for (const { cue, told } of LISTS[lang]) {
    const words = cue.trim().split(' '), exact = accents ? told?.trim().split(' ') : undefined
    for (let i = 0; i + words.length <= all.length; i++) if (words.every((one, k) => bent[i + k] === one && !out.has(i + k) && (!exact || exact[k] === all[i + k]))) words.forEach((_, k) => out.add(i + k))
  }
  return all.filter((_, i) => !out.has(i) && !STOPS[lang].has(stem(bent[i]!)) && !GIFTS.has(bent[i]!)).join(' ')
}
/** The days a question names, 0 is Sunday; `today` and `tomorrow` are for whoever knows what day it is. */
export function daysIn(question: string): (number | 'today' | 'tomorrow')[] {
  const text = plain(question); return DAYS.flatMap(({ is, names }) => (names.some((one) => text.includes(one)) ? is : []))
}
const DAYS: { is: (number | 'today' | 'tomorrow')[]; names: string[] }[] = [
  ['today, tonight, hôm nay, tối nay', 'today'], ['tomorrow, ngày mai', 'tomorrow'], ['weekend, weekends, cuối tuần', 6, 0],
  ['sunday, sundays, chủ nhật, chúa nhật', 0], ['monday, mondays, thứ hai, thứ 2', 1], ['tuesday, tuesdays, thứ ba, thứ 3', 2], ['wednesday, wednesdays, thứ tư, thứ 4', 3], ['thursday, thursdays, thứ năm, thứ 5', 4], ['friday, fridays, thứ sáu, thứ 6', 5], ['saturday, saturdays, thứ bảy, thứ 7', 6],
].map(([names, ...is]) => ({ is: is as (number | 'today' | 'tomorrow')[], names: String(names).split(',').map(plain) }))
