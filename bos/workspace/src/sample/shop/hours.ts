// origin: siso build. Who works when in the made-up home shop: what each counter, the back store and the van need, the weeks as they were told, and
// the hours that were worked. Whoever stands on a receipt or on a parcel was in that day.
import type { Duty, Held, Lang, Leave, Need, Notice, Post, Shift } from '../../base/model.ts'
import { TILLS } from './people.ts'
import { STORES, say } from './words.ts'
import { dayOf, dice, midnight, type Year } from './year.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, QUARTER = 15 * MINUTE
/** Weeks behind this one that are kept. */
const BACK = 3
/** Who stands at the first till of a shop that day: the same turn the receipts were written in. */
const seller = (shop: number, day: number, on = 0) => TILLS[(shop * 2 + on + Math.floor((day + 12 * HOUR) / 86_400_000)) % 4]!
/** In the office: from, until, and on which weekdays (0 is Monday). */
const OFFICE: Record<string, [from: number, until: number, days: number[]]> = { nora: [8.5, 17.5, [0, 1, 2, 3, 4]], owen: [9, 17, [0, 1, 2, 3, 4]], petra: [8.5, 17, [0, 1, 2, 3, 4]], suki: [9.5, 18, [0, 1, 2, 3, 4]], bram: [9, 17.5, [0, 1, 2, 3, 4]], idris: [9.5, 18, [1, 2, 3, 4, 5]] }

export function hoursOf(year: Year, { lang, tasks }: { lang: Lang; /** What somebody works on, by their id: a customer, a supplier, a task. */ tasks: Map<string, string[]> }): Required<Pick<Held, 'post' | 'duty' | 'shift' | 'leave' | 'notice'>> {
  const { now, held } = year, t = (en: string, vi: string) => say(lang, [en, vi]), monday = midnight(now, -((new Date(now).getDay() + 6) % 7)), on = (week: number, day: number) => midnight(monday, week * 7 + day), today = midnight(now), was = (days: number, hour: number) => Math.min(now - HOUR, midnight(now, days) + hour * HOUR)
  const need = (id: string, days: number[], from: string, until: string, many: number): Need => ({ id, days, from, until, many }), post = (id: string, name: string, tone: Post['tone'], order: number, who: string[], needs: Need[]): Post => ({ id, name, tone, order, who, needs, by: 'idris', at: midnight(now, -90) })
  const posts = [
    post('p-mill', t('Till, Mill Lane', 'Quầy Mill Lane'), 'action', 1, [...TILLS, 'idris', 'nora'], [need('n1', [1, 2, 3, 4, 5, 6], '09:00', '18:15', 1), need('n2', [2, 4, 5, 6], '11:30', '17:30', 1)]),
    post('p-quay', t('Till, Quayside', 'Quầy Quayside'), 'info', 2, [...TILLS, 'idris'], [need('n3', [2, 3, 4, 5, 6], '09:00', '18:15', 1), need('n4', [5, 6], '11:30', '17:30', 1)]),
    post('p-back', say(lang, STORES.back), 'ok', 3, ['mai', 'finn', 'rosa'], [need('n5', [1, 2, 3, 4, 5], '08:00', '16:00', 3)]),
    post('p-van', t('Van', 'Xe giao hàng'), 'warn', 4, ['kofi', 'finn'], [need('n6', [1, 4], '07:45', '18:15', 1), need('n7', [2, 3, 5], '12:00', '18:15', 1)]),
  ]

  // What was packed and handed over on a Saturday or Sunday: somebody came in for it.
  const busy = new Map<string, { from: number; until: number }>()
  for (const { steps } of held.order) for (const { by, at, to } of steps) if ((to === 'ready' || to === 'over') && at >= on(-BACK, 0) && ['mai', 'finn', 'rosa', 'kofi'].includes(by) && !(new Date(at).getDay() % 6)) { const key = `${by} ${midnight(at)}`, had = busy.get(key); busy.set(key, { from: Math.min(had?.from ?? at, at), until: Math.max(had?.until ?? at, at) }) }

  const duty: Duty[] = [], put = (who: string, day: number, start: number, end: number, of: string) => { const one = { who, start, end, post: of }, told = Math.min(now - 2 * HOUR, midnight(day, -((new Date(day).getDay() + 6) % 7) - 4) + 16 * HOUR); duty.push({ id: `du-${of}-${who}-${dayOf(day)}`, ...one, by: 'idris', at: told - HOUR, told: { ...one, at: told } }) }
  for (let week = -BACK; week <= 1; week++) for (let n = 0; n < 7; n++) {
    const day = on(week, n), at = (hour: number) => day + hour * HOUR
    if (n < 6) put(seller(0, day), day, at(9), at(18.25), 'p-mill')
    if ([1, 3, 4, 5].includes(n)) put(seller(0, day, 1), day, at(11.5), at(17.5), 'p-mill')
    if (n > 0 && n < 6) put(seller(1, day), day, at(9), at(18.25), 'p-quay')
    if (n === 4 || n === 5) put(seller(1, day, 1), day, at(11.5), at(17.5), 'p-quay')
    if (n < 5) { for (const who of ['mai', 'finn', 'rosa']) put(who, day, at(8), at(16), 'p-back'); put('kofi', day, at(n === 0 || n === 3 ? 7.75 : 12), at(18.25), 'p-van') }
    for (const who of ['mai', 'finn', 'rosa', 'kofi']) { const some = busy.get(`${who} ${day}`); if (some) put(who, day, Math.floor((some.from - HOUR) / QUARTER) * QUARTER, Math.ceil((some.until + 40 * MINUTE) / QUARTER) * QUARTER, who === 'kofi' ? 'p-van' : 'p-back') }
  }
  // The owner still stands in the shop herself when the sale begins.
  put('nora', on(1, 5), on(1, 5) + 10 * HOUR, on(1, 5) + 14 * HOUR, 'p-mill'); duty.at(-1)!.note = t('First Saturday of the sale', 'Thứ bảy đầu đợt giảm giá')
  // Next Saturday one of them has the day off, and nobody is there in their place yet.
  const free = on(1, 5), hole = duty.find((one) => one.id === `du-p-quay-${seller(1, free, 1)}-${dayOf(free)}`)!, away = hole.who!
  const { who: _, ...open } = hole; duty[duty.indexOf(hole)] = { ...open, id: 'du-open', told: { ...hole.told!, who: undefined } }
  // Next Wednesday two of them have changed places, and it takes a yes.
  const middle = on(1, 2), swap = duty.find((one) => one.id === `du-p-mill-${seller(0, middle)}-${dayOf(middle)}`)!, taker = TILLS.find((who) => !duty.some((one) => one.who === who && one.start >= middle && one.start < midnight(middle, 1)))!
  swap.give = { by: swap.who!, at: was(0, 8.2), why: t('The dentist, at last', 'Cuối cùng cũng hẹn được nha sĩ'), taker }

  const leave: Leave[] = ([
    ['nora', midnight(now, -139), midnight(now, -133), 'holiday', 'yes', 'nora', t('A week by the sea', 'Một tuần ở biển')], [away, free, free, 'holiday', 'yes', 'idris', t('My sister gets married', 'Em gái tôi cưới')],
    ['petra', on(2, 2), on(2, 4), 'holiday', 'asked', undefined, t('Three days in the hills. Mai looks after what comes in.', 'Ba ngày lên núi. Mai lo phần hàng về.')], ['bram', on(5, 0), on(5, 4), 'holiday', 'yes', 'nora', undefined], ['mai', on(7, 3), on(7, 4), 'other', 'yes', 'nora', t('Moving house', 'Chuyển nhà')],
  ] as const).map(([who, from, until, kind, state, by, note], n) => ({ id: `off-${n + 1}`, who, from: dayOf(from), until: dayOf(until), kind, state, at: Math.min(now - (n + 2) * HOUR, midnight(from, -24) + 10 * HOUR), ...(by ? { by } : {}), ...(note ? { note } : {}) }))

  const shift: Shift[] = [], went = (who: string, start: number, end: number, more: Partial<Shift> = {}) => { if (start <= now - 5 * MINUTE) shift.push({ id: `sh-${who}-${start}`, who, start, ...(end < now ? { end, ...more } : more.on ? { on: more.on } : {}) }) }
  /** A few minutes early or late, always the same ones on the same day. */
  const about = (who: string, day: number, n: number) => Math.floor(dice(day / MINUTE + n * 97 + [...who].reduce((sum, one) => sum * 31 + one.charCodeAt(0), 7))() * 11) * MINUTE
  for (const one of duty) if (one.who && one.start < now) went(one.who, one.start - about(one.who, one.start, 1), one.end + about(one.who, one.start, 2) - 4 * MINUTE, { rest: one.end - one.start > 8 * HOUR ? 45 : one.end - one.start > 6 * HOUR ? 30 : 0 })
  for (const [who, [from, until, days]] of Object.entries(OFFICE)) for (let week = -BACK; week <= 0; week++) for (const n of days) {
    const day = on(week, n), noon = day + 12.5 * HOUR + about(who, day, 3), some = tasks.get(who) ?? [], of = (k: number) => { const one = some[(n * 2 + k + week + BACK) % (some.length + 1)]; return one ? { on: one } : {} }
    went(who, day + from * HOUR + about(who, day, 1), noon, of(0)); went(who, noon + 35 * MINUTE + about(who, day, 4), day + until * HOUR + about(who, day, 2) * 2, of(1))
  }
  // In the evening and on a Sunday somebody still answers the web shop.
  if (!shift.some((one) => one.end === undefined)) { const start = now - 47 * MINUTE, last = shift.findLast((one) => one.who === 'suki' && one.end! > start); if (last) last.end = start - 12 * MINUTE; shift.push({ id: 'sh-suki-now', who: 'suki', start, ...(tasks.get('suki')?.[0] ? { on: tasks.get('suki')![0]! } : {}) }) }

  // One of them forgot the clock at closing: whoever runs the shops put that evening right, and what the clock said stays beside it.
  const late = shift.findLast((one) => TILLS.includes(one.who) && one.end !== undefined && one.end < today && one.end - one.start > 5 * HOUR)
  if (late) late.fixes = [{ id: 'fix-late', by: 'idris', at: Math.min(now - HOUR, midnight(late.end!, 1) + 10 * HOUR), why: t('The clock ran on after closing', 'Quên dừng đồng hồ khi đóng cửa'), was: { start: late.start, end: late.end! + 3 * HOUR + 25 * MINUTE } }]
  const notice: Notice[] = [{ id: 'n-swap', to: 'idris', by: taker, at: swap.give.at + 20 * MINUTE, words: t('takes a shift at Mill Lane next Wednesday, if you say yes', 'nhận một ca ở Mill Lane thứ tư tuần sau, nếu bạn đồng ý'), on: { of: 'duty', id: swap.id } }]
  return { post: posts, duty, shift: shift.filter((one) => one.start < today + 24 * HOUR), leave, notice }
}
