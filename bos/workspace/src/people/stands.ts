// origin: siso build. What stays as it is once a thing has got so far, and what nobody but the server writes on it, whoever asks and over whichever door: a
// page that hides a button keeps nothing. One table of each. `people/refused.ts` reads the first for every source, `server/sight.ts` the second; a new
// field that must not change goes here and nowhere else. Pure.
import { same } from '../base/merge.ts'
import type { Bill, Buyer, Change, Kind, Lang, Order, Row } from '../base/model.ts'
import { heldAhead } from '../trade/terms.ts'
import type { World } from '../base/line.ts'

type Here = Pick<World, 'all' | 'one'>
type Step = Pick<Change, 'of' | 'item' | 'was' | 'now'>
type Paper = Bill & Order
const SAYS = {
  paper: ['It stays as it was sent. Make a copy, change that, and cancel this one.', 'Đã gửi thì giữ nguyên. Hãy sao chép, sửa bản sao rồi huỷ bản này.'],
  whose: ['Whose it is stays once it went out or was confirmed. Cancel it and write a new one.', 'Đã gửi hoặc đã xác nhận thì không đổi khách nữa. Hãy huỷ rồi lập phiếu mới.'],
  fixed: ['When it was made, where it was sold and in which money stays as it was written down.', 'Ngày tạo, nơi bán và loại tiền giữ nguyên như đã ghi.'],
  saw: ['They sent it in with the prices they saw. Those stay.', 'Khách đã gửi đơn với giá họ thấy. Giá đó giữ nguyên.'],
  paid: ['It was paid. Take the payment back first.', 'Phiếu này đã trả tiền. Hãy ghi hoàn tiền trước.'],
} as const
export interface Stand { of: 'bill' | 'order'; keys: readonly (keyof Paper)[]; /** Said of the thing as it is kept, before the edit. */ from: (was: Paper) => boolean; say: keyof typeof SAYS
  /** What of it has to stay, where that is not all of it. */ read?: (one: Paper) => unknown; /** An empty place may be filled, and two pages that become one, or two again, take it along. */ along?: true
  /** Undo of sending it, a moment later, makes it a draft again with what the draft said. */ undo?: true; /** Nor can it be thrown away or be a draft again. */ stays?: true }
const out = (one: Paper) => one.state !== 'draft'
const BUYER_FIELDS = new Set<keyof Paper>(['who', 'address', 'email'])
/** An audited post-issue buyer-details fix on a sales invoice (`bill.buyerFixes` appended with a reason). */
const hasBuyerFix = (had: Paper, has: Paper): boolean => {
  const prevBill = had as Bill, nextBill = has as Bill
  if (prevBill.way !== 'in' || prevBill.state === 'void' || nextBill.state === 'void') return false
  const prev = prevBill.buyerFixes ?? [], next = nextBill.buyerFixes ?? []
  return next.length === prev.length + 1 && same(next.slice(0, prev.length), prev) && Boolean(next.at(-1)?.why?.trim())
}
/** What a bill says is not everything about it: whose row it belongs to stands on a line of its own. */
export const STANDS: readonly Stand[] = [
  { of: 'bill', keys: ['off', 'taxIn', 'order', 'ours', 'way', 'number', 'who', 'address', 'email', 'lines', 'tax', 'currency', 'sent', 'due', 'note', 'run'], from: out, say: 'paper', undo: true },
  { of: 'bill', keys: ['offset', 'shares'], from: out, say: 'paper' },
  { of: 'bill', keys: ['row'], from: out, say: 'whose', along: true },
  { of: 'bill', keys: ['shares'], from: (one) => !!one.shares && (one.state as string) === 'paid', say: 'paid', stays: true },
  { of: 'order', keys: ['at'], from: () => true, say: 'fixed' },
  { of: 'order', keys: ['market'], from: () => true, say: 'fixed', read: (one) => one.market && [one.market.at, one.market.id] },
  { of: 'order', keys: ['currency'], from: out, say: 'fixed' },
  { of: 'order', keys: ['row'], from: (one) => out(one) || !!one.saw, say: 'whose', along: true },
  { of: 'order', keys: ['from', 'taxIn', 'currency'], from: (one) => !!one.saw, say: 'saw' },
]
/** Do these edits put the one page into the other, or split it off again? */
const goAlong = (changes: Step[], from: string | undefined, to: string | undefined) => !from || (!!to && changes.some(({ of, item, was, now }) => of === 'row' && ((item === from && !!(now as Row | null)?.bin && (now as Row).joined?.to === to) || (item === to && (was as Row | null)?.joined?.to === from && !!now && !(now as Row).joined))))
/** Why these edits may not be written, as far as something stays that they change. */
export function moves(here: Here, changes: Step[]): { of: Kind; item: string; key: string; say: keyof typeof SAYS } | undefined {
  for (const { of, item, was, now } of changes) {
    if (was && (of === 'bill' || of === 'order')) for (const one of STANDS) {
      const had = was as Paper, has = now as Paper | null; if (one.of !== of || !one.from(had)) continue
      if (one.stays && (!has || !out(has))) return { of, item, key: 'state', say: one.say }
      if (!has || (one.undo && !out(has))) continue
      const buyerFixed = of === 'bill' && hasBuyerFix(had, has)
      for (const key of one.keys) { const a = one.read ? one.read(had) : had[key], z = one.read ? one.read(has) : has[key]; if (!same(a, z) && !(buyerFixed && BUYER_FIELDS.has(key)) && !(one.along && goAlong(changes, a as string | undefined, z as string | undefined))) return { of, item, key, say: one.say } }
    }
    // Split off again, what came over goes back: left behind, a share that was paid would be somebody else's.
    const joined = of === 'row' && now && !(now as Row).joined ? (was as Row | null)?.joined : undefined
    for (const key of joined?.moved ?? []) { const [kind, id] = key.split('/') as [Kind, string], mine = changes.find((one) => one.of === kind && one.item === id), one = (mine ? mine.now : kind === 'bill' || kind === 'order' ? here.one(kind, id) : undefined) as Paper | null | undefined; if (one && (kind === 'bill' || kind === 'order') && out(one) && one.row === joined!.to) return { of, item, key: 'joined', say: 'whose' } }
  }
}
export const movesSays = (say: keyof typeof SAYS, lang: Lang) => SAYS[say][lang === 'vi' ? 1 : 0]

/** A sender counts from the minute it is written down until the minute another one is. What a page brings along from one it is put together with says when already. */
function senders(here: Here, was: Buyer | null, now: Buyer, at: number): Buyer {
  if (!now.sent || same(was?.sent, now.sent)) return now
  const had = new Map(was?.sent?.map((one) => [one.id, one])), sent = now.sent.map((one) => {
    const before = had.get(one.id); if (before) return one.until !== undefined && before.until === undefined ? { ...one, until: at } : one
    return here.all('buyer').some((each) => each.id !== now.id && each.sent?.some((two) => same(two, one))) ? one : { ...one, at }
  })
  return same(sent, now.sent) ? now : { ...now, sent }
}
/** What the server writes by itself on a thing somebody sends, whatever stood there. */
export const SETS: { order: (here: Here, was: Order | null, now: Order, at: number) => Order; buyer: (here: Here, was: Buyer | null, now: Buyer, at: number) => Buyer } = { order: heldAhead, buyer: senders }
