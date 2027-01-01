// origin: a partner's rules, taken over as code and set on the box. Somebody who buys from us and sells to us: what they owe set against what we owe them.
// One person proposes it, another agrees; it is never more than the smaller side; both sides are read again at that moment, and where one moved it is
// refused with both figures. No money moves, so no cash book hears of it. It writes the oldest papers first, keeps what it wrote, and is undone the same
// way: asked for by one, agreed to by another. Nothing is ever changed or thrown away. Pure.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Bill, type Buy, type Change, type Kind, type Lang, type Offset, type Payment } from '../base/model.ts'
import { backsBy } from '../buying/back.ts'
import { asksBy, byDue, owedOn } from '../buying/owed.ts'
import { debtors, spread } from '../debts/owed.ts'
import type { OpeningDebt, OpeningPay } from '../debts/kinds.ts'
import { billSum, lineSum, newBill } from '../money/sums.ts'
import { undoneOf } from '../money/undo.ts'
import { OTHER } from '../proof/reasons.ts'
import { bookPays } from '../order-rules/acts.ts'
import { potFor } from '../order-rules/pay.ts'
import { isAbove, isDeputy, isOwner, samePerson, works } from '../base/line.ts'
import { carriesAll } from '../roles/api.ts'
import { dayKey, money } from '../fields/values.ts'
import { minorDigits } from '@siso-blocks/bos'
import { buyerOf, type Here } from './price.ts'

export interface Sides { /** What they owe us. */ theirs: number; /** What we owe them, less what somebody has asked to pay already. */ ours: number }
export const mostOf = ({ theirs, ours }: Sides) => Math.max(0, Math.min(theirs, ours))
export const buysOf = (here: Here, seller: string, currency: string, today: string): { buy: Buy; owes: number }[] => { const asks = asksBy(here.all('bill')), backs = backsBy(here); return here.all('buy').filter((one) => one.from === seller && one.state === 'in' && one.currency === currency).sort(byDue).flatMap((buy) => { const one = owedOn(buy, asks.get(buy.id), today, backs.get(buy.id)), owes = Math.max(0, one.owes - one.waits); return owes ? [{ buy, owes }] : [] }) }
export const piecesOf = (here: Here, row: string, currency: string, today: string) => debtors(here, today).find((one) => one.row?.id === row && one.currency === currency)?.pieces ?? []
export function sidesOf(here: Here, row: string, seller: string, currency: string, today = dayKey(Date.now())): Sides {
  return { theirs: piecesOf(here, row, currency, today).reduce((n, one) => n + one.owes, 0), ours: buysOf(here, seller, currency, today).reduce((n, one) => n + one.owes, 0) }
}
export type No = { why: 'gone' | 'over' | 'empty' | 'why' | 'waits' | 'self' | 'nobody' | 'alone' | 'state' | 'mixed' | 'seller' } | { why: 'moved'; was: Sides; now: Sides; currency: string }
const waiting = (one: Offset) => one.state === 'asks' || one.state === 'undo'
/** Whoever asked last, with this login or with their other one. */
const asked = (here: Here, who: string, one: Offset): boolean => { const by = one.steps.at(-1)?.by; return by === who || (!!by && samePerson(here.one('person', by), here.one('person', who))) }
/** Everything their yes would write, for the question whether they may write all of it. */
function booksOf(here: Here, one: Offset, by: string): Pick<Change, 'of' | 'item' | 'was' | 'now'>[] {
  if (one.state === 'undo') return [{ of: 'offset', item: one.id, was: one, now: one }, ...(one.did?.pays ?? []).flatMap((id) => { const was = here.one('payment', id), pay: Payment | undefined = was && { ...was, id: `${id}-back`, dir: 'back', turns: id, by }; return pay ? [{ of: 'payment' as const, item: pay.id, was: null, now: pay }] : [] }), ...[here.one('bill', one.did?.bill)].flatMap((bill) => (bill ? [{ of: 'bill' as const, item: bill.id, was: bill, now: { ...bill, state: 'void' as const } }] : []))]
  const { pays, old, bill } = writes(here, one, by)
  return [{ of: 'offset', item: one.id, was: one, now: one }, { of: 'bill', item: bill.id, was: null, now: bill }, ...pays.map((pay) => ({ of: 'payment' as const, item: pay.id, was: null, now: pay })),
    ...old.flatMap(({ debt, pay }) => { const was = here.one('openingDebt', debt); return was ? [{ of: 'openingDebt' as const, item: debt, was, now: { ...was, paid: [...(was.paid ?? []), pay] } }] : [] })]
}
/** Somebody else who answers for them, an owner, or a deputy whose role lets them book all of it. Never whoever asked for it. */
export function mayAnswer(here: Here, who: string, one: Offset): boolean { const me = here.one('person', who); return !!me && works(me) && !me.agent && !asked(here, who, one) && (isOwner(me) || isAbove(here, who, one.steps.at(-1)?.by ?? '') || (waiting(one) && isDeputy(here, me) && carriesAll(here, me, booksOf(here, one, who)))) }
/** Who could say yes to what this one asks for. */
export const answerersOf = (here: Here, one: Offset): string[] => here.all('person').filter((each) => mayAnswer(here, each.id, one)).map((each) => each.id)
/** Whoever asked, while nobody has answered: they may take their own question back. */
export const mayTakeBack = (here: Here, who: string, one: Offset): boolean => waiting(one) && asked(here, who, one)
/** It was not refused: whoever asked took it back. */
export const isTakenBack = (here: Here, one: Offset): boolean => { const [last, before] = [one.steps.at(-1), one.steps.at(-2)]; return !!last && !!before && one.state === 'no' && (last.by === before.by || samePerson(here.one('person', last.by), here.one('person', before.by))) }
const nextNumber = (all: readonly Offset[]) => `S${String(Math.max(0, ...all.map((one) => Number(/(\d{1,9})$/.exec(one.number)?.[1] ?? 0))) + 1).padStart(4, '0')}`

export function propose(box: Box, { row, seller, who, cents, why }: { row: string; seller: string; who: string; cents: number; why: string }, now = Date.now()): No | Offset {
  const currency = box.one('house', 'house')!.currency, was = sidesOf(box, row, seller, currency, dayKey(now))
  if (!Number.isSafeInteger(cents) || cents <= 0) return { why: 'empty' }
  if (cents > mostOf(was)) return { why: 'over' }
  if (!why.trim()) return { why: 'why' }
  if (box.all('offset').some((one) => one.row === row && waiting(one))) return { why: 'waits' }
  const one: Offset = { id: newId(), number: nextNumber(box.all('offset')), row, seller, who, cents, currency, was, why: why.trim(), state: 'asks', steps: [{ to: 'asks', by: box.me, at: now, why: why.trim() }], by: box.me, at: now }
  return answerersOf(box, one).length ? box.put('offset', one) : { why: 'alone' }
}
interface OldPay { debt: string; pay: OpeningPay }
const putOld = (box: Box, { debt, pay }: OldPay) => { const one = box.one('openingDebt', debt); if (one) box.patch('openingDebt', debt, { paid: [...(one.paid ?? []), pay] }) }
/** What of an offset stands on old debts, by the debts it is kept on. */
const oldOf = (here: Here, did: Offset['did']): OldPay[] => (did?.old ?? []).flatMap(({ debt, pay }) => { const was = here.one('openingDebt', debt)?.paid?.find((one) => one.id === pay); return was ? [{ debt, pay: was }] : [] })
/** What agreeing to it writes. */
export function writes(here: Here, one: Offset, by: string, now = Date.now()): { pays: Payment[]; /** On what they owed from before this book began: it has no order and no invoice, and keeps its payments itself. */ old: OldPay[]; bill: Bill } {
  const today = dayKey(now), parts = spread(piecesOf(here, one.row, one.currency, today), one.cents)
  const old = parts.filter(({ on }) => on.of === 'opening').map(({ on, amount }): OldPay => ({ debt: on.id, pay: { id: newId(), amount, way: 'other', on: today, by, at: now, offset: one.id, why: one.number } }))
  const pays = parts.filter(({ on }) => on.of !== 'opening').map(({ on, amount }): Payment => { const bill = on.of === 'bill' ? here.one('bill', on.id) : undefined, order = on.of === 'order' ? on.id : bill?.order; return { id: newId(), dir: 'in', way: 'other', for: amount >= on.pot.owes ? 'rest' : 'part', amount, currency: one.currency, ...(order ? { order } : {}), ...(bill ? { bill: bill.id } : {}), offset: one.id, why: one.number, by, at: now, on: today } })
  let left = one.cents
  const lines = buysOf(here, one.seller, one.currency, today).flatMap(({ buy, owes }) => { const some = Math.min(left, owes); left -= some; return some ? [{ id: newId(), words: buy.number, count: 1, price: some, buy: buy.id }] : [] })
  return { pays, old, bill: newBill([], 'out', one.currency, by, { number: one.number, who: one.who, row: one.seller, lines, tax: '0', sent: today, due: today, paid: today, state: 'paid', offset: one.id, note: one.why, at: now }) }
}
export function answer(box: Box, id: string, yes: boolean, why = '', now = Date.now()): No | undefined {
  const one = box.one('offset', id); if (!one) return { why: 'gone' }
  if (!waiting(one)) return { why: 'state' }
  if (!mayAnswer(box, box.me, one)) return { why: asked(box, box.me, one) ? 'self' : 'nobody' }
  if (!yes && !why.trim()) return { why: 'why' }
  const step = (to: Offset['state']) => ({ state: to, steps: [...one.steps, { to, by: box.me, at: now, ...(why.trim() ? { why: why.trim() } : {}) }] })
  if (one.state === 'undo') {
    if (!yes) { box.quietly(() => { box.patch('offset', id, step('done')) }); return }
    box.quietly(() => {
      const why = one.steps.at(-1)?.why ?? one.number, paper = box.one('bill', one.did!.bill)
      for (const was of one.did!.pays.flatMap((pay) => box.one('payment', pay) ?? [])) bookPays(box, { ...was, id: newId(), dir: 'back', turns: was.id, reason: OTHER, why: one.number, by: box.me, at: now })
      for (const { debt, pay } of oldOf(box, one.did)) putOld(box, { debt, pay: { ...pay, id: newId(), turns: pay.id, by: box.me, at: now, on: dayKey(now) } })
      if (paper) box.patch('bill', paper.id, { state: 'void', undone: undoneOf(box, paper, why), no: { by: box.me, at: now, why } }); box.patch('offset', id, step('back'))
    }); return
  }
  if (!yes) { box.quietly(() => { box.patch('offset', id, step('no')) }); return }
  const moved = movedOn(box, one, dayKey(now)); if (moved) return moved
  const { pays, old, bill } = writes(box, one, box.me, now)
  box.quietly(() => { for (const pay of pays) bookPays(box, pay); for (const each of old) putOld(box, each); box.put('bill', bill); box.patch('offset', id, { ...step('done'), did: didOf(pays, old, bill) }) })
}
const didOf = (pays: Payment[], old: OldPay[], bill: Bill): NonNullable<Offset['did']> => ({ pays: pays.map((each) => each.id), ...(old.length ? { old: old.map(({ debt, pay }) => ({ debt, pay: pay.id })) } : {}), bill: bill.id })
/** Whoever asked does not want it any more: a set-off that was asked for is not made, and one that was to be undone stands. */
export function takeBack(box: Box, id: string, now = Date.now()): No | undefined {
  const one = box.one('offset', id); if (!one) return { why: 'gone' }
  if (!waiting(one)) return { why: 'state' }
  if (!mayTakeBack(box, box.me, one)) return { why: 'nobody' }
  const to = one.state === 'undo' ? 'done' as const : 'no' as const
  box.quietly(() => { box.patch('offset', id, { state: to, steps: [...one.steps, { to, by: box.me, at: now }] }) })
}
export interface Paper { of: 'order' | 'bill' | 'buy' | 'openingDebt'; id: string; number: string; cents: number }
/** Each paper it touches, on both sides: what it wrote, or what it would write today. */
export function papersOf(here: Here, one: Offset, by: string): { theirs: Paper[]; ours: Paper[] } {
  const did = one.did && { pays: one.did.pays.flatMap((id) => here.one('payment', id) ?? []), old: oldOf(here, one.did), bill: here.one('bill', one.did.bill) }, { pays, old, bill } = did ?? (one.state === 'asks' ? writes(here, one, by) : { pays: [], old: [], bill: undefined })
  return {
    theirs: [...old.map(({ debt, pay }): Paper => ({ of: 'openingDebt', id: debt, number: here.one('openingDebt', debt)?.number ?? '', cents: pay.amount })), ...pays.map((pay): Paper => { const paper = here.one('bill', pay.bill), order = here.one('order', pay.order); return paper ? { of: 'bill', id: paper.id, number: paper.number, cents: pay.amount } : { of: 'order', id: order?.id ?? '', number: order?.number ?? '', cents: pay.amount } })],
    ours: (bill?.lines ?? []).map((line) => ({ of: 'buy', id: line.buy ?? '', number: line.words, cents: lineSum(line) })),
  }
}
/** It stands, and somebody asks to take it back. */
export function undo(box: Box, id: string, why: string, now = Date.now()): No | undefined { const one = box.one('offset', id); if (!one) return { why: 'gone' }; if (one.state !== 'done') return { why: 'state' }; if (!why.trim()) return { why: 'why' }; box.quietly(() => { box.patch('offset', id, { state: 'undo', steps: [...one.steps, { to: 'undo', by: box.me, at: now, why: why.trim() }] }) }) }
export function movedOn(here: Here, one: Offset, today: string): No | undefined { const now = sidesOf(here, one.row, one.seller, one.currency, today); return now.theirs === one.was.theirs && now.ours === one.was.ours ? undefined : { why: 'moved', was: one.was, now, currency: one.currency } }

type Step = Pick<Change, 'of' | 'item' | 'was' | 'now' | 'by'>
const NEXT: Record<Offset['state'], Offset['state'][]> = { asks: ['done', 'no'], done: ['undo'], undo: ['back', 'done'], no: [], back: [] }
/** Why these edits may not be written, as far as something is set against something else. What an offset wrote goes only with the offset, and the other way
 *  round, so nobody books one side of it alone. */
export function wrongOffset(here: Here, changes: Step[], now = Date.now()): No | undefined {
  const turned = (one: Payment | null) => (one?.turns ? here.one('payment', one.turns)?.offset : undefined), pays = changes.filter((one) => one.of === 'payment' && !!((one.now as Payment | null)?.offset ?? turned(one.now as Payment | null))).map((one) => one.now as Payment), bills = changes.filter((one) => one.of === 'bill' && !!((one.was as Bill | null)?.offset ?? (one.now as Bill | null)?.offset)), steps = changes.filter((one) => one.of === 'offset')
  const old = changes.flatMap(({ of, item, was, now }): OldPay[] => { if (of !== 'openingDebt') return []; const had = (was as OpeningDebt | null)?.paid ?? []; return ((now as OpeningDebt | null)?.paid ?? []).filter((pay) => !had.some((one) => one.id === pay.id) && !!(pay.offset ?? had.find((one) => one.id === pay.turns)?.offset)).map((pay) => ({ debt: item, pay })) })
  if (!pays.length && !old.length && !bills.length && !steps.length) return
  if (steps.length > 1) return { why: 'mixed' }
  const [step] = steps, was = step?.was as Offset | null | undefined, is = step?.now as Offset | null | undefined
  if (!step || !is) return { why: 'mixed' }
  if (!was) return is.state !== 'asks' || is.did || pays.length || old.length || bills.length || is.steps.length !== 1 || is.steps[0]!.to !== 'asks' ? { why: 'state' } : !Number.isSafeInteger(is.cents) || is.cents <= 0 ? { why: 'empty' } : !is.why.trim() ? { why: 'why' } : buyerOf(here, is.row)?.seller !== is.seller ? { why: 'seller' } : here.all('offset').some((one) => one.row === is.row && waiting(one)) ? { why: 'waits' } : is.cents > mostOf(is.was) ? { why: 'over' } : !answerersOf(here, is).length ? { why: 'alone' } : movedOn(here, is, dayKey(now))
  const last = is.steps.at(-1)!
  if (!NEXT[was.state].includes(is.state) || is.steps.length !== was.steps.length + 1 || !same(is.steps.slice(0, -1), was.steps) || last.to !== is.state || (['row', 'seller', 'who', 'cents', 'currency', 'was', 'number', 'by', 'at', 'why'] as const).some((key) => !same(was[key], is[key]))) return { why: 'state' }
  const ownBack = mayTakeBack(here, last.by, was) && is.state === (was.state === 'undo' ? 'done' : 'no')
  if (is.state !== 'undo' && !ownBack && !mayAnswer(here, last.by, was)) return { why: asked(here, last.by, was) ? 'self' : 'nobody' }
  if (is.state === 'done' && was.state === 'asks') {
    const moved = movedOn(here, was, dayKey(now)); if (moved) return moved
    const bill = bills[0]?.now as Bill | undefined, ours = new Map(buysOf(here, was.seller, was.currency, dayKey(now)).map(({ buy, owes }) => [buy.id, owes])), theirs = new Map<string, number>()
    if (pays.some((one) => one.offset !== was.id || one.dir !== 'in' || one.turns || one.currency !== was.currency || (potFor(here, one)?.order?.row ?? potFor(here, one)?.bills[0]?.row) !== was.row)) return { why: 'mixed' }
    for (const one of pays) { const key = one.order ?? one.bill!; theirs.set(key, (theirs.get(key) ?? 0) + one.amount) }
    if (old.some(({ pay }) => pay.offset !== was.id || !!pay.turns || pay.way !== 'other')) return { why: 'mixed' }
    for (const { debt, pay } of old) theirs.set(debt, (theirs.get(debt) ?? 0) + pay.amount)
    const owed = new Map(piecesOf(here, was.row, was.currency, dayKey(now)).map((one) => [one.pot.order?.id ?? one.id, one]))
    if ([...theirs].some(([key, sum]) => sum > (owed.get(key)?.pot.owes ?? 0)) || [...theirs.values()].reduce((n, sum) => n + sum, 0) !== was.cents) return { why: 'mixed' }
    if (!bill || bills.length !== 1 || bills[0]!.was || bill.offset !== was.id || bill.way !== 'out' || bill.state !== 'paid' || bill.currency !== was.currency || billSum(bill).all !== was.cents || bill.lines.some((line) => !line.buy || line.price * line.count > (ours.get(line.buy) ?? 0)) || new Set(bill.lines.map((line) => line.buy)).size < bill.lines.length) return { why: 'mixed' }
    return same(is.did, didOf(pays, old, bill)) ? undefined : { why: 'mixed' }
  }
  if (!same(is.did, was.did)) return { why: 'state' }
  if (is.state === 'back') { const bill = bills[0]?.now as Bill | undefined; return bills.length === 1 && bill?.id === was.did!.bill && bill.state === 'void' && same(pays.map((one) => one.turns).sort(), [...was.did!.pays].sort()) && old.every(({ pay }) => pay.offset === was.id && pay.way === 'other') && same(old.map(({ pay }) => pay.turns).sort(), (was.did!.old ?? []).map((one) => one.pay).sort()) ? undefined : { why: 'mixed' } }
  return pays.length || old.length || bills.length ? { why: 'mixed' } : undefined
}
export const TOUCHES = new Set<Kind>(['offset', 'payment', 'bill', 'openingDebt'])
const SAYS: Record<Exclude<No['why'], 'moved'>, [en: string, vi: string]> = {
  gone: ['It is not here any more.', 'Không còn nữa.'], over: ['It cannot be more than the smaller of the two debts.', 'Không được vượt khoản nợ nhỏ hơn trong hai bên.'], empty: ['Say how much.', 'Hãy ghi số tiền.'], why: ['Say why.', 'Hãy ghi lý do.'], waits: ['One is waiting for an answer already. Answer that one first.', 'Đang có một đề nghị chờ duyệt. Hãy trả lời đề nghị đó trước.'],
  alone: ['Somebody else has to agree to a set-off, and there is nobody yet who could. Make somebody a deputy or an owner under People, then propose it again. Two logins with the same email or phone count as one person.', 'Cấn trừ cần một người khác duyệt, và hiện chưa có ai duyệt được. Hãy thêm một phó hoặc một chủ khác trong mục Mọi người rồi đề nghị lại. Hai tài khoản có cùng email hoặc số điện thoại được tính là một người.'],
  self: ['Somebody else has to agree to it, not whoever asked.', 'Người khác phải duyệt, không phải người đề nghị.'], nobody: ['That is not yours to agree to.', 'Bạn không phải người duyệt việc này.'], state: ['This one is answered already.', 'Đề nghị này đã được trả lời.'], seller: ['That is not the supplier on this customer’s page.', 'Đây không phải nhà cung cấp ghi ở khách hàng này.'], mixed: ['Both sides are written together, or neither.', 'Hai bên phải ghi cùng lúc, hoặc không bên nào.'],
}
export function offsetSays(no: No, lang: Lang): string {
  if (no.why !== 'moved') return SAYS[no.why][lang === 'vi' ? 1 : 0]
  const say = (cents: number) => money(cents / 10 ** minorDigits(no.currency), no.currency), at = `${say(no.was.theirs)} → ${say(no.now.theirs)}`, us = `${say(no.was.ours)} → ${say(no.now.ours)}`
  return lang === 'vi' ? `Số nợ đã đổi từ lúc đề nghị: họ nợ ${at}, mình nợ ${us}. Hãy từ chối rồi đề nghị lại.` : `The debts moved since it was proposed: they owe ${at}, we owe ${us}. Say no to this one and propose it again.`
}
