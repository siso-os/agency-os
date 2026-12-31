// origin: siso build. What every source asks before money is written, whatever it came from (a page, a till that was offline, an agent, a line of the bank): an
// invoice says where to pay, what was paid stays unless it is taken back with a reason, a changed account was seen by a second person, a key is used once.
import type { Bill, Buy, Change, Deed, Entry, Kept, Kind, Kinds, Lang, Payee, Payment, Transfer } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { byHand } from '../cash/book.ts'
import { billSum } from '../money/sums.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'
import type { Box } from '../base/box.ts'
import { billKnown } from './known.ts'
import { papersOf, wrongPapers, type Holds } from './papers.ts'
import { payeeOf, unseen, wrongPayee, type PayeeStop } from './payee.ts'
import { knows } from './reasons.ts'
import { marked } from '../money/moved.ts'

export type Stop = 'gone' | 'undone' | 'reason' | 'payto' | 'short' | 'unknown' | 'unseen' | 'paper' | 'keyed' | `payee_${PayeeStop}`
const SAYS: Record<Stop, [en: string, vi: string]> = {
  gone: ['What was sent or paid stays in the book. Cancel it, or take it back.', 'Chứng từ đã gửi hoặc đã trả thì được giữ lại. Hãy huỷ hoặc ghi ngược lại.'],
  undone: ['It was paid. Take that back with a reason, and both stay to be read.', 'Khoản này đã trả. Hãy ghi ngược lại kèm lý do, cả hai vẫn được giữ.'],
  reason: ['Pick why it is turned back.', 'Hãy chọn lý do ghi ngược lại.'],
  payto: ['This invoice does not say where to pay yet. Write down your account first, then it can go out.', 'Hoá đơn chưa có số tài khoản nhận tiền. Hãy ghi số tài khoản của bạn trước rồi gửi.'],
  short: ['What was paid for it does not come to the whole sum yet. Write down the rest as a payment.', 'Số đã nhận chưa đủ tổng hoá đơn. Hãy ghi phần còn lại là một khoản thanh toán.'],
  unknown: ['Part of it has no price yet, so nobody knows what to pay.', 'Có phần chưa có giá nên chưa biết phải trả bao nhiêu.'],
  unseen: ['Their account number was changed, and nobody else has looked at it yet. A second person says that it is right first.', 'Số tài khoản của họ vừa đổi và chưa có người thứ hai kiểm tra. Hãy nhờ một người khác xác nhận trước.'],
  paper: ['A receipt stays where it was put. Only whoever added it can take it off, within the hour.', 'Chứng từ đã thêm thì giữ nguyên. Chỉ người thêm mới gỡ được, trong vòng một giờ.'],
  keyed: ['That is written down already. Take the first one back before you write it again.', 'Khoản này đã được ghi. Hãy ghi ngược khoản đầu trước khi ghi lại.'],
  payee_kept: ['An account money went to stays there to be read. Add the new one after it.', 'Số tài khoản cũ được giữ lại để xem. Hãy thêm số mới.'],
  payee_agent: ['Only a person can change where money goes.', 'Chỉ con người mới đổi được nơi nhận tiền.'],
  payee_number: ['That is not an account number, or it is the one that is there.', 'Số tài khoản không đúng, hoặc trùng số đang dùng.'],
  payee_self: ['Somebody else has to look at it, not whoever changed it.', 'Phải là người khác kiểm tra, không phải người vừa đổi.'],
  payee_tell: ['Every owner has to hear of a changed account.', 'Mọi chủ phải được báo khi số tài khoản đổi.'],
}
export const proofSays = (stop: Stop, lang: Lang) => SAYS[stop][lang === 'vi' ? 1 : 0]

type Step = readonly Pick<Change, 'of' | 'item' | 'was' | 'now' | 'by'>[]
/** Things as they stand once the step is written. */
function after(held: World, step: Step): World {
  const laid = new Map<string, Kinds[Kind] | null>(step.map((one) => [`${one.of}/${one.item}`, one.now])), kinds = new Set(step.map((one) => one.of))
  return {
    all: ((of: Kind) => (kinds.has(of) ? [...held.all(of).filter((one) => !laid.has(`${of}/${one.id}`)), ...[...laid].flatMap(([key, one]) => (one && key.startsWith(`${of}/`) ? [one] : []))] : held.all(of))) as World['all'],
    one: ((of: Kind, id: string) => { const key = `${of}/${id}`; return laid.has(key) ? laid.get(key) ?? undefined : held.one(of, id) }) as World['one'],
  }
}
/** Did they ask for this, word for word, in a request that this step says yes to? Then the reason has their name on it, not that of whoever says yes. Read from what is held: a request is not taken from the step. */
const askedFor = (held: World, step: Step, bill: Bill, who: string): boolean => step.some((one) => {
  const deed = one.of === 'deed' && (one.now as Deed | null)?.state === 'done' ? held.one('deed', one.item) : undefined
  return deed?.state === 'asks' && deed.by === who && deed.changes.some((each) => each.of === 'bill' && each.item === bill.id && same((each.now as Bill | null)?.undone, bill.undone))
})
/** A bill is not paid after all: said so on the bill, by a payment that is turned back, by a line of the bank that was taken off it, or as a deed that is taken back whole. */
function saidWhy(held: World, step: Step, was: Bill, now: Bill, by: string): boolean {
  const had = was.undone?.length ?? 0, fresh = now.undone?.[had]
  if (fresh) return now.undone!.length === had + 1 && (fresh.by === by || askedFor(held, step, now, fresh.by)) && !!fresh.why.trim() && knows(held.one('house', 'house'), fresh.reason)
  return step.some((one) => (one.of === 'payment' ? !one.was && !!(one.now as Payment | null)?.turns : one.of === 'entry' ? !!(one.was as Entry | null)?.did?.acts.some((act) => act.do === 'bill' && act.id === was.id) && !(one.now as Entry | null)?.did : one.of === 'deed' && (one.now as Deed | null)?.state === 'back' && !!(one.now as Deed).changes.some((each) => each.item === was.id)))
}
function wrongBill(held: World, next: World, step: Step, was: Bill | null, now: Bill | null, by: string): Stop | undefined {
  if (!now) return was && was.state !== 'draft' ? 'gone' : undefined
  if (!same((now.undone ?? []).slice(0, was?.undone?.length ?? 0), was?.undone ?? [])) return 'undone'
  if (was?.state === 'paid' && now.state !== 'paid' && !saidWhy(held, step, was, now, by)) return 'undone'
  const out = (one: Bill | null) => !!one && one.state !== 'draft' && one.state !== 'void', pays = now.state === 'paid' && was?.state !== 'paid'
  if (now.way === 'in' && !now.heap && !out(was) && out(now) && was?.state !== 'void' && !next.one('house', 'house')?.payto) return 'payto'
  if (pays && billKnown(now).missing) return 'unknown'
  if (pays && now.way === 'in' && !now.heap) { const pot = tillOf(next).bill(now), came = standingIn(pot.entries).reduce((n, one) => (one.dir === 'in' ? n + one.amount : n), 0); if (came > 0 && came < Math.min(billSum(now).all, pot.worth)) return 'short' }
  if (now.way === 'out' && !now.cash && !marked(now) && !byHand(now) && (pays || (now.yes && !same(was?.yes, now.yes))) && unseen(held, payeeOf('bill', now))) return 'unseen'
  return undefined
}
/** Is this line of the bank written down already, and not taken back since? */
function isKeyed(held: World & Partial<Pick<Box, 'linked'>>, one: Payment | Transfer | Bill): boolean {
  const stands = (each: Bill) => each.state !== 'void', moved = held.all('transfer')
  const other = (each: Payment | Transfer | Bill) => each.key === one.key && each.id !== one.id && !each.turns
  // Kept on the disk: only what has this key is read, and whether one was turned back is asked of that one.
  const paid = held.linked?.('payment', 'key', one.key!), billed = held.linked?.('bill', 'key', one.key!)
  if (paid && billed) return [...paid, ...moved, ...billed.filter(stands)].some((each) => other(each) && !held.linked!('payment', 'turns', each.id)!.length && !held.linked!('bill', 'turns', each.id)!.some(stands) && !moved.some((back) => back.turns === each.id))
  const all = [...held.all('payment'), ...moved, ...held.all('bill').filter(stands)], turned = new Set(all.flatMap((each) => each.turns ?? []))
  return all.some((each) => other(each) && !turned.has(each.id))
}
/** Why these edits may not be written; nothing when they may. */
export function wrongProof(held: World, step: Step, at = Date.now()): Stop | undefined {
  const next = after(held, step), house = next.one('house', 'house')
  for (const { of, was, now, by } of step) {
    // A receipt is not thrown away, hidden or moved while the thing it shows has it.
    if (of === 'file' && (was as Kept | null)?.of) { const file = was as Kept, [on, id] = file.of!.split('/') as [Holds, string], left = now as Kept | null; if ((!left || left.bin || left.of !== file.of) && papersOf(next, { of: on, id }).some((one) => one.id === file.id)) return 'paper' }
    if (of === 'bill' || of === 'payment' || of === 'buy') { const had = (was as Bill | null)?.papers, has = (now as Bill | null)?.papers; if (now && !same(had, has) && wrongPapers(had, has, by, at)) return 'paper' }
    if (of === 'bill') { const stop = wrongBill(held, next, step, was as Bill | null, now as Bill | null, by); if (stop) return stop }
    if (of === 'payee') { const stop = wrongPayee(held, was as Payee | null, now as Payee | null, by, step); if (stop) return `payee_${stop}` }
    if (of === 'buy') { const one = now as Buy | null; if (one?.state === 'in' && (was as Buy | null)?.state !== 'in' && one.paid?.cents && one.paid.way !== 'cash' && unseen(held, payeeOf('buy', one))) return 'unseen' }
    if (was || !now || (of !== 'payment' && of !== 'transfer' && of !== 'bill')) continue
    const one = now as Payment | Transfer | Bill
    if (one.turns && !knows(house, one.reason)) return 'reason'
    if (one.key && !one.turns && isKeyed(held, one)) return 'keyed'
  }
  return undefined
}
