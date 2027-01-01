// origin: a partner's rules, taken over as code and set on the box. What was agreed with a customer for the year: their group, prices, days to pay, the
// most they may owe, from a day until a day. It is written as a draft; what gives more than the house lets anybody give waits for an owner, whose yes is
// to these very terms; then they sign it on their own page, and from that moment every price and every bill reads it. Signed, it can only be ended. Pure.
import { same } from '../base/merge.ts'
import { newId, type Accord, type Lang, type Signed } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { sha256 } from '../print/letters.ts'
import { isDeputy, isDeputyOrOwner, isOwner, samePerson } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { buyerOf, type Here } from './price.ts'

export const TERMS = ['number', 'row', 'who', 'group', 'prices', 'days', 'limit', 'currency', 'from', 'until', 'note'] as const
/** The terms as one line of words that is the same for the same terms, and its SHA-256: what a yes and a name are put to. */
export const sealOf = (one: Accord): string => sha256(JSON.stringify(TERMS.map((key) => (key === 'prices' ? Object.entries(one.prices ?? {}).sort(([a], [z]) => (a < z ? -1 : 1)) : one[key] ?? null)).concat(one.share === undefined ? [] : [one.share])))
export type Why = 'limit' | 'group' | 'prices' | 'share'
/** What in it only an owner may give away. */
export function needsOwner(here: Here, one: Accord): Why[] {
  const most = here.one('house', 'house')?.upTo
  return [one.limit !== undefined && (most === undefined || one.currency !== here.one('house', 'house')?.currency || one.limit > most) && 'limit', !!one.group && one.group !== buyerOf(here, one.row)?.group && 'group', !!Object.keys(one.prices ?? {}).length && 'prices', one.share !== undefined && 'share'].filter((each): each is Why => !!each)
}
export const isAgreed = (here: Here, one: Accord) => {
  if (!needsOwner(here, one).length) return true
  if (!one.yes || one.yes.seal !== sealOf(one)) return false
  const approver = here.one('person', one.yes.by)
  if (isOwner(approver)) return true
  // Deputies may approve non-partner customer agreements, never their own.
  return one.share === undefined && isDeputy(here, approver) && !samePerson(approver, here.one('person', one.by))
}
export type No = 'gone' | 'days' | 'empty' | 'owner' | 'closed' | 'why' | 'over'
const DAY = /^\d{4}-\d{2}-\d{2}$/
export const wrongTerms = (one: Accord): No | undefined => (!DAY.test(one.from) || !DAY.test(one.until) || one.until < one.from ? 'days' : [one.days, one.limit, one.share, ...Object.values(one.prices ?? {})].some((n) => n !== undefined && (!Number.isSafeInteger(n) || n < 0)) || (one.share ?? 0) > 10_000 ? 'empty' : one.share === undefined && one.group === undefined && one.days === undefined && one.limit === undefined && !Object.keys(one.prices ?? {}).length ? 'empty' : undefined)

export const nextNumber = (all: readonly Pick<Accord, 'number'>[]) => `A${String(Math.max(0, ...all.map((one) => Number(/(\d{1,9})$/.exec(one.number)?.[1] ?? 0))) + 1).padStart(4, '0')}`
const blank = (box: Box, row: string, who: string, now: number): Accord => {
  const day = dayKey(now), end = new Date(`${day}T12:00`); end.setFullYear(end.getFullYear() + 1); end.setDate(end.getDate() - 1)
  return { id: newId(), number: nextNumber(box.all('accord')), row, who, currency: box.one('house', 'house')!.currency, from: day, until: dayKey(end.getTime()), state: 'draft', by: box.me, at: now }
}
export function draft(box: Box, row: string, who: string, now = Date.now()): Accord { const group = buyerOf(box, row)?.group; return box.put('accord', { ...blank(box, row, who, now), ...(group ? { group } : {}) }) }
/** With a partner: their share of what they bring, for a year. */
export const draftShare = (box: Box, row: string, who: string, share: number, note: string, now = Date.now()): Accord => box.put('accord', { ...blank(box, row, who, now), share, note })
/** To the customer, or first to an owner where the terms ask for one. An owner who sends it says yes by that. */
export function send(box: Box, id: string, now = Date.now()): No | 'asks' | 'sent' {
  const one = box.one('accord', id); if (!one) return 'gone'
  if (one.state !== 'draft' && one.state !== 'asks') return 'closed'
  const wrong = wrongTerms(one); if (wrong) return wrong
  if (one.until < dayKey(now)) return 'over'
  if (isAgreed(box, one)) { box.patch('accord', id, { state: 'sent' }); return 'sent' }
  const approver = box.one('person', box.me)
  if (isOwner(approver) || (one.share === undefined && isDeputyOrOwner(box, approver) && !samePerson(approver, box.one('person', one.by)))) { box.patch('accord', id, { state: 'sent', yes: { by: box.me, at: now, seal: sealOf(one) } }); return 'sent' }
  if (one.state === 'asks') return 'owner'
  box.patch('accord', id, { state: 'asks' }); return 'asks'
}
/** Back to a draft: it was not signed yet, so it may still say something else. */
export function reopen(box: Box, id: string): No | undefined { const one = box.one('accord', id); if (!one) return 'gone'; if (one.state !== 'asks' && one.state !== 'sent') return 'closed'; box.patch('accord', id, { state: 'draft', yes: undefined }) }
export function end(box: Box, id: string, why: string, now = Date.now()): No | undefined { const one = box.one('accord', id); if (!one) return 'gone'; if (one.state === 'off') return 'closed'; if (!why.trim()) return 'why'; box.patch('accord', id, { state: 'off', off: { by: box.me, at: now, why: why.trim() } }) }
/** They put their name to it, as they read it: another wording since then is not what they signed. */
export function sign(box: Box, id: string, { seal, ...signed }: Omit<Signed, 'at'> & { seal: string }, now = Date.now()): No | undefined {
  const one = box.one('accord', id); if (!one) return 'gone'
  if (one.state !== 'sent' || !isAgreed(box, one) || sealOf(one) !== seal) return 'closed'
  if (one.until < dayKey(now)) return 'over'
  if (signed.name.trim().length < 2) return 'empty'
  box.patch('accord', id, { state: 'signed', signed: { ...signed, name: signed.name.trim(), at: now, seal } })
}
const NEXT: Record<Accord['state'], Accord['state'][]> = { draft: ['asks', 'sent', 'off'], asks: ['draft', 'sent', 'off'], sent: ['draft', 'signed', 'off'], signed: ['off'], off: [] }
/** Why an agreement may not turn from the one into the other. `here` is how things stand before it. */
export function wrongAccord(here: Here, was: Accord | null, now: Accord | null): No | undefined {
  if (!now) return !was || was.state === 'draft' ? undefined : 'closed'
  if (!was) return now.state === 'draft' && !now.signed && !now.yes && !now.off ? undefined : 'closed'
  if (was.state !== 'draft' && [...TERMS, 'share' as const].some((key) => !same(was[key], now[key]))) return 'closed'
  if (was.state !== now.state && !NEXT[was.state].includes(now.state)) return 'closed'
  if (!same(was.signed, now.signed) && !(now.state === 'signed' && was.state === 'sent')) return 'closed'
  if (now.state === 'signed' && was.state === 'sent' && (!now.signed || now.signed.seal !== sealOf(now) || !isAgreed(here, now))) return 'closed'
  if (now.state === 'sent' && was.state !== 'sent') return wrongTerms(now) ?? (isAgreed(here, now) ? undefined : 'owner')
  if (now.state === 'off' && !now.off?.why.trim()) return 'why'
  if (!same(was.off, now.off) && now.state !== 'off') return 'closed'
}
const SAYS: Record<No, [en: string, vi: string]> = {
  gone: ['This agreement is not here any more.', 'Thoả thuận này không còn nữa.'], days: ['The last day comes before the first.', 'Ngày cuối đang trước ngày đầu.'], empty: ['Say what is agreed first: a group, a price, days to pay or a limit.', 'Hãy ghi điều đã thoả thuận: nhóm giá, giá, số ngày trả hoặc hạn mức.'],
  owner: ['An owner has to agree to these terms first.', 'Chủ phải đồng ý các điều khoản này trước.'], closed: ['It stays as it was sent. End it, and write a new one.', 'Đã gửi thì giữ nguyên. Hãy kết thúc rồi viết bản mới.'], why: ['Say why.', 'Hãy ghi lý do.'], over: ['Its last day is over.', 'Đã qua ngày cuối.'],
}
export const accordSays = (no: No, lang: Lang) => SAYS[no][lang === 'vi' ? 1 : 0]
