// uihub: siso:bos-sale-done
// Post-checkout outcome: huge change-to-give readout, paid method, receipt/share actions, Enter hotkey for Next sale.
// Also draws a calm refusal outcome with reasons and refusal-log confirmation.
import { isField, useListen } from '../hooks/page.ts'
import { Check, Printer, Share2, ShieldAlert } from 'lucide-react'
import { Button, formatMoney } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './shop.css'

export type SaleOutcomeData =
  | { kind: 'sold'; total: number; change: number; methodLabel: string; receiptNumber?: string; detail?: string }
  | { kind: 'refused'; title: string; time: string; reasons: readonly { text: string; source?: string }[] }

export interface SaleDoneProps extends BosCommon {
  outcome: SaleOutcomeData
  onReceipt?: () => void
  onShare?: () => void
  onNext?: () => void
  money?: (minor: number) => string
}

export function SaleDone({ outcome, onReceipt, onShare, onNext, money = formatMoney, status, why, onRetry, readOnly, className }: SaleDoneProps) {
  const t = useBosT()

  useListen('keydown', (e) => {
    const at = e.target as HTMLElement | null
    if (e.key !== 'Enter' || isField(at) || at?.tagName === 'BUTTON' || at?.tagName === 'A') return
    e.preventDefault()
    onNext?.()
  }, !readOnly && Boolean(onNext) && (!status || status === 'ready'))

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('done.label')} height={260}>{() => (
      <div className={['bos bos-saledone', className].filter(Boolean).join(' ')} data-kind={outcome.kind} role="status">
        <span className="bos-saledone-mark" aria-hidden="true">
          {outcome.kind === 'sold' ? <Check size={28} /> : <ShieldAlert size={28} />}
        </span>

        {outcome.kind === 'sold' ? (
          <>
            <div style={{ display: 'grid', gap: 4 }}>
              <b className="bos-shop-display" style={{ fontSize: 22 }}>{t('done.sold')} · {money(outcome.total)}</b>
              <span className="bos-muted" style={{ fontSize: 13 }}>
                {t('done.paidBy')}: {outcome.methodLabel}
                {outcome.receiptNumber ? ` · ${outcome.receiptNumber}` : ''}
                {outcome.detail ? ` · ${outcome.detail}` : ''}
              </span>
            </div>
            <div className="bos-saledone-change">
              <span className="bos-muted" style={{ fontSize: 12 }}>{t('done.change')}</span>
              <b>{money(Math.max(0, outcome.change))}</b>
              {outcome.change <= 0 ? <span className="bos-muted" style={{ fontSize: 12 }}>{t('done.exact')}</span> : null}
            </div>
            {!readOnly ? (
              <>
                <div className="bos-saledone-btns">
                  {onReceipt ? <Button variant="outline" onClick={onReceipt}><Printer size={16} aria-hidden="true" />{t('done.receipt')}</Button> : null}
                  {onShare ? <Button variant="outline" onClick={onShare}><Share2 size={16} aria-hidden="true" />{t('done.share')}</Button> : null}
                </div>
                {onNext ? <Button size="lg" onClick={onNext}>{t('done.next')}</Button> : null}
                {onNext ? <span className="bos-muted" style={{ fontSize: 12 }}>{t('done.enterHint')}</span> : null}
              </>
            ) : null}
          </>
        ) : (
          <>
            <div style={{ display: 'grid', gap: 4 }}>
              <b className="bos-shop-display" style={{ fontSize: 22 }}>{t('done.refused')}</b>
              <span className="bos-muted" style={{ fontSize: 13 }}>{outcome.title} · {outcome.time}</span>
            </div>
            <ul className="bos-saledone-reasons">
              {outcome.reasons.map((r, i) => (
                <li key={i}>
                  <b>{r.text}</b>
                  {r.source ? <div style={{ opacity: 0.8, fontSize: 12 }}>{r.source}</div> : null}
                </li>
              ))}
            </ul>
            <p className="bos-muted" style={{ margin: 0, fontSize: 12 }}>{t('done.recorded')}</p>
            {!readOnly && onNext ? <Button size="lg" onClick={onNext}>{t('done.next')}</Button> : null}
          </>
        )}
      </div>
    )}</BosFrame>
  )
}
