// origin: siso build. What the team of the made-up shop does together: the ways work goes there and the cases on them, each told as what happened to it,
// so that where it stands follows from that as it does in a real one.
import type { Case, CaseDeed, Checklist, Flow, Held, Lang, Round } from '../../base/model.ts'
import { READY, readyFlow } from '../../flow/ready.ts'
import { READY as LISTS, fromReady, stepsOf } from '../../checks/ready.ts'
import { roundId } from '../../checks/rounds.ts'
import { say } from './words.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000
type Did = [who: string, hoursAgo: number, did: CaseDeed['did'], step: number, given?: unknown[] | string, to?: string]
export function crewOf({ now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'flow' | 'case' | 'list' | 'round'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), ago = (hours: number) => now - hours * HOUR, dong = currency === 'VND'
  const flow: Flow[] = READY.map((one, n) => ({ ...readyFlow(one, lang), id: `w-${one.id}`, order: n + 1, opens: [], by: 'nora', at: ago(2160) })), named = (id: string, step: number, who: string[]) => { const steps = flow.find((one) => one.id === `w-${id}`)!.steps; steps[step] = { ...steps[step]!, who } }
  named('back', 1, ['mai', 'finn']); named('complaint', 1, ['idris']); named('complaint', 2, ['idris']); named('good', 1, ['petra']); named('good', 2, ['suki']); named('good', 4, ['suki']); named('broken', 1, ['petra']); named('broken', 2, ['petra']); named('starter', 1, ['idris']); named('starter', 2, ['owen'])
  const kinds = Object.fromEntries(READY.map((one) => [one.id, one])), made: Case[] = []
  const add = (kind: string, name: string, by: string, begun: number, happened: Did[]) => {
    const of = flow.find((one) => one.id === `w-${kinds[kind]!.id}`)!, trail = happened.map(([who, hours, did, n, given, to], i): CaseDeed => { const step = of.steps[n]!, at = ago(hours); return { id: `d${i + 1}`, did, ...(did === 'stop' ? {} : { step: step.id }), by: who, at, ...(to ? { to } : {}), ...(typeof given === 'string' ? { why: given } : given ? { answers: Object.fromEntries(given.flatMap((value, k) => (value === undefined ? [] : [[step.fill[k]!.id, { value, by: who, at }]]))) } : {}) } })
    made.push({ id: `c-${made.length + 1}`, flow: of.id, name, steps: of.steps, trail, by, made: ago(begun), at: trail.at(-1)?.at ?? ago(begun) })
  }
  const broken = kinds.back![lang][2].match(/\[(.+?) \/ (.+?) \/ (.+?)\]/)!, state = kinds.back![lang][2].split('\n').find((line) => line.includes(t('As new', 'Như mới')))!.match(/\[(.+?) \/ (.+?) \/ (.+?)\]/)!
  add('back', t('Oak side table, one leg loose', 'Bàn phụ gỗ sồi, lỏng một chân'), 'idris', 27, [['idris', 26, 'done', 0, [t('Oak side table, bought at the counter last week', 'Bàn phụ gỗ sồi, mua tại quầy tuần trước'), broken[1]]], ['finn', 9, 'take', 1], ['finn', 5, 'done', 1, [state[2], t('A new screw and some glue, an hour of work.', 'Thay vít và dán lại, mất một tiếng.')]]])
  add('back', t('Two linen cushions, wrong colour', 'Hai gối vải lanh, sai màu'), 'lena', 31, [['lena', 30, 'done', 0, [t('Two linen cushions, ordered online', 'Hai gối vải lanh, đặt trên web'), broken[2]]]])
  add('complaint', t('The hotel waited nine days for its lamps', 'Khách sạn chờ đèn chín ngày'), 'bram', 40, [['bram', 39, 'done', 0, [t('The buyer of the hotel, by phone', 'Người mua hàng của khách sạn, gọi điện'), t('Forty lamps were promised for Monday and came the week after.', 'Hẹn giao bốn mươi đèn vào thứ hai, tuần sau mới tới.')]], ['idris', 30, 'done', 1, [t('The driver had the old address.', 'Tài xế giữ địa chỉ cũ.')]], ['idris', 28, 'take', 2]])
  add('good', t('Stoneware jug, three sizes', 'Bình gốm, ba cỡ'), 'petra', 70, [['petra', 70, 'done', 0, [t('Stoneware jug, from Longtable', 'Bình gốm, của Longtable'), dong ? 180000 : 14]], ['petra', 46, 'done', 1, [dong ? 420000 : 38]], ['suki', 20, 'take', 2]])
  add('broken', t('Six vases from the last delivery', 'Sáu bình hoa của chuyến vừa rồi'), 'mai', 98, [['mai', 97, 'done', 0, [t('Harbour Ceramics, last Friday', 'Harbour Ceramics, thứ sáu tuần trước'), 6, undefined]], ['petra', 80, 'done', 1, [t('A new one', 'Đổi cái mới')]], ['petra', 78, 'take', 2], ['petra', 5, 'hand', 2, t('They call back on my day off.', 'Họ gọi lại vào ngày tôi nghỉ.'), 'mai']])
  add('spend', t('A second label printer for the back store', 'Thêm một máy in nhãn cho kho'), 'mai', 22, [['mai', 21, 'done', 0, [t('Labels for both benches, so nobody waits', 'In nhãn cho cả hai bàn, không ai phải chờ'), dong ? 6900000 : 289, t('Two cheaper ones, they jam', 'Hai máy rẻ hơn, hay kẹt giấy')]]])
  add('starter', t('Weekend help at the Harbour shop', 'Người phụ cuối tuần ở cửa hàng Harbour'), 'nora', 120, [['nora', 119, 'done', 0, [t('First Saturday of next month', 'Thứ bảy đầu tháng sau'), t('Till and gift wrapping', 'Thu ngân và gói quà')]], ['owen', 60, 'done', 2, [true, true]]])
  add('back', t('Wool rug, changed their mind', 'Thảm len, khách đổi ý'), 'tomas', 200, [['tomas', 199, 'done', 0, [t('Wool rug, small', 'Thảm len, cỡ nhỏ'), broken[3]]], ['mai', 180, 'done', 1, [state[1]]], ['idris', 172, 'yes', 2], ['tomas', 170, 'done', 3, [dong ? 1900000 : 160, true]]])
  add('spend', t('A coffee machine for the counter', 'Máy pha cà phê cho quầy'), 'ayla', 300, [['ayla', 299, 'done', 0, [t('For customers who wait', 'Cho khách ngồi chờ'), dong ? 21000000 : 1150]], ['idris', 280, 'no', 1, t('Too much for one counter. Ask again in spring.', 'Quá nhiều cho một quầy. Mùa xuân đề nghị lại.')], ['ayla', 270, 'stop', 1, t('We wait until spring.', 'Để đến mùa xuân.')]])
  return { flow, case: made, ...listsOf(now, lang, dong, t) }
}
/** What comes back every day: one list for whoever opens, and one that everybody at the counter does for themselves. */
function listsOf(now: number, lang: Lang, dong: boolean, t: (en: string, vi: string) => string): Pick<Held, 'list' | 'round'> {
  const start = dayOf(midnight(now, -29)), base = { by: 'idris', at: midnight(now, -29), start, order: 1 }, counter = ['lena', 'tomas', 'ayla', 'duc']
  const list: Checklist[] = [
    { ...base, id: 'l-open', name: '', icon: '', steps: [], repeat: { every: 'day' }, ...fromReady(LISTS.find((one) => one.id === 'opening')!, lang), who: ['lena', 'tomas'] },
    { ...base, id: 'l-own', order: 2, name: t('Before your first customer', 'Trước vị khách đầu tiên'), icon: 'BadgeCheck:ok', repeat: { every: 'day' }, time: '10:00', each: true, who: counter, steps: stepsOf(t('Till opened under your own name\nRead what changed since yesterday\nPhone away, name tag on', 'Mở ca thu ngân bằng tên mình\nĐọc những gì thay đổi từ hôm qua\nCất điện thoại, đeo bảng tên')) },
  ]
  const round = list.flatMap((one) => Array.from({ length: 30 }, (_, n) => n).flatMap((back) => (one.each ? counter : [undefined]).flatMap((own, k): Round[] => {
    const at = midnight(now, -back) + 8.6 * HOUR + k * 7 * 60_000, by = own ?? one.who[back % 2]!, whole = back ? (back * 7 + k * 5) % 23 !== 3 : k < 2 && !!own
    if (at > now || (!whole && back % 2)) return []
    const steps = whole ? one.steps : one.steps.slice(0, 2), answers = Object.fromEntries(steps.map((step, i) => [step.id, { value: step.ask === 'number' ? (step.unit ? 3 + ((back + i) % 3) * .5 : dong ? 2_000_000 : 200) : step.ask === 'choice' ? step.choices![0] : true, by, at: at + i * 60_000 }]))
    return [{ id: roundId(one.id, dayOf(midnight(now, -back)), own), list: one.id, day: dayOf(midnight(now, -back)), ...(own ? { who: own } : {}), steps: one.steps, answers, at, ...(whole ? { done: at + 9 * 60_000, by } : {}) }]
  })))
  return { list, round }
}
