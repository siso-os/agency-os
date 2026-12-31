// origin: a partner's rules, taken over and set on the box. What the books refuse, whichever door it comes through: the page, the server, an agent. Nothing of
// a closed month changes; nobody agrees to what they asked for; and money that is moved leaves one place of ours and arrives in another.
import type { Account, Asset, Batch, Bill, Budget, Buy, Change, Closing, Cost, Drawer, House, Kind, Kinds, Lang, Odd, Order, Payment, Prepaid, SaleCheck, SalesPlan, Transfer, Trip } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { wrongJournal } from '../books/journal.ts'
import { billSum } from '../money/sums.ts'
import { isOwner, type World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { beganAs } from './costs.ts'
import { closedUntil, lastClosed } from './closed.ts'
import { type BankStop, bankStop, nextToClose, printOf } from './closing.ts'
import { CASH } from './moves.ts'
import { checkSaleEvent, saleCheckId } from './sale-checks.ts'
import { piecesOf } from './statement.ts'

/** What each thing says on which day. Only what the books read of it: a note may change when the month is long closed. */
const TELLS: { [K in Kind]?: (one: never) => { day: string; says: unknown }[] } = {
  bill: (one: Bill) => (one.state === 'draft' || one.state === 'void' ? [] : [...(one.way === 'in' && !one.heap ? [{ day: one.sent, says: ['sold', billSum(one).all, one.order] }] : []), ...(one.state === 'paid' ? [{ day: one.paid ?? one.sent, says: ['paid', billSum(one).all, one.heap, one.cash, one.turns] }] : [])]),
  payment: (one: Payment) => [{ day: one.on ?? dayKey(one.at), says: [one.dir, one.amount, one.round, one.way] }],
  order: (one: Order) => (one.state !== 'over' ? [] : [{ day: dayKey([...one.steps].reverse().find((each) => each.to === 'over')?.at ?? one.at), says: ['sold', one.lines, one.off, one.taxIn] }, ...(one.back ?? []).map((back) => ({ day: dayKey(back.at), says: back.lines }))]),
  drawer: (one: Drawer) => [...one.moves.map((move) => ({ day: dayKey(move.at), says: [move.id, move.dir, move.amount, move.to] })), ...(one.closed ? [{ day: dayKey(one.closed.at), says: [one.closed.count, one.closed.expected] }] : [])],
  buy: (one: Buy) => (one.state !== 'in' ? [] : [{ day: one.day, says: [one.lines.map((line) => [line.id, line.count, line.price, line.percent, line.off]), one.off, one.extra, one.tops, one.vat, one.paid] }]),
  trip: (one: Trip) => [{ day: one.on, says: [one.do, one.n, one.cents, one.batch] }],
  transfer: (one: Transfer) => [{ day: one.day, says: [one.from, one.to, one.cents] }],
  budget: (one: Budget) => (one.cents === undefined ? [] : [{ day: `${one.month}-01`, says: one.cents }]),
  // How long it lasts says what every month of it cost.
  asset: (one: Asset) => [{ day: one.day, says: [one.cents, one.months, one.bill] }, ...(one.gone ? [{ day: one.gone.day, says: [one.gone.cents, one.gone.bill] }] : [])],
  // Paid-ahead costs spread over months: closed months keep their schedule and write-offs.
  prepaid: (one: Prepaid) => [{ day: one.day, says: [one.cents, one.months, one.cost, one.bill, one.openingAllocated] }, ...(one.writtenOff ? [{ day: one.writtenOff.day, says: [one.writtenOff.borneBy, one.writtenOff.remaining] }] : [])],
  // Nobody plans what has been. Gap reasons may still be added after a month is closed.
  plan: (one: SalesPlan) => (/^\d{4}-\d{2}$/.test(one.month) ? [{ day: `${one.month}-01`, says: [one.cents, one.n, one.cogsBps] }] : []),
  // Whatever stands from a closed day on would sort that day anew.
  cost: (one: Cost) => one.steps.map((step) => ({ day: step.from, says: [step.under, step.aside] })),
  make: (one: Kinds['make']) => (one.state !== 'done' ? [] : [{ day: dayKey([...one.steps].reverse().find((step) => step.to === 'done')?.at ?? one.at), says: [one.row, one.done, one.labour, one.cost, one.batch, one.parts] }]),
  batch: (one: Batch) => [{ day: one.came, says: [one.row, one.cents, one.total, one.first] }],
  account: (one: Account) => (one.opens ? [{ day: one.opens.on, says: [one.opens.cents, one.currency] }] : []),
  house: (one: House) => [{ day: '0000-00-00', says: one.currency }, ...(one.book ? [{ day: one.book.on, says: [one.book.cash, one.book.bank] }] : [])],
}
export type Stop = BankStop | 'closed' | 'counted' | 'own' | 'owner' | 'turn' | 'print' | 'why' | 'last' | 'move' | 'book'

function wrongClosing(held: World, { item, by, was: had, now: next, at }: Change, today: string): Stop | undefined {
  const was = had as Closing | null, now = next as Closing | null, last = now?.steps.at(-1), me = held.one('person', by)
  if (!now || !last) return 'turn'
  if (was && same(was, now)) return undefined
  if (last.by !== by || now.steps.length !== (was?.steps.length ?? 0) + 1 || !same(now.steps.slice(0, -1), was?.steps ?? []) || now.id !== item) return 'turn'
  if (now.state === 'asked') return was?.state === 'asked' || was?.state === 'closed' || last.to !== 'asked' || now.by !== by || nextToClose(held, today) !== item ? 'turn' : stands(held, item, now.print)
  if (now.by !== was?.by || now.print !== was.print || !same(now.sums, was.sums) || at < 0) return 'turn'
  if (now.state === 'closed') return was.state !== 'asked' || last.to !== 'closed' ? 'turn' : was.by === by || me?.agent ? 'own' : stands(held, item, now.print)
  if (was.state === 'asked') return last.to === 'back' ? undefined : 'turn'
  return was.state !== 'closed' || last.to !== 'open' ? 'turn' : !isOwner(me) ? 'owner' : !last.why?.trim() ? 'why' : lastClosed(held) !== item ? 'last' : undefined
}
/** The month still says what was looked at. */
const stands = (held: World, month: string, print: string): Stop | undefined => bankStop(held, month) ?? (printOf(piecesOf(held), month, lastClosed(held)).print === print ? undefined : 'print')
function wrongBudget(held: World, { by, was: had, now: next }: Change): Stop | undefined {
  const was = had as Budget | null, now = next as Budget | null, owner = isOwner(held.one('person', by)); if (!now) return 'turn'
  const steps = was?.steps ?? []; if (!same(now.steps.slice(0, steps.length), steps)) return 'turn'
  if (was?.cents !== now.cents) { if (!owner) return 'owner'; if (was?.asks && now.steps.at(-1)?.at === was.asks.at && was.asks.by === by) return 'own'; if (now.steps.at(-1)?.yes?.by !== by || now.steps.at(-1)?.cents !== now.cents) return 'turn' }
  if (now.asks && !same(now.asks, was?.asks) && now.asks.by !== by) return 'turn'
  return was?.asks && !now.asks && now.steps.length === steps.length ? 'turn' : now.steps.slice(steps.length).some((one) => one.no) && !owner ? 'owner' : undefined
}
function wrongPlan(held: World, { by, was: had, now: next }: Change): Stop | undefined {
  const was = had as SalesPlan | null, now = next as SalesPlan | null, owner = isOwner(held.one('person', by))
  if (!now) return owner ? undefined : 'owner'
  if (now.cogsBps !== undefined && (now.channel || !Number.isSafeInteger(now.cogsBps) || now.cogsBps < 0 || now.cogsBps > 20_000)) return 'turn'
  // Gap reasons are append-only: past entries stay intact.
  for (const [key, prev] of Object.entries(was?.reasons ?? {})) {
    const cur = now.reasons?.[key] ?? []
    if (cur.length < prev.length || !same(cur.slice(0, prev.length), prev)) return 'turn'
  }
  const steps = was?.steps ?? [], nextSteps = now.steps ?? []
  if (nextSteps.length < steps.length || !same(nextSteps.slice(0, steps.length), steps)) return 'turn'
  const changedValue = (was?.cents ?? 0) !== now.cents || was?.cogsBps !== now.cogsBps
  if (changedValue) {
    if (!owner) return 'owner'
    if (was?.asks && nextSteps.at(-1)?.at === was.asks.at && was.asks.by === by) return 'own'
  }
  if (now.asks && !same(now.asks, was?.asks) && now.asks.by !== by) return 'turn'
  if (now.asks?.cogsBps !== undefined && (now.channel || !Number.isSafeInteger(now.asks.cogsBps) || now.asks.cogsBps < 0 || now.asks.cogsBps > 20_000)) return 'turn'
  const added = nextSteps.slice(steps.length)
  if (added.some((one) => one.no)) {
    if (!owner) return 'owner'
    if (added.some((one) => one.no && !one.no.why.trim())) return 'why'
  }
  return undefined
}
function wrongSaleCheck(held: World, { item, by, was: had, now: next }: Change): Stop | undefined {
  const was = had as SaleCheck | null, now = next as SaleCheck | null
  if (!now || now.id !== item || now.id !== saleCheckId(now.of, now.sale)) return 'turn'
  const prev = was?.events ?? []
  if (now.events.length !== prev.length + 1 || !same(now.events.slice(0, prev.length), prev)) return 'turn'
  const ev = now.events.at(-1)!
  if (ev.by !== by) return 'turn'
  const err = checkSaleEvent(held, now.of, now.sale, prev, ev)
  if (!err) return undefined
  return err === 'role' ? 'owner' : err === 'why' ? 'why' : 'turn'
}
function wrongPrepaid(held: World, { by, was: had, now: next }: Change): Stop | undefined {
  const was = had as Prepaid | null, now = next as Prepaid | null, owner = isOwner(held.one('person', by))
  if (!now) return owner ? undefined : 'owner'
  if (was?.writtenOff && !same(was.writtenOff, now.writtenOff)) return 'turn'
  const steps = was?.steps ?? [], nextSteps = now.steps ?? []
  if (nextSteps.length < steps.length || !same(nextSteps.slice(0, steps.length), steps)) return 'turn'
  if (now.asks && !same(now.asks, was?.asks) && now.asks.by !== by) return 'turn'
  if (!was?.writtenOff && now.writtenOff) {
    if (!owner) return 'owner'
    const ask = was?.asks, write = now.writtenOff
    if (!ask || now.asks || write.proposedBy !== ask.by || write.day !== ask.day || write.remaining !== ask.remaining || write.borneBy !== ask.borneBy || write.reason !== ask.reason) return 'turn'
    if (write.approvedBy !== by || (ask.by === by && held.one('house', 'house')?.ledger?.separateWriteOffApproval)) return 'own'
  }
  const added = nextSteps.slice(steps.length)
  if (added.some((s) => s.no)) {
    if (!owner) return 'owner'
    if (added.some((s) => s.no && !s.no.why.trim())) return 'why'
  }
  return undefined
}
function wrongTransfer(held: World, { now: next, was }: Change): Stop | undefined {
  const now = next as Transfer | null, place = (id: string) => id === CASH || !!held.one('account', id)
  if (!now || was) return was && now && same(was, now) ? undefined : 'move'
  if (!Number.isSafeInteger(now.cents) || now.cents <= 0 || now.from === now.to || !place(now.from) || !place(now.to) || now.currency !== held.one('house', 'house')?.currency) return 'move'
  if (!now.turns) return undefined
  const first = held.one('transfer', now.turns)
  return !first || first.turns || first.from !== now.to || first.to !== now.from || first.cents !== now.cents || held.all('transfer').some((one) => one.turns === now.turns) ? 'move' : undefined
}
/** Cash that is in no till, on the day it moved: what the safe is counted against (`cash/boxes.ts`). What was said to be paid and taken back since still stands on its day. */
const CASHED: { [K in Kind]?: (one: never) => { day: string; says: unknown }[] } = {
  bill: (one: Bill) => (one.cash ? [...(one.state === 'paid' ? [one.paid ?? one.sent] : []), ...(one.undone ?? []).map((each) => each.paid)].map((day) => ({ day, says: billSum(one).all })) : []),
  payment: (one: Payment) => (one.way === 'cash' && !one.drawer ? [{ day: one.on ?? dayKey(one.at), says: [one.dir, one.amount, one.round] }] : []),
  buy: (one: Buy) => (one.state === 'in' && one.paid?.way === 'cash' ? [{ day: one.day, says: one.paid.cents }] : []),
  transfer: (one: Transfer) => (one.from === CASH || one.to === CASH ? [{ day: one.day, says: [one.from, one.to, one.cents] }] : []),
}
/** The safe was counted: nothing is written on that day or before it any more. The day itself stays open until it is over. A bill that only turns out to have been paid in cash is put right where it stands. */
function onCounted(held: World, { of, was, now }: Change, today: string): boolean {
  const on = held.one('house', 'house')?.safe?.on, cashed = CASHED[of] as ((item: unknown) => { day: string; says: unknown }[]) | undefined; if (!on || !cashed) return false
  if (of === 'bill' && was && now && (was as Bill).state === 'paid' && !!(was as Bill).cash !== !!(now as Bill).cash) return false
  const there = (item: unknown) => (item ? cashed(item).filter(({ day }) => day <= on && day !== today).map((each) => JSON.stringify(each)).sort().join() : '')
  return there(was) !== there(now)
}
export function wrongBook(held: World, changes: Change[], today = dayKey(Date.now())): Stop | undefined {
  const until = closedUntil(held)
  for (const one of changes) {
    const tells = TELLS[one.of] as ((item: unknown) => { day: string; says: unknown }[]) | undefined
    if (until && tells && one.of !== 'closing') {
      const shut = (item: unknown) => (item ? tells(item).filter(({ day }) => day <= until).map((each) => JSON.stringify(each)).sort().join() : '')
      // The first word on one of ours is said to what it was until then.
      const began = one.of === 'cost' && !one.was ? beganAs(one.item) : undefined
      if (shut(began ? { steps: [began] } : one.was) !== shut(one.now)) return 'closed'
    }
    if (one.of === 'closing' && ['asked', 'closed'].includes((one.now as Closing | null)?.state ?? '')) {
      // A request or approval must describe the saved books, never a simultaneous change to their inputs.
      if (changes.some(change => ['entry', 'account', 'statement', 'payment', 'bill', 'transfer', 'drawer'].includes(change.of))) return 'print'
      if (changes.some(change => change.of === 'odd' && (change.now as Odd | null)?.day.startsWith(one.item))) return 'odds'
    }
    if (onCounted(held, one, today)) return 'counted'
    const stop = one.of === 'closing' ? wrongClosing(held, one, today) : one.of === 'budget' ? wrongBudget(held, one) : one.of === 'plan' ? wrongPlan(held, one) : one.of === 'saleCheck' ? wrongSaleCheck(held, one) : one.of === 'prepaid' ? wrongPrepaid(held, one) : one.of === 'transfer' ? wrongTransfer(held, one) : undefined
    if (stop) return stop
  }
  return wrongJournal(held, changes, today) ? 'book' : undefined
}
const SAYS: Record<Lang, Record<Stop, string>> = {
  en: { lines: 'Match all statement lines through month-end before closing.', balance: 'The bank balance differs from the books. Check this account before closing.', odds: 'An owner must review the matching exceptions for this month before closing it.', closed: 'That month is closed. Write it on a day after {d}, or let an owner open the month again.', counted: 'The safe was counted on {c}. Write it on a later day.', own: 'Somebody else has to agree: you asked for it.', owner: 'Only an owner can do that.', turn: 'Another month comes first, or somebody was faster. Look again.', print: 'Something in this month has changed since it was asked. Ask again, so that both of you see the same.', why: 'Say why.', last: 'Open the last closed month first.', move: 'Money is moved from one place of yours to another, once and for the same amount.', book: 'The journal writes itself from your papers. Put the paper right, and the difference is written.' },
  vi: { lines: 'Hãy đối soát mọi dòng sao kê đến cuối tháng trước khi khoá sổ.', balance: 'Số dư ngân hàng lệch với sổ sách. Hãy kiểm tra tài khoản này trước khi khoá sổ.', odds: 'Chủ phải xem lại các ngoại lệ đối soát trong tháng này trước khi khoá sổ.', closed: 'Tháng đó đã khoá sổ. Hãy ghi vào ngày sau {d}, hoặc nhờ chủ mở lại tháng.', counted: 'Két sắt đã đếm ngày {c}. Hãy ghi vào ngày sau đó.', own: 'Phải có người khác duyệt: bạn là người đề nghị.', owner: 'Chỉ chủ mới làm được việc này.', turn: 'Tháng khác phải khoá trước, hoặc có người vừa làm rồi. Hãy xem lại.', print: 'Số liệu trong tháng đã thay đổi sau khi đề nghị. Hãy đề nghị lại để cả hai cùng xem một số.', why: 'Hãy ghi lý do.', last: 'Hãy mở tháng khoá gần nhất trước.', move: 'Chuyển tiền là từ nơi này sang nơi khác của bạn, một lần và cùng một số tiền.', book: 'Sổ nhật ký tự ghi từ chứng từ. Hãy sửa chứng từ, phần chênh lệch sẽ tự ghi.' },
}
export const bookSays = (stop: Stop, held: Pick<World, 'all' | 'one'>): string => {
  const house = held.one('house', 'house'), lang = house?.lang ?? 'en', says = (day: string | undefined) => (day ? new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${day}T12:00`)) : '')
  return SAYS[lang][stop].replace('{d}', says(closedUntil(held))).replace('{c}', says(house?.safe?.on))
}
