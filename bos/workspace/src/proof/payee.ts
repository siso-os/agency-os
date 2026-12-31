// origin: siso build. Who gets paid: the account money goes to is kept with the supplier or the person, and the ones before it stay readable. A changed
// number is how money is stolen, so it is a thing of its own: a second person looks at it before anything goes there, every owner hears of it, and the
// first payment to it says so. Pure but for the deeds.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Buy, type Kinds, type Lang, type Notice, type Payee, type PayTo, type Person } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { sinceOf } from './words.ts'

type Here = Pick<World, 'all' | 'one'>
export const plainNumber = (number: string) => number.replace(/[\s.-]/g, '').toUpperCase()
export const accountIs = (one: Pick<PayTo, 'holder' | 'number'>) => /^[A-Z0-9]{5,34}$/.test(plainNumber(one.number)) && !!one.holder.trim()
/** In fours, as it stands on a card and in a letter. */
export const inFours = (number: string) => (/^[A-Z]{2}\d{2}/.test(plainNumber(number)) ? plainNumber(number).replace(/(.{4})(?=.)/g, '$1 ') : number)
/** Kept as it was written, a sort code with its lines; one with a country in front is kept plain. */
export const asWritten = (number: string) => (/^[A-Z]{2}\d{2}/.test(plainNumber(number)) ? plainNumber(number) : number.trim().replace(/\s+/g, ' '))
export const accountNow = (here: Here, id: string | undefined): PayTo | undefined => (id ? here.one('payee', id)?.accounts.at(-1) : undefined)
/** Changed, and not the first one: that one came with the supplier. */
export const isChanged = (payee: Payee | undefined): boolean => (payee?.accounts.length ?? 0) > 1
/** One of us who may look at what somebody else changed: an owner, or whoever stands above them. */
const others = (here: Here, by: string): Person[] => here.all('person').filter((one) => !one.agent && !one.left && !one.off && one.id !== by && (isOwner(one) || here.one('person', by)?.boss === one.id))
/** Whether this person may say that the number is right. Alone in the house, whoever changed it looks at it again. */
export function maySee(here: Here, payee: Payee | undefined, who: string): boolean {
  const last = payee?.accounts.at(-1), able = last ? others(here, last.by) : [], me = here.one('person', who)
  return !!last && !last.seen && isChanged(payee) && !!me && !me.agent && (able.length ? able.some((one) => one.id === who) : isOwner(me) || last.by === who)
}
/** The changed account nobody else has looked at yet. */
export const unseen = (here: Here, id: string | undefined): PayTo | undefined => { const payee = id ? here.one('payee', id) : undefined, last = payee?.accounts.at(-1); return last && isChanged(payee) && !last.seen ? last : undefined }
/** Whose account a paper is paid to. */
export const payeeOf = (of: 'bill' | 'buy', one: Bill | Buy): string | undefined => (of === 'bill' ? (one as Bill).row : (one as Buy).from)
const paidAt = (here: Here, id: string): number[] => [...here.all('bill').flatMap((one) => (one.way === 'out' && one.row === id && one.state === 'paid' && !one.cash ? [new Date(`${one.paid ?? one.sent}T23:59`).getTime()] : [])), ...here.all('buy').flatMap((one) => (one.from === id && one.paid?.cents && one.paid.way !== 'cash' ? [one.steps.find((step) => step.to === 'in')?.at ?? one.at] : []))]
/** Nothing went to this changed account yet: whoever pays reads that it is new. */
export function isNewTo(here: Here, id: string | undefined): PayTo | undefined {
  const last = accountNow(here, id); if (!last || !isChanged(here.one('payee', id!))) return undefined
  return paidAt(here, id!).some((at) => at >= last.at) ? undefined : last
}
export const newSays = (one: PayTo, zone: string | undefined, lang: Lang, now = Date.now()) => (lang === 'vi' ? `Số tài khoản mới từ ${sinceOf(one.at, zone, lang, now)}` : `New account since ${sinceOf(one.at, zone, lang, now)}`)

/** Those who have to hear of it: every owner but the one who did it. */
export const hearsOf = (here: Here, by: string): Person[] => here.all('person').filter((one) => isOwner(one) && one.id !== by)
export const holderName = (here: Here, id: string, of: Payee['of']): string => { if (of === 'person') return here.one('person', id)?.name ?? ''; const row = here.one('row', id), first = row && here.one('table', row.table)?.fields[0]; return first ? String(row.values[first.id] ?? '') : '' }
/** Writes down where they are paid. Each owner hears of a change in the same step. */
export function setAccount(box: Box, id: string, of: Payee['of'], said: Pick<PayTo, 'holder' | 'number' | 'bank' | 'why'>): 'number' | 'same' | 'why' | Payee {
  if (!accountIs(said)) return 'number'
  const was = box.one('payee', id), last = was?.accounts.at(-1), lang = box.one('house', 'house')?.lang ?? 'en', at = Date.now()
  if (last && plainNumber(last.number) === plainNumber(said.number)) return 'same'
  if (last && !said.why?.trim()) return 'why'
  const next: PayTo = { id: newId(), holder: said.holder.trim(), number: asWritten(said.number), ...(said.bank?.trim() ? { bank: said.bank.trim() } : {}), ...(said.why?.trim() ? { why: said.why.trim() } : {}), by: box.me, at }
  return box.together(() => {
    if (last) for (const one of hearsOf(box, box.me)) box.put('notice', { id: newId(), to: one.id, by: box.me, at, words: lang === 'vi' ? `Đổi số tài khoản của ${holderName(box, id, of)}. Hãy gọi hỏi lại trước khi trả.` : `The account of ${holderName(box, id, of)} was changed. Ring them before anything is paid.`, on: { of: 'payee', id } })
    return box.put('payee', { ...(was ?? { id, of, by: box.me, at }), accounts: [...(was?.accounts ?? []), next] })
  })
}
export function lookedAt(box: Box, id: string): boolean {
  const payee = box.one('payee', id), last = payee?.accounts.at(-1)
  if (!payee || !last || !maySee(box, payee, box.me)) return false
  box.quietly(() => { box.patch('payee', id, { accounts: [...payee.accounts.slice(0, -1), { ...last, seen: { by: box.me, at: Date.now() } }] }) })
  return true
}
/** Whether what is asked of a payee may be written, whatever page or agent it came from. */
export type PayeeStop = 'kept' | 'agent' | 'number' | 'self' | 'tell'
export function wrongPayee(here: Here, was: Payee | null, now: Payee | null, by: string, beside: readonly { of: string; now: unknown }[]): PayeeStop | undefined {
  if (!now) return 'kept'
  if (here.one('person', by)?.agent) return 'agent'
  const had = was?.accounts ?? [], next = now.accounts, tail = had.at(-1), plain = ({ seen: _seen, ...one }: PayTo) => JSON.stringify(Object.entries(one).sort())
  if (next.length < had.length || next.length > had.length + 1 || !next.length || had.some((one, n) => plain(one) !== plain(next[n]!)) || had.slice(0, -1).some((one, n) => JSON.stringify(one.seen) !== JSON.stringify(next[n]!.seen))) return 'kept'
  const same = tail ? next[had.length - 1]! : undefined
  if (same && JSON.stringify(same.seen) !== JSON.stringify(tail!.seen) && (tail!.seen || same.seen!.by !== by || !maySee(here, was!, by))) return 'self'
  if (next.length === had.length) return undefined
  const fresh = next.at(-1)!
  if (!accountIs(fresh) || (tail && plainNumber(tail.number) === plainNumber(fresh.number)) || fresh.by !== by || fresh.seen) return 'number'
  const told = new Set(beside.flatMap((one) => { const note = one.of === 'notice' ? (one.now as Kinds['notice'] | null) : null; return note?.on?.of === 'payee' && note.on.id === now.id ? [note.to] : [] }))
  return tail && hearsOf(here, by).some((one) => !told.has(one.id)) ? 'tell' : undefined
}
