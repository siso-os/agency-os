// origin: siso build. What a line is taken for and why, in words. No page is needed for them: an agent and the book of every yes read the same.
import type { Bill, Booked, BookedAs, Change, Entry, Kinds, Lang, Order, Payment } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { toBank } from '../till/drawer.ts'
import { minor } from '../money/sums.ts'
import { stopSays } from '../order-rules/say.ts'
import type { Cannot } from './books.ts'
import type { Act, Why } from './match.ts'

type Reads = Pick<Box, 'all' | 'one'>
const EN = {
  amount: 'the same amount as {about}', amountOnly: 'the amount is the same', number: '{about} is written in it', digits: 'the figures of {about} are in it', name: 'the name {about} is in it', like: 'it looks like {about}', payer: 'they paid for {about} before', order: 'it is for the order {about}',
  noted: 'you wrote it down already', back: 'it is money back for {about}', twice: '{about} is paid already, so this may be a second time', oldest: 'the oldest one is paid first', more: 'it is more than {about} asks for', habit: 'you said always, when it says {about}', before: 'you said {about} the last time',
  cards: 'these {many} payments come to it together', sum: '{many} of them come to exactly this', part: '{cents} of {about} would still be missing', fee: 'a fee of {cents} was taken off', move: 'the same amount stands in {about}', and: ', and ',
}
const VI: typeof EN = {
  amount: 'cùng số tiền với {about}', amountOnly: 'số tiền giống nhau', number: 'nội dung có ghi {about}', digits: 'nội dung có số của {about}', name: 'nội dung có tên {about}', like: 'có vẻ là {about}', payer: 'người này từng trả cho {about}', order: 'cho đơn {about}',
  noted: 'bạn đã ghi khoản này rồi', back: 'là tiền trả lại của {about}', twice: '{about} đã trả rồi, có thể là trả lần hai', oldest: 'khoản cũ nhất được trả trước', more: 'nhiều hơn số tiền của {about}', habit: 'bạn đã dặn: luôn như vậy khi có chữ {about}', before: 'lần trước bạn chọn {about}',
  cards: '{many} khoản này cộng lại đúng số đó', sum: '{many} khoản cộng lại đúng số này', part: '{about} còn thiếu {cents}', fee: 'đã bị trừ phí {cents}', move: 'cùng số tiền ở {about}', and: ', và ',
}
const fill = (words: string, given: Record<string, string>) => words.replace(/\{(\w+)\}/g, (_, key: string) => given[key] ?? '')
const upper = (words: string) => (words ? words[0]!.toLocaleUpperCase() + words.slice(1) : '')
/** "The same amount as INV-1042, and the name Linh is in it." */
export function whyWords(why: Why[], lang: Lang, currency: string, /** It is the money of the house, and needs no country before it. */ ours?: boolean): string {
  const say = lang === 'vi' ? VI : EN, some = why.map((one) => fill(one.say === 'amount' && !one.about ? say.amountOnly : say[one.say], { about: 'about' in one ? one.about : '', many: 'many' in one ? String(one.many) : '', cents: 'cents' in one ? minor(one.cents, currency, ours) : '' }))
  const said = some.length > 1 ? `${some.slice(0, -1).join(', ')}${say.and}${some.at(-1)!}` : (some[0] ?? '')
  return said && `${upper(said)}.`
}

const HOW = {
  en: { pay: '{who} pays {no}', back: 'Money back to {who} for {no}', settle: 'You pay {who} {no}', tie: 'What you wrote down for {who} {no}', heap: '{heap}', fee: 'Bank fees', to: 'Moved to {account}', from: 'Moved from {account}', invoice: 'invoice {no}', order: 'order {no}', gone: 'Something that is not here', till: 'Cash from {who}' },
  vi: { pay: '{who} trả {no}', back: 'Trả lại tiền cho {who}, {no}', settle: 'Bạn trả {who} {no}', tie: 'Khoản đã ghi của {who} {no}', heap: '{heap}', fee: 'Phí ngân hàng', to: 'Chuyển sang {account}', from: 'Chuyển từ {account}', invoice: 'hoá đơn {no}', order: 'đơn {no}', gone: 'Khoản không hiển thị ở đây', till: 'Tiền mặt từ {who}' },
}
const tidy = (words: string) => words.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim()
export type Look = <K extends 'bill' | 'order' | 'payment' | 'entry'>(of: K, id: string | undefined) => Kinds[K] | undefined
const paper = (say: (typeof HOW)['en'], one: Bill | Order | undefined) => (!one ? '' : 'way' in one ? (one.way === 'in' ? fill(say.invoice, { no: one.number }) : one.number) : fill(say.order, { no: one.number }))
/** One piece of a guess: "Linh pays invoice 1042". */
export function actWords(box: Reads, act: Act, lang: Lang): string {
  const say = HOW[lang === 'vi' ? 'vi' : 'en']
  if (act.do === 'heap') return act.heap
  if (act.do === 'fee') return say.fee
  if (act.do === 'move') return fill(act.cents < 0 ? say.to : say.from, { account: box.one('account', act.account)?.name ?? '…' })
  if (act.do === 'tie' && act.of === 'drawer') return fill(say.till, { who: toBank(box).find((one) => one.move.id === act.id)?.drawer.till ?? '…' })
  const paid = act.do === 'tie' && act.of === 'payment' ? box.one('payment', act.id) : undefined, one = act.do === 'settle' ? box.one('bill', act.id) : paid ? (box.one('bill', paid.bill) ?? box.one('order', paid.order)) : box.one(act.of as 'bill' | 'order', act.id)
  // A sale at the counter has no name to it: its number says enough.
  if (one && act.do === 'tie' && !one.who) { const no = paper(say, one); return no.charAt(0).toUpperCase() + no.slice(1) }
  return one ? tidy(fill(say[act.do], { who: one.who || '…', no: paper(say, one) })) : say.gone
}
export const actsWords = (box: Reads, acts: Act[], lang: Lang) => acts.map((one) => actWords(box, one, lang)).join(' + ')
/** What a line was booked as: the same words, from what stands in the books. */
export function bookedAs(box: Reads, act: BookedAs, lang: Lang, look: Look = (of, id) => box.one(of, id)): { words: string; to?: string[] } {
  const say = HOW[lang === 'vi' ? 'vi' : 'en']
  if (act.do === 'move') { const other = look('entry', act.id); return { words: fill((other?.cents ?? 0) > 0 ? say.to : say.from, { account: box.one('account', other?.account)?.name ?? '…' }), ...(other ? { to: ['money', 'bank', 'line', other.id] } : {}) } }
  if (act.do === 'drawer') { const one = toBank(box).find((each) => each.move.id === act.id)?.drawer; return one ? { words: fill(say.till, { who: one.till }), to: ['till', 'drawer', one.id] } : { words: say.gone } }
  if (act.do === 'bill') { const one = look('bill', act.id); return one ? { words: act.how === 'made' && one.heap ? one.heap : tidy(fill(one.way === 'in' ? say.pay : say.settle, { who: one.who || '…', no: paper(say, one) })), to: ['money', one.id] } : { words: say.gone } }
  const paid: Payment | undefined = look('payment', act.id), bill = look('bill', paid?.bill), order = look('order', paid?.order), one = bill ?? order
  return one ? { words: tidy(fill(paid!.dir === 'in' ? say.pay : say.back, { who: one.who || '…', no: paper(say, one) })), to: order ? ['orders', order.id] : ['money', one.id] } : { words: say.gone }
}
export const bookedWords = (box: Reads, said: Booked | undefined, lang: Lang, look?: Look) => (said?.acts ?? []).map((one) => bookedAs(box, one, lang, look).words).join(' + ')
/** The same while it is only proposed: what it would write is still in the step. */
export const proposed = (box: Reads, entry: Entry, changes: Change[], lang: Lang) => bookedWords(box, entry.did, lang, (of, id) => (changes.find((one) => one.of === of && one.item === id && !!one.now)?.now as never) ?? box.one(of, id))
/** What goes with a line that is booked, and is not told by itself. */
export function goesWith(changes: Change[]): Set<string> {
  const out = new Set(changes.flatMap((one) => (one.of === 'entry' ? [(one.now as Entry | null)?.did, ...((one.now as Entry | null)?.was ?? [])].flatMap((said) => said?.acts.map((act) => `${act.do === 'move' ? 'entry' : act.do}/${act.id}`) ?? []) : [])))
  // What a payment does to its invoice is not a piece of news of its own.
  for (const { of, now } of changes) if (of === 'payment' && now) { const paid = now as Payment; if (!out.has(`payment/${paid.id}`) && !(paid.turns && out.has(`payment/${paid.turns}`))) continue; out.add(`payment/${paid.id}`); for (const each of changes) if (each.of === 'bill' && (each.item === paid.bill || (!!paid.order && (each.now as Bill | null)?.order === paid.order))) out.add(`bill/${each.item}`) }
  return out
}

const NO: Record<'done' | 'sum' | 'taken' | 'kept', [en: string, vi: string]> = {
  done: ['Somebody booked this line already.', 'Dòng này đã có người ghi rồi.'], sum: ['That does not come to what the bank says.', 'Số này không khớp với số của ngân hàng.'], taken: ['That stands beside another line of the bank already.', 'Khoản này đã gắn với một dòng khác của ngân hàng.'],
  kept: ['You are not given everything this line was matched with. Whoever sees every order can take it back.', 'Bạn không được xem hết các khoản gắn với dòng này. Người xem được mọi đơn hàng có thể hoàn tác.'],
}
export const cannotSays = (why: Cannot, lang: Lang) => (why === 'done' || why === 'sum' || why === 'taken' || why === 'kept' ? NO[why][lang === 'vi' ? 1 : 0] : stopSays(why, lang))
/** "Always book SPOTIFY to Software." */
export const habitSays = (one: { words: string; heap: string }, lang: Lang) => (lang === 'vi' ? `Luôn ghi ${one.words} vào ${one.heap}` : `Always book ${one.words} to ${one.heap}`)
