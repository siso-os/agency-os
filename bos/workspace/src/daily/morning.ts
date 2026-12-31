// origin: a partner's morning message, taken over and told again. One short word at the start of the day: what was sold yesterday, what customers owe past its day,
// what is ours to pay past its day, and how many things wait for a yes. Sums only and always the same lines: no customer, supplier or colleague is
// named. A sum that could not be made says so, and the others still go. Pure, but for the two that write it down.
import { asksOf } from '../asks.ts'
import type { Box } from '../base/box.ts'
import type { House, Kind, Room } from '../base/model.ts'
import { DAY, dayAfter, dayIn, fromWall, MINUTE, wall, wallOf, zoneOf } from '../calendar/times.ts'
import { dueTotal } from '../proof/known.ts'
import { isLate, minor } from '../money/sums.ts'
import { worthOf } from '../order-rules/api.ts'
import { isOwner } from '../base/line.ts'
import { owedLate, ownMoney, soldAt } from '../today/board.ts'
import { keptFrom, without } from '../trade/hush.ts'

type Lang = 'en' | 'vi'
type Here = Pick<Box, 'all' | 'one'>
export type Morning = NonNullable<House['morning']>
export const USUAL_AT = 7 * 60 + 30
/** So long after its time it is still worth sending: a server that slept until noon says nothing. */
export const FRESH = 3 * 60
export type LineIs = 'sold' | 'late' | 'bills' | 'waits'
export interface MorningLine { is: LineIs; cents?: number; many?: number; /** It could not be worked out. */ missing?: true }
/** The owner in whose name it goes: who switched it on, or the first one there is. */
export const ownerWho = (here: Here): string => { const all = here.all('person').filter((one) => isOwner(one) && !one.left), by = here.one('house', 'house')?.morning?.by; return (all.find((one) => one.id === by) ?? all[0])?.id ?? '' }
type Sum = (here: Here, now: number) => Omit<MorningLine, 'is' | 'missing'>
export const SUMS: Record<LineIs, Sum> = {
  sold(here, now) {
    const zone = zoneOf(here), today = fromWall(wallOf(dayIn(now, zone)), zone), from = fromWall(wallOf(dayAfter(dayIn(now, zone), -1)), zone), currency = ownMoney(here)
    const sold = here.all('order').filter((one) => { const at = soldAt(one); return one.currency === currency && at !== undefined && at >= from && at < today })
    return { cents: sold.reduce((n, one) => n + worthOf(one), 0), many: sold.length }
  },
  late(here, now) { const { cents, bills } = owedLate(here, ownMoney(here), dayIn(now, zoneOf(here))); return { cents, many: bills } },
  bills(here, now) { const today = dayIn(now, zoneOf(here)), currency = ownMoney(here), late = here.all('bill').filter((one) => one.way === 'out' && one.currency === currency && isLate(one, today)); return { cents: dueTotal(late, currency), many: late.length } },
  // As many as stand behind the owner's own page of approvals, whoever may answer them besides.
  waits(here) { const me = ownerWho(here); return { many: asksOf({ me, all: (of: Kind) => here.all(of), one: (of: Kind, id: string) => here.one(of, id) } as Box, 'en').filter((one) => one.yes).length } },
}
export function morningOf(here: Here, now: number, sums: Record<LineIs, Sum> = SUMS): MorningLine[] {
  return (Object.keys(SUMS) as LineIs[]).map((is) => {
    try { const one = sums[is](here, now); if ([one.cents, one.many].some((n) => n !== undefined && !Number.isSafeInteger(n))) throw new Error(is); return { is, ...one } } catch { return { is, missing: true } }
  })
}
const SAYS: Record<Lang, Record<LineIs, [name: string, one: string, many: string]> & { missing: string; none: string; head: string }> = {
  en: { sold: ['Sold yesterday, after returns', 'order', 'orders'], late: ['Customers owe, late', 'invoice', 'invoices'], bills: ['We owe, late', 'bill', 'bills'], waits: ['Waits for a yes', 'thing', 'things'], missing: 'could not be counted today', none: 'nothing', head: 'This morning' },
  vi: { sold: ['Bán hôm qua, đã trừ hàng trả', 'đơn', 'đơn'], late: ['Khách nợ quá hạn', 'hoá đơn', 'hoá đơn'], bills: ['Mình nợ quá hạn', 'hoá đơn', 'hoá đơn'], waits: ['Đang chờ duyệt', 'việc', 'việc'], missing: 'hôm nay chưa tính được', none: 'không có', head: 'Sáng nay' },
}
export const headOf = (lang: Lang) => SAYS[lang].head
/** One line as it is read: its name and what it says. */
export function lineSays({ is, cents, many = 0, missing }: MorningLine, currency: string, lang: Lang): [name: string, says: string] {
  const t = SAYS[lang], [name, one, more] = t[is]
  return [name, missing ? t.missing : !many ? t.none : [cents === undefined ? '' : minor(cents, currency), `${many} ${many === 1 ? one : more}`].filter(Boolean).join(' · ')]
}
export const wordsOf = (lines: MorningLine[], currency: string, lang: Lang) => lines.map((one) => lineSays(one, currency, lang).join(': ')).join('\n')

/** Rooms it may go to: ours, with nobody from outside in them. */
export const roomsFor = (here: Here): Room[] => here.all('room').filter((one) => one.kind === 'room' && one.people.every((id) => here.one('person', id)?.access !== 'guest'))
/** The day it is due for, or nothing: not switched on, not yet, too late, or it went. */
export function dueOn(here: Here, now: number): string | undefined {
  const set = here.one('house', 'house')?.morning, zone = zoneOf(here), day = dayIn(now, zone), minutes = Math.floor((wall(now, zone) % DAY) / MINUTE)
  return set?.on && set.last !== day && minutes >= set.at && minutes < set.at + FRESH ? day : undefined
}
/** Who can read what is said in a room: whoever is in it, and while it is open everybody who works here, for they may come in. */
const readersOf = (here: Here, room: Room) => here.all('person').filter((one) => !one.left && (room.people.includes(one.id) || (!room.closed && one.access !== 'guest')))
/** Says it in the room, under the name of the owner who switched it on, and writes down that this day is done. In a room it adds up what everybody there may see: a sum that is
 *  larger than the rest they know would say who is missing. Gives the words for the ways out: `own` for an owner, `words` for any other address. */
export function sayMorning(box: Box, day: string, now: number): { words: string; own: string; set: Morning; by: string } | undefined {
  const house = box.one('house', 'house')!, set = house.morning, by = ownerWho(box)
  if (!set || !by) return undefined
  const lang = house.lang, told = (groups: ReadonlySet<string>) => wordsOf(morningOf(without(box, groups), now), house.currency, lang), id = `morning ${day}`, room = set.room && roomsFor(box).find((one) => one.id === set.room)
  box.together(() => {
    if (room && !box.one('message', id)) box.put('message', { id, room: room.id, by, at: now, words: `${headOf(lang)}\n${told(keptFrom(box, readersOf(box, room)))}`, marks: {} })
    box.patch('house', 'house', { morning: { ...set, last: day } })
  })
  return { words: told(keptFrom(box)), own: told(new Set()), set, by }
}
