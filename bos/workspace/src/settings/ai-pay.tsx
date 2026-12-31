// origin: siso build. The forms under Paying for AI: which way it is paid for with its limits, and a payment written down as credit.
import { useState } from 'react'
import { Button, Field, Input, SegmentedControl, getLocale, intlLocale, numberFormat, useToast, type FieldControlProps } from '@siso-blocks/bos/ui'
import type { BillingBook } from '../ai-billing/api.ts'
import { useBox } from '../base/box.ts'
import { when, words } from '../base/words.ts'
import { dollarsIn, dollarsOut, lastPaid, setPay, topUp, wayOf, type AiMoney as Is, type ToppedUp, type Typed, type Wrong } from './ai-money.ts'

export const useT = words(
  { rate: 'AI is billed in US dollars. Say what a dollar is worth, and its figures appear here.', set: 'Set the dollar rate', more: 'See the month in full, and set the cap', way: 'How AI is paid for', byok: 'Own key', prepaid_wallet: 'Prepaid credit', managed_cap: 'Monthly plan',
    byokLine: 'Your AI provider bills you. What is left of your credit stays here.', walletLine: 'AI works as long as there is credit. When it is used up, no new work starts.', capLine: 'AI works up to this amount. At the cap, no new work starts until the next day or month.',
    at: 'Tell me when credit is down to', refill: 'Suggested top-up', month: 'Most in a month', day: 'Most in a day', usd: 'US dollars', save: 'Save', use: 'Use this', saved: 'Saved', bad: 'An amount in dollars, like 20 or 20.50', both: 'Say how much to top up as well',
    left: 'Credit left', owed: '{sum} was used beyond the credit. The next top-up pays it first.', top: 'Add a payment', topLine: 'Write down a payment that was made. Nothing is charged here.', sum: 'Amount paid', reference: 'Payment reference', referenceLine: 'From the transfer or the receipt. The same reference counts once.', add: 'Add credit',
    done: 'Credit added', again: 'That payment is in already', other: 'That reference is in already, with another amount', refused: 'Not added. Check the reference: letters, numbers and . _ - only', broken: 'The record of your credit cannot be read, so AI is on hold. Restore a backup, or ask whoever runs this for you.', none: 'No payment yet' },
  { rate: 'AI được tính bằng đô la Mỹ. Hãy ghi tỷ giá đô la để xem số tiền ở đây.', set: 'Ghi tỷ giá đô la', more: 'Xem cả tháng và đặt hạn mức', way: 'Cách trả tiền AI', byok: 'Khoá riêng', prepaid_wallet: 'Trả trước', managed_cap: 'Gói tháng',
    byokLine: 'Nhà cung cấp AI tính tiền với bạn. Số dư còn lại vẫn được giữ ở đây.', walletLine: 'AI làm việc khi còn số dư. Hết số dư, việc mới không bắt đầu.', capLine: 'AI làm việc đến mức này. Chạm mức, việc mới chờ sang ngày hoặc tháng sau.',
    at: 'Báo cho tôi khi số dư còn', refill: 'Mức nạp gợi ý', month: 'Tối đa mỗi tháng', day: 'Tối đa mỗi ngày', usd: 'đô la Mỹ', save: 'Lưu', use: 'Dùng cách này', saved: 'Đã lưu', bad: 'Số tiền đô la, ví dụ 20 hoặc 20,50', both: 'Hãy ghi cả mức nạp',
    left: 'Số dư còn lại', owed: 'Đã dùng quá số dư {sum}. Lần nạp tới sẽ trả phần này trước.', top: 'Thêm khoản đã trả', topLine: 'Ghi lại khoản đã thanh toán. Ở đây không trừ tiền.', sum: 'Số tiền đã trả', reference: 'Mã thanh toán', referenceLine: 'Trên lệnh chuyển khoản hoặc biên lai. Mỗi mã chỉ tính một lần.', add: 'Thêm số dư',
    done: 'Đã thêm số dư', again: 'Khoản này đã có rồi', other: 'Mã này đã có, với số tiền khác', refused: 'Chưa thêm. Kiểm tra mã: chỉ dùng chữ, số và . _ -', broken: 'Không đọc được sổ số dư, nên AI đang tạm dừng. Hãy khôi phục bản sao lưu hoặc hỏi người vận hành.', none: 'Chưa có khoản nào' },
)
/** One part under the other, as wide as a line reads well. */
const PART = { display: 'grid', gap: 14, maxInlineSize: 620, paddingBlock: '20px 8px' } as const
export type T = ReturnType<typeof useT>
type FundingMode = BillingBook['mode']
/** Whole cents, rounded down: credit is never shown larger than it is. */
const say = (micro: bigint) => numberFormat(intlLocale(getLocale()), { style: 'currency', currency: 'USD' }).format(Number(micro / 10_000n) / 100)
const WAYS: readonly FundingMode[] = ['byok', 'prepaid_wallet', 'managed_cap']

const Sum = ({ control, value, onChange, t }: { control: FieldControlProps; value: string; onChange: (typed: string) => void; t: T }) =>
  <Input {...control} inputMode="decimal" autoComplete="off" placeholder={t.usd} value={value} onChange={(event) => { onChange(event.target.value) }} />

/** Which way, and its limits. A way is looked at first and starts with its own button, so a slip of the finger changes nothing. */
export function Way({ is, t }: { is: Is; t: T }) {
  const box = useBox(), { toast } = useToast(), book = is.book!, had = (micro: string | null | undefined) => (micro == null ? '' : dollarsOut(BigInt(micro)))
  const [typed, setTyped] = useState<Typed>({ mode: book.mode, at: had(book.wallet?.at), refill: had(book.wallet?.refill), month: had(book.cap?.month), day: had(book.cap?.day) }), [wrong, setWrong] = useState<Wrong>({}), { mode } = typed
  const save = () => {
    const got = wayOf(typed); setWrong('wrong' in got ? got.wrong : {}); if ('wrong' in got) return
    const done = setPay(box, got.way, Date.now()); toast({ title: done ? t.saved : t.broken, type: done ? 'success' : 'error' })
  }
  const field = (name: keyof Wrong, needed = false) => <Field label={t[name]} {...(needed ? { required: true } : { optional: true })} error={wrong[name] && (wrong[name] === 'both' ? t.both : t.bad)}>{(control) => <Sum control={control} value={typed[name]} onChange={(one) => { setTyped({ ...typed, [name]: one }) }} t={t} />}</Field>
  return <form id="ai-pay-limits" style={PART} onSubmit={(event) => { event.preventDefault(); save() }}>
    <h3 className="bos-acct-h3">{t.way}</h3>
    <SegmentedControl label={t.way} value={mode} onValueChange={(next) => { setTyped({ ...typed, mode: next as FundingMode }); setWrong({}) }} options={WAYS.map((value) => ({ value, label: t[value] }))} />
    <p>{mode === 'byok' ? t.byokLine : mode === 'prepaid_wallet' ? t.walletLine : t.capLine}</p>
    {mode === 'prepaid_wallet' ? <>{field('at')}{field('refill')}</> : null}
    {mode === 'managed_cap' ? <>{field('month', true)}{field('day')}</> : null}
    {mode === 'byok' && book.mode === 'byok' ? null : <div><Button type="submit" variant={mode === book.mode ? 'outline' : 'default'}>{mode === book.mode ? t.save : t.use}</Button></div>}
  </form>
}

export function Credit({ wallet, t }: { wallet: NonNullable<Is['wallet']>; t: T }) {
  const box = useBox(), { toast } = useToast(), [sum, setSum] = useState(''), [reference, setReference] = useState(''), [wrong, setWrong] = useState(false)
  const SAYS: Record<ToppedUp, string> = { done: t.done, again: t.again, other: t.other, refused: t.refused }
  const add = () => {
    const micro = dollarsIn(sum), bad = !micro || !reference.trim(); setWrong(bad); if (bad) return
    const got = topUp(box, { reference, micro }, Date.now()); toast({ title: SAYS[got], type: got === 'done' ? 'success' : got === 'again' ? 'info' : 'error' })
    if (got === 'done' || got === 'again') { setSum(''); setReference('') }
  }
  return <section style={PART}>
    <h3 className="bos-acct-h3">{t.left}: <span className="bos-num">{say(wallet.left)}</span></h3>
    {wallet.owed ? <p role="alert">{t.owed.replace('{sum}', say(wallet.owed))}</p> : null}
    <form id="ai-pay-top" style={{ ...PART, paddingBlock: 0 }} onSubmit={(event) => { event.preventDefault(); add() }}>
      <h3 className="bos-acct-h3">{t.top}</h3>
      <p>{t.topLine}</p>
      <Field label={t.sum} required error={wrong && !dollarsIn(sum) ? t.bad : undefined}>{(control) => <Sum control={control} value={sum} onChange={setSum} t={t} />}</Field>
      <Field label={t.reference} required help={t.referenceLine} error={wrong && !reference.trim() ? t.reference : undefined}>{(control) => <Input {...control} autoComplete="off" maxLength={128} value={reference} onChange={(event) => { setReference(event.target.value) }} />}</Field>
      <div><Button type="submit">{t.add}</Button></div>
    </form>
    {wallet.topUps.length ? <ul>{lastPaid(wallet).map((one) => <li key={one.id}>{when(one.at)} · {say(BigInt(one.micro))} · {one.id}</li>)}</ul> : <p>{t.none}</p>}
  </section>
}
