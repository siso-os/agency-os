// origin: siso build. What the form of our own prices holds: what was typed for each, the reason, and what the rules say of it. The screen beside it
// (`our-prices.tsx`) only draws. One press is one batch in the price ledger, and one press takes it back.
import { useState } from 'react'
import { formatNumber, useToast } from '@siso-blocks/bos/ui'
import { minorDigits } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { readNumber } from '../base/number.ts'
import { words } from '../base/words.ts'
import { askEach } from '../goods-prices/door.ts'
import { useMayChange, useThings } from '../goods/use.ts'
import { applyRun, costFor, reverse, type PriceRun } from '../prices/door.ts'
import { lastChange, theirRetail, weighPrices, type PriceLine } from './our-price.ts'
import { fill } from './say.ts'
import type { May } from './use.ts'
import type { Good } from './work.ts'

export const usePricesT = words({
  change: 'Change price', changeN: 'Change our price ({n})', title: 'Change our price', now: 'Now {v}', noPrice: 'No price yet', newOf: 'New price of {n}', by: 'All of them by', percent: '%', amount: 'Amount', byHint: 'For example 5 or -5', fill: 'Fill in',
  theirs: 'Take the shop price suppliers name ({n})', theirsOne: 'Take the shop price suppliers name: {v}', apart: '{n} left alone: suppliers name different shop prices.', doubt: 'This match is in doubt. Look at it before you go by the supplier.',
  why: 'Reason', whyHint: 'Why does it change?', usual: 'Changed beside supplier stock', big: 'Also change {n} that move by more than usual', bigWhy: 'Say why, then it goes too.', apply: 'Change {n} prices', applyOne: 'Change the price', cancel: 'Cancel', unread: 'That is no amount.', under: 'Lower than this product may be sold for', stays: '{n} cannot change. The reason stands on each.',
  done: '{n} prices changed', undo: 'Undo', undone: '{n} prices are back', moved: 'These prices changed in the meantime. Nothing was done.', refused: 'Nothing was changed. {why}', more: 'Show {n} more', may: 'You may not change this price.', many: 'Too many at once. Take fewer.', none: 'It has no price to change.',
}, {
  change: 'Đổi giá', changeN: 'Đổi giá bán ({n})', title: 'Đổi giá bán của mình', now: 'Đang bán {v}', noPrice: 'Chưa có giá', newOf: 'Giá mới của {n}', by: 'Tất cả thay đổi', percent: '%', amount: 'Số tiền', byHint: 'Ví dụ 5 hoặc -5', fill: 'Điền',
  theirs: 'Lấy giá bán lẻ nhà cung cấp ghi ({n})', theirsOne: 'Lấy giá bán lẻ nhà cung cấp ghi: {v}', apart: 'Để nguyên {n}: các nhà cung cấp ghi giá bán lẻ khác nhau.', doubt: 'Mã khớp này đang nghi ngờ. Xem lại trước khi theo nhà cung cấp.',
  why: 'Lý do', whyHint: 'Vì sao đổi giá?', usual: 'Đổi cạnh tồn kho nhà cung cấp', big: 'Đổi cả {n} giá thay đổi nhiều hơn thường lệ', bigWhy: 'Ghi lý do thì các giá này mới đổi.', apply: 'Đổi {n} giá', applyOne: 'Đổi giá', cancel: 'Thôi', unread: 'Đây không phải số tiền.', under: 'Thấp hơn mức được bán của sản phẩm này', stays: '{n} giá không đổi được. Lý do ghi ở từng dòng.',
  done: 'Đã đổi {n} giá', undo: 'Hoàn tác', undone: 'Đã trả lại {n} giá', moved: 'Giá vừa được đổi ở nơi khác. Chưa có gì thay đổi.', refused: 'Chưa đổi giá nào. {why}', more: 'Xem thêm {n}', may: 'Bạn không được đổi giá này.', many: 'Quá nhiều trong một lần. Chọn ít hơn.', none: 'Sản phẩm chưa có giá để đổi.',
})
const SHOWN = 40
const plain = (cents: number, currency: string) => String(cents / 10 ** minorDigits(currency))

/** Whether this person sets the price of a thing of ours. */
export function useMayPrice(): (row: string) => boolean {
  const box = useBox(), may = useMayChange()
  return (id) => { const row = box.one('row', id), table = row && box.one('table', row.table); return !!row && !!table?.sell && may(table, row, table.sell.price) }
}
/** Writes a batch, or its way back, and says what came of it once the server has answered. */
export function usePriceRuns(): { put: (run: PriceRun) => Promise<string | undefined>; back: (run: PriceRun) => void } {
  const box = useBox(), t = usePricesT(), { toast } = useToast()
  const put = async (run: PriceRun) => {
    if (applyRun(box, run)) return t.moved
    const saved = await box.settled()
    return saved.state === 'refused' ? fill(t.refused, { why: saved.why }) : undefined
  }
  return { put, back: (run) => void put(run.undo ? run : reverse(run, box.me)).then((wrong) => { toast(wrong ? { type: 'error', title: wrong } : { type: 'success', title: fill(t.undone, { n: formatNumber(run.lines.length) }) }) }) }
}
/** Said in passing as well, with the way back on it: on a phone the list is somewhere else by then. */
export function usePricesTold(): (run: PriceRun) => void {
  const t = usePricesT(), runs = usePriceRuns(), { toast } = useToast()
  return (run) => { toast({ type: 'success', title: fill(t.done, { n: formatNumber(run.lines.length) }), action: { label: t.undo, onClick: () => runs.back(run) } }) }
}
/** Whether a batch still stands. */
export function useStands(run: PriceRun): boolean { const box = useBox(), went = useAll('priceRun').some((one) => one.undo === run.id); return !went && !!box.one('priceRun', run.id) }
/** What may be done with the price of one thing, and the way back for its last change. */
export function useOurPrice(row: string) { const box = useBox(), may = useMayPrice(); useAll('priceRun'); const able = may(row); return { able, last: able ? lastChange(box, row) : undefined, at: box.one('row', row)?.at } }

export interface PriceLineShown extends PriceLine { typed: string; hint: string; cost?: number; /** Its match is in doubt. */ doubt: boolean; moves: boolean }
export function usePriceForm(goods: readonly Good[], may: May, onDone: (run: PriceRun) => void) {
  const box = useBox(), t = usePricesT(), all = useThings(), mayChange = useMayChange(), runs = usePriceRuns()
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>(new Map()), [how, setHow] = useState<'percent' | 'amount'>('percent'), [by, setBy] = useState(''), [reason, setReason] = useState(''), [large, setLarge] = useState(false), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false), [left, setLeft] = useState(0), [many, setMany] = useState(SHOWN)
  const byRow = new Map(goods.map((one) => [one.row, one])), things = all.filter((one) => byRow.has(one.id)), said = reason.trim(), step = readNumber(by)
  const plan = weighPrices(box, things, typed, { reason: said || t.usual, large: large && !!said, may: mayChange })
  const type = (to: ReadonlyMap<string, string>, apart = 0) => { setTyped(to); setLeft(apart); setWrong('') }
  const retail = things.map((one) => ({ one, ...theirRetail(byRow.get(one.id)!, one.currency) })), known = retail.flatMap(({ one, cents }) => (cents === undefined ? [] : [{ one, cents }]))
  const lines = plan.lines.slice(0, many).map((line): PriceLineShown => ({ ...line, typed: typed.get(line.one.id) ?? '', hint: line.was === undefined ? '' : plain(line.was, line.one.currency), ...(may.money ? { cost: costFor(box, line.one.table, line.one.row) } : {}), doubt: byRow.get(line.one.id)!.theirs.some((each) => !!each.doubts), moves: line.cents !== undefined && !line.same && line.why !== 'invalid' }))
  return {
    t, plan, lines, known, how, by, reason, said, large, wrong, busy, left, single: things.length === 1 && goods.length === 1, n: plan.run.lines.length, more: plan.lines.length - lines.length, canFill: Number.isFinite(step) && step !== 0,
    setBy, setReason, setLarge, turn: (to: string) => { setHow(to as typeof how); setBy('') }, showMore: () => setMany(many + 200),
    put: (id: string, to: string) => type(new Map(typed).set(id, to), left),
    fillAll: () => type(new Map(things.flatMap((one) => { const cents = askEach([one], one.prices[0]?.id ?? '', how === 'percent' ? { percent: step } : { amount: Math.round(step * 10 ** minorDigits(one.currency)) })[0]?.cents; return cents === undefined ? [] : [[one.id, plain(cents, one.currency)] as const] }))),
    takeTheirs: () => type(new Map([...typed, ...known.map(({ one, cents }) => [one.id, plain(cents, one.currency)] as const)]), retail.filter((each) => each.why === 'apart').length),
    save: async () => { setBusy(true); const no = await runs.put(plan.run); setBusy(false); if (no) setWrong(no); else onDone(plan.run) },
  }
}
