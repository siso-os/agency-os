// origin: siso build. How a figure looks that could not be read, and a part of a page that broke: a dash, since when, and one press to try again. The
// rest of the page goes on. The rule itself is `reading.ts`.
import { Suspense, type ReactNode } from 'react'
import { useBox } from './box.ts'
import { Catch } from './catch.tsx'
import { late } from './late.ts'
import type { Kind } from './model.ts'
import { useQuietSince, type Closed, type Reading } from './reading.ts'
import { clock, words } from './words.ts'
import './reading.css'

const AskToOpen = late(() => import('../snags/ask-to-open.tsx'), 'large')
const useT = words({ not: 'Not read', since: 'Not read since {at}', again: 'Try again', with: 'With {who}' }, { not: 'Chưa đọc được', since: 'Chưa đọc được từ {at}', again: 'Thử lại', with: 'Do {who} giữ' })
/** "Not read since 14:05", or only that it was not. */
export function useUnread(): (since?: number | null) => string { const t = useT(); return (since) => (since ? t.since.replace('{at}', clock(since)) : t.not) }
export function Unread({ since, onAgain, plain }: { since?: number | null; onAgain?: () => void; /** On a picture: in the colour of what stands round it. */ plain?: boolean }) {
  const t = useT(), says = useUnread(), box = useBox(), again = onAgain ?? box.source.line?.again
  return <span className="ws-unread" data-plain={plain || undefined} role="status">{says(since)}{again ? <button type="button" onClick={(event) => { event.preventDefault(); again() }}>{t.again}</button> : null}</span>
}
/** One figure. `say` writes what was read. */
export function Figured<T>({ of, say, children }: { of: Reading<T>; say: (value: T) => ReactNode; /** What stands under it once it was read. */ children?: ReactNode }) {
  const t = useT()
  if (of.is === 'closed') return of.with ? <span className="ws-unread">{t.with.replace('{who}', of.with)}</span> : null
  return of.is === 'unread' ? <><b aria-hidden="true">—</b><Unread since={of.since} /></> : <>{say(of.value)}{children}</>
}
/** What is missing, in the words of whoever keeps the books. */
const useMissing = words(
  { some: 'You only see your own {what}.', none: 'You do not see {what}.', any: 'You only see your own.', who: '{who} sees all of it.', order: 'orders', bill: 'invoices', payment: 'payments', openingDebt: 'debts from before', entry: 'bank lines', wage: 'wages', payrun: 'payroll', duty: 'shifts', call: 'calls', invoice: 'supplier invoices' },
  { some: 'Bạn chỉ thấy phần {what} của mình.', none: 'Bạn chưa xem được {what}.', any: 'Bạn chỉ thấy phần của mình.', who: '{who} xem được toàn bộ.', order: 'đơn hàng', bill: 'hoá đơn', payment: 'thanh toán', openingDebt: 'công nợ đầu kỳ', entry: 'sao kê ngân hàng', wage: 'tiền lương', payrun: 'bảng lương', duty: 'ca làm', call: 'cuộc gọi', invoice: 'hoá đơn nhà cung cấp' },
)
/** Where a sum would stand, for whoever is given a part of what it adds up: a calm note without a wrong total, and one press to ask for all of it. */
export function ClosedTop({ says, of }: { says: string; of: Closed }) {
  const t = useMissing(), { lacks } = of, what = lacks && (t as Partial<Record<Kind, string>>)[lacks.of]
  return <section className="ws-top ws-closed" data-closed="" aria-label={says}><div>
    <p>{what ? (lacks.some ? t.some : t.none).replace('{what}', what) : t.any}</p>
    <Suspense fallback={null}><AskToOpen of={of} /></Suspense>
  </div></section>
}
/** "Nothing here" in a list: only somebody who could read it may say so. */
export function Empty({ children }: { children: ReactNode }) { const since = useQuietSince(); return <p className="ws-none">{since === null ? children : <Unread since={since} />}</p> }
/** A part that breaks says that it was not read, and takes nothing with it. */
export function Readable({ name, children }: { name?: string; children: ReactNode }) {
  const since = useQuietSince()
  return <Catch at={name ?? ''} notice={(again) => <div className="ws-unread-part">{name ? <b>{name}</b> : null}<strong aria-hidden="true">—</strong><Unread since={since} onAgain={again} /></div>}>{children}</Catch>
}
