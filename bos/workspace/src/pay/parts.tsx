// origin: siso build. What the pages of the pay draw the same way: a person in a row, a payslip in plain words, and part-payment progress + append-only ledger.
import { useState, type ReactNode } from 'react'
import { Button, Field, Input, SegmentedControl } from '@siso-blocks/bos/ui'
import { Fold } from '@siso-blocks/bos/desk'
import { privateParts } from './commission.ts'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Abroad, PayLine, Person } from '../base/model.ts'
import { Who } from '../agents/face.tsx'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { minor } from '../money/sums.ts'
import { daySays, fill, partSays, rateSays, useMoney, useT } from './say.ts'
import { useScopes } from './use.ts'

export const Faced = ({ person, under }: { person: Person | undefined; under?: ReactNode }) => <span className="ws-faced">{person ? <Who person={person} size={40} /> : null}<span className="ws-duo"><span>{person?.name ?? '…'}</span>{under ? <span>{under}</span> : null}</span></span>
/** How a sum came to be, a line for each reason, and what is left of it to pay. `yours`: it is read by whoever gets it. */
export function Slip({ line, yours, after }: { line: PayLine | undefined; yours?: boolean; after?: (n: number) => ReactNode }) {
  const box = useBox(), t = useT(), money = useMoney(), { kind } = useScopes(), shares = useAll('share')
  if (!line?.parts.length && !line?.before && !line?.weeks) return <p className="py-quiet">{t.noLines}</p>
  return (
    <div className="py-slip">
      <ul>{(yours ? privateParts(box,line.parts) : line.parts).map((one, n) => { const { top, under } = partSays(t, money, one, kind, !!one.earned || !!shares.find((each) => each.id === one.share)?.earned); return <li key={n}><span><b>{top}</b>{under ? <small>{under}</small> : null}</span><span data-less={one.cents < 0 || undefined}>{money(one.cents)}</span>{after?.(n)}</li> })}
        {line.before ? <li><span><b>{t.before}</b></span><span data-less="">{money(-line.before)}</span></li> : null}{line.weeks ? <li><span><b>{t.byWeek}</b></span><span data-less="">{money(-line.weeks)}</span></li> : null}</ul>
      <p><span>{yours ? t.yours : t.gets}</span><strong>{money(line.due)}</strong></p>
      {line.in ? <There one={line.in} /> : null}
    </div>
  )
}
/** What goes out in their own money, and the rate it was counted at. */
export function There({ one }: { one: Abroad }) { const { currency } = useHouse(); return <p className="py-there"><span>{rateSays(currency, one)} · {daySays(one.on)}</span><strong>{minor(one.cents, one.currency, undefined, true)}</strong></p> }

/** Slim progress bar and "£300 of £740 paid" line, used on person rows, drawers, weeks, and Yours. */
export function PayProgress({ paid, total, compact }: { paid: number; total: number; compact?: boolean }) {
  const t = useT(), money = useMoney()
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((paid / total) * 100))) : 0
  return (
    <span className="py-bar" data-compact={compact || undefined}>
      <span className="py-bar-track" aria-hidden="true"><span className="py-bar-fill" data-done={paid >= total && total > 0 || undefined} style={{ inlineSize: `${pct}%` }} /></span>
      <span className="py-bar-say">{fill(t.ofPaid, { paid: money(paid), total: money(total) })}</span>
    </span>
  )
}

export interface PartEntry { id: string; kind: 'advance' | 'part' | 'correction' | 'refund'; cents: number; on: string; by: string; note?: string }
/** Append-only part payments and corrections section shared by months, weeks, and Yours. */
export function PayParts({
  total,
  paid,
  left,
  lines,
  canPay,
  name,
  onRest,
  onPay,
  onCorrect,
}: {
  total: number
  paid: number
  left: number
  lines: readonly PartEntry[]
  canPay: boolean
  name: (id: string | undefined) => string
  onRest?: () => void
  onPay?: (kind: 'part' | 'advance', cents: number, note: string) => boolean
  onCorrect?: (kind: 'correction' | 'refund', cents: number, note: string) => boolean
}) {
  const t = useT(), { currency } = useHouse(), money = useMoney()
  const [kind, setKind] = useState<'part' | 'advance' | 'correction' | 'refund'>(left > 0 ? 'part' : 'correction')
  const [less, setLess] = useState(true)
  const [sum, setSum] = useState(() => (left > 0 ? typedOf(left, currency) : ''))
  const [note, setNote] = useState('')
  const cents = typedCents(sum, currency) ?? 0
  const signed = kind === 'refund' || (kind === 'correction' && less) ? -cents : cents
  const needsWhy = kind === 'correction' || kind === 'refund'
  const over = signed > 0 && signed > left
  const under = signed < 0 && Math.abs(signed) > paid
  const ready = cents > 0 && !over && !under && (!needsWhy || note.trim().length > 0)
  const kindLabel = (one: PartEntry['kind']) => (one === 'advance' ? t.payAdvance : one === 'correction' ? t.payCorrection : one === 'refund' ? t.payRefund : t.payInstallment)
  const submit = () => {
    if (!ready) return
    const ok = needsWhy ? onCorrect?.(kind, signed, note) : onPay?.(kind, cents, note)
    if (ok) { setSum(''); setNote('') }
  }
  return (
    <section className="py-parts">
      <h2>{t.payments}</h2>
      <div className="py-parts-head">
        <PayProgress paid={paid} total={total} />
        {canPay && left > 0 && onRest ? <Button size="sm" variant="outline" onClick={onRest}>{fill(t.payRest, { v: money(left) })}</Button> : null}
      </div>
      {lines.length ? (
        <ul className="py-rows">
          {lines.map((one) => (
            <li key={one.id}>
              <span>
                <b>{kindLabel(one.kind)}{one.note ? ` · ${one.note}` : ''}</b>
                <small>{`${daySays(one.on)} · ${name(one.by)}`}</small>
              </span>
              <strong>{money(one.cents)}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      {canPay && (left > 0 || paid > 0) ? (
        <Fold className="py-more" title={t.payPart} open={false}>
          <form className="py-once" onSubmit={(event) => { event.preventDefault(); submit() }}>
            <SegmentedControl
              label={t.payKind}
              value={kind}
              onValueChange={(to) => setKind(to as typeof kind)}
              options={[
                ...(left > 0 ? [{ value: 'part', label: t.payInstallment }, { value: 'advance', label: t.payAdvance }] : []),
                ...(paid > 0 || left > 0 ? [{ value: 'correction', label: t.payCorrection }] : []),
                ...(paid > 0 ? [{ value: 'refund', label: t.payRefund }] : []),
              ]}
            />
            {kind === 'correction' ? (
              <SegmentedControl label={t.payDir} value={less ? 'less' : 'more'} onValueChange={(to) => setLess(to === 'less')} options={[{ value: 'less', label: t.payLess }, { value: 'more', label: t.payMore }]} />
            ) : null}
            <div className="py-pair">
              <MoneyBox label={t.much} value={sum} onValueChange={setSum} currency={currency} />
              <Field label={t.payNote}>{(props) => <Input {...props} value={note} placeholder={t.payNoteHint} onChange={(event) => setNote(event.target.value)} />}</Field>
            </div>
            <footer>
              {over ? <small className="py-parts-note" data-crit="" role="alert">{fill(t.payOver, { v: money(left) })}</small>
                : under ? <small className="py-parts-note" data-crit="" role="alert">{t.payUnder}</small>
                  : needsWhy && !note.trim() ? <small className="py-parts-note">{t.payWhyNeed}</small>
                    : !needsWhy && cents > 0 && cents < left ? <small className="py-parts-note">{fill(t.payAfter, { v: money(left - cents) })}</small> : null}
              <Button type="submit" variant="outline" disabled={!ready}>{`${t.recordPayment}: ${kindLabel(kind)}`}</Button>
            </footer>
          </form>
        </Fold>
      ) : null}
    </section>
  )
}
