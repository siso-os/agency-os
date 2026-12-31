// origin: siso build. What was said about the money of the made-up shop: who was called and what they promised, what is on its way, what was let
// through, and what the book opened with. All of it speaks of the invoices and the bank of that shop, so it adds up with them.
import type { Box } from '../../base/box.ts'
import { worldOf } from '../../base/browser.ts'
import type { Call, Held, Lang, Odd, Transit, Went } from '../../base/model.ts'
import { bookOf } from '../../cash/book.ts'
import { boxesOf } from '../../cash/boxes.ts'
import { debtors, type Debtor } from '../../debts/owed.ts'
import type { World } from '../../base/line.ts'
import { dayKey } from '../../fields/values.ts'
import { unseen } from './bank.ts'
import { coins } from './goods.ts'
import { say } from './words.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000
export function moneyOf(held: Pick<Held, 'bill' | 'order' | 'payment' | 'row' | 'table' | 'person' | 'house' | 'account' | 'entry'>, { now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'call' | 'transit' | 'house' | 'odd'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), world = { all: (of: keyof typeof held) => held[of] ?? [], one: (of: keyof typeof held, id: string) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) } as unknown as World, at = (days: number, hour: number) => Math.min(now, midnight(now, days) + hour * HOUR)
  const all = debtors(world, dayOf(now), []), late = all.filter((one) => one.over), soon = all.filter((one) => !one.over)
  const call: Call[] = [], rang = (one: Debtor | undefined, days: number, hour: number, by: string, went: Went, more: Partial<Call> & { promised?: number } = {}) => {
    if (!one) return; const { promised, ...rest } = more
    call.push({ id: `sc-${call.length + 1}`, to: one.to, name: one.name, why: 'late', how: went === 'silent' || went === 'wrong' ? 'missed' : 'spoke', by, at: at(days, hour), ...(went === 'promised' ? { word: true } : {}), ...rest, owed: { went, currency, ...(promised ? { promised } : {}) } })
  }
  rang(late[0], -9, 10, 'nora', 'promised', { again: dayOf(midnight(now, -4)), promised: late[0]?.over, words: t('Their bookkeeper pays on the first round of the week.', 'Kế toán bên đó trả vào đợt đầu tuần.') })
  rang(late[1], -4, 11, 'owen', 'silent'); rang(late[2], -6, 15, 'bram', 'sent', { words: t('Sent the invoice again, the first one got lost.', 'Đã gửi lại hoá đơn, bản đầu bị thất lạc.') })
  rang(late[3], -1, 14, 'bram', 'promised', { again: dayOf(midnight(now, 2)), promised: late[3]?.owes }); rang(late[4], -12, 9, 'owen', 'answered', { words: t('One lamp came cracked. They pay once the new one is there.', 'Một chiếc đèn bị nứt. Nhận đèn mới họ sẽ trả.') })
  rang(late[5], -3, 16, 'bram', 'promised', { again: dayOf(now), promised: late[5]?.over }); rang(late[7], -20, 10, 'owen', 'silent'); rang(late[7], -8, 10, 'owen', 'silent'); rang(soon[0], -2, 10, 'bram', 'says')

  const transit: Transit[] = [], set = (one: Debtor | undefined, days: number, how: Transit['how'], part: number, more: Partial<Transit> = {}) => {
    const piece = one?.pieces.at(-1); if (!piece) return
    transit.push({ id: `sw-${transit.length + 1}`, how, cents: Math.max(1, Math.round(piece.owes * part)), currency, ...(piece.of === 'bill' ? { bill: piece.id } : { order: piece.id }), on: dayOf(midnight(now, -days)), by: 'bram', at: at(-days, 12), ...more })
  }
  set(soon[0], 2, 'transfer', 1); set(soon[1], 1, 'transfer', .5); set(late[6], 5, 'transfer', 1)
  // What was let through this month: two transfers no line shows, and a line that looks like a bill paid a second time.
  const why = [t('They sent us the slip of the transfer', 'Khách đã gửi ảnh chuyển khoản'), t('Paid into the old account, we moved it over', 'Khách trả vào tài khoản cũ, đã chuyển sang')], paid = new Set((held.bill ?? []).flatMap((one) => (one.way === 'out' && one.paid ? [`${one.who} ${one.number}`.toUpperCase()] : []))), twice = held.entry?.find((one) => !one.did && one.cents < 0 && paid.has(one.words))
  const odd: Odd[] = unseen(held.payment ?? [], now).map((one, n) => ({ id: `odd-${n + 1}`, on: { of: 'payment', id: one.id }, why: why[n]!, cents: one.dir === 'in' ? one.amount : -one.amount, currency, day: one.on ?? dayKey(one.at), by: 'owen', at: Math.min(now, one.at + 26 * HOUR), ...(n ? { seen: { by: 'nora', at: Math.min(now, one.at + 50 * HOUR) } } : {}) }))
  if (twice) odd.push({ id: 'odd-9', on: { of: 'entry', id: twice.id }, why: t('Looks like the same bill paid twice', 'Có vẻ trả hai lần cho một hoá đơn'), cents: twice.cents, currency, day: twice.on, by: 'owen', at: at(0, 9) })
  const opens = (held.account ?? []).flatMap((one) => one.opens ?? [])
  return { call, transit, odd, house: (held.house ?? []).map((one) => (opens[0] ? { ...one, book: { on: opens[0].on, cash: 5 * coins(200, currency), bank: opens.reduce((n, each) => n + each.cents, 0) } } : one)) }
}
/** The safe is counted on the evening of the third day back, and is a little short. What the books had there is what they had that evening. */
export function countedSafe(held: Held, { now, currency }: { now: number; currency: string }): Held {
  const until = midnight(now, -2), on = dayOf(midnight(now, -3)), there = <T extends { at: number }>(all: T[] | undefined) => (all ?? []).filter((one) => one.at < until), then = worldOf({ ...held, account: [], entry: [], payment: there(held.payment), bill: there(held.bill), buy: there(held.buy), drawer: there(held.drawer), transfer: there(held.transfer) })
  const was = boxesOf(then as Box, bookOf(then), on).find((one) => one.kind === 'safe')?.now; if (was === undefined) return held
  return { ...held, house: held.house!.map((one) => ({ ...one, safe: { on, cents: was - coins(12, currency), was, by: 'owen', at: until - 5 * HOUR } })) }
}
