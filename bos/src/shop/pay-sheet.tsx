// uihub: siso:bos-pay-sheet
// Collect payment: single or split tenders across cash (change + quick notes), card, transfer (with host-supplied QR),
// and on-account. Passes the shown version on submit and handles a conflict state cleanly.
import { useMemo, useState, type ReactNode } from 'react'
import { Banknote, CreditCard, Landmark, Plus, Trash2, TriangleAlert, UserRound } from 'lucide-react'
import { Button, formatMoney, MoneyInput } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { changeDue, quickTenders, splitRemaining, type PayMethod, type SplitPart } from './rules.ts'
import './shop.css'

export interface PaySheetProps extends BosCommon {
  /** Integer minor units due. */
  due: number
  /** Version/revision of the order/cart being paid; passed back in onPay to catch concurrent edits. */
  version?: number
  /** Quick cash note denominations in minor units (supplied by the host's currency). */
  notes?: readonly number[]
  /** Host-supplied QR visual (ReactNode or image URL). Never fabricated here. */
  qrNode?: ReactNode
  qrUrl?: string
  /** Optional customer info when charging on account. */
  accountCustomer?: { id: string; name: string; availableMinor?: number } | null
  /** Set when another till changed the order total before payment finished. */
  conflict?: { why: string; onReload: () => void } | null
  /** Allowed methods (default all 4). */
  methods?: readonly PayMethod[]
  onPay?: (result: { parts: SplitPart[]; change: number; version?: number }) => void
  money?: (minor: number) => string
}

const DEFAULT_METHODS: readonly PayMethod[] = ['cash', 'card', 'transfer', 'account']
const METHOD_ICON = { cash: Banknote, card: CreditCard, transfer: Landmark, account: UserRound } as const

export function PaySheet({
  due, version, notes = [], qrNode, qrUrl, accountCustomer, conflict, methods = DEFAULT_METHODS,
  onPay, money = formatMoney, status, why, onRetry, readOnly, className,
}: PaySheetProps) {
  const t = useBosT()
  const [method, setMethod] = useState<PayMethod>(methods[0] ?? 'cash')
  const [tendered, setTendered] = useState<number>(due > 0 ? due : 0)
  const [refText, setRefText] = useState('')
  const [splits, setSplits] = useState<SplitPart[]>([])

  const remaining = useMemo(() => splitRemaining(due, splits), [due, splits])
  const effectiveDue = splits.length > 0 ? Math.max(0, remaining) : due
  const cashChange = changeDue(tendered, effectiveDue)
  const suggestions = useMemo(() => quickTenders(effectiveDue, notes, 4), [effectiveDue, notes])

  const accountBlocked = method === 'account' && !accountCustomer
  const activePartAmount = method === 'cash' ? Math.min(tendered, effectiveDue) : effectiveDue
  const finalParts: SplitPart[] = useMemo(() => {
    const base = [...splits]
    if (effectiveDue > 0 && activePartAmount > 0) {
      base.push({ method, amount: activePartAmount, ...(refText.trim() ? { reference: refText.trim() } : {}) })
    }
    return base
  }, [splits, effectiveDue, activePartAmount, method, refText])
  const finalRemaining = splitRemaining(due, finalParts)
  const canComplete = !readOnly && !conflict && due >= 0 && (due === 0 || (finalRemaining <= 0 && !accountBlocked && (method !== 'cash' || tendered >= effectiveDue)))

  const addSplit = () => {
    if (readOnly || effectiveDue <= 0) return
    const amt = method === 'cash' ? Math.min(Math.max(0, tendered), effectiveDue) : Math.max(0, Math.floor(effectiveDue / 2) || effectiveDue)
    if (amt <= 0) return
    const next = [...splits, { method, amount: amt, ...(refText.trim() ? { reference: refText.trim() } : {}) }]
    setSplits(next)
    setRefText('')
    const rem = Math.max(0, splitRemaining(due, next))
    setTendered(rem)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('pay.label')} height={340}>{() => (
      <div className={['bos bos-paysheet', className].filter(Boolean).join(' ')}>
        <div className="bos-paysheet-top">
          <span className="bos-muted">{t('pay.due')}</span>
          <b className="bos-paysheet-due">{money(due)}</b>
        </div>

        {conflict ? (
          <div className="bos-shop-banner" data-tone="crit" role="alert">
            <span className="bos-shop-banner-msg"><TriangleAlert aria-hidden="true" />{t('pay.conflict', { why: conflict.why })}</span>
            <Button size="sm" variant="outline" onClick={conflict.onReload}>{t('pay.reload')}</Button>
          </div>
        ) : null}

        {splits.length > 0 ? (
          <ul className="bos-paysheet-splits" aria-label={t('pay.split')}>
            {splits.map((s, i) => (
              <li key={`${s.method}-${i}`}>
                <span>{t(`pay.${s.method}`)}{s.reference ? ` · ${s.reference}` : ''}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <b>{money(s.amount)}</b>
                  {!readOnly ? (
                    <button type="button" className="bos-sell-step" aria-label={t('pay.removePart')} onClick={() => {
                      const next = splits.filter((_, k) => k !== i)
                      setSplits(next)
                      setTendered(Math.max(0, splitRemaining(due, next)))
                    }}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="bos-paysheet-methods" role="group" aria-label={t('pay.label')}>
          {methods.map((m) => {
            const Icon = METHOD_ICON[m]
            return (
              <button key={m} type="button" className="bos-paysheet-method" aria-pressed={method === m} disabled={readOnly} onClick={() => setMethod(m)}>
                <Icon aria-hidden="true" />
                <span>{t(`pay.${m}`)}</span>
              </button>
            )
          })}
        </div>

        {method === 'cash' ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <MoneyInput
              label={t('pay.tendered')}
              value={Number.isFinite(tendered) ? tendered : null}
              disabled={readOnly}
              onValueChange={(v) => setTendered(v ?? 0)}
            />
            {effectiveDue > 0 && !readOnly ? (
              <div className="bos-paysheet-notes" role="group" aria-label={t('pay.quickNotes')}>
                <button type="button" className="bos-paysheet-note" aria-pressed={tendered === effectiveDue} onClick={() => setTendered(effectiveDue)}>{t('pay.exact')}</button>
                {suggestions.map((n) => (
                  <button key={n} type="button" className="bos-paysheet-note" aria-pressed={tendered === n} onClick={() => setTendered(n)}>{money(n)}</button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {method === 'card' ? (
          <div className="bos-shop-note-box">
            <span>{t('pay.cardReady')}</span>
            <input type="text" className="bos-shop-input" disabled={readOnly} value={refText} placeholder={t('pay.reference')} aria-label={t('pay.reference')} onChange={(e) => setRefText(e.target.value)} />
          </div>
        ) : null}

        {method === 'transfer' ? (
          <div className="bos-paysheet-qr">
            {qrNode ? qrNode : qrUrl ? <img src={qrUrl} alt={t('pay.transfer')} /> : <p className="bos-muted">{t('pay.qrMissing')}</p>}
            <input type="text" className="bos-shop-input" disabled={readOnly} value={refText} placeholder={t('pay.reference')} aria-label={t('pay.reference')} onChange={(e) => setRefText(e.target.value)} />
          </div>
        ) : null}

        {method === 'account' ? (
          <div className="bos-shop-note-box">
            {accountCustomer ? (
              <>
                <div className="bos-shop-kv"><span>{t('pay.accountWho')}</span><b>{accountCustomer.name}</b></div>
                {accountCustomer.availableMinor !== undefined ? (
                  <div className="bos-shop-kv"><span>{t('pay.accountLimit')}</span><span>{money(accountCustomer.availableMinor)}</span></div>
                ) : null}
              </>
            ) : (
              <span style={{ color: 'var(--sys-crit-ink)' }}>{t('pay.accountNone')}</span>
            )}
          </div>
        ) : null}

        <div className="bos-paysheet-sum" aria-live="polite" data-tone={method === 'cash' && cashChange < 0 ? 'crit' : 'ok'}>
          <span>{splits.length > 0 ? t('pay.remaining') : method === 'cash' ? (cashChange < 0 ? t('pay.short') : t('pay.change')) : t('pay.due')}</span>
          <span>{method === 'cash' ? money(Math.abs(cashChange)) : money(effectiveDue)}</span>
        </div>

        {!readOnly ? (
          <div style={{ display: 'flex', gap: 8 }}>
            {effectiveDue > 0 ? (
              <Button variant="outline" onClick={addSplit}><Plus size={16} aria-hidden="true" />{t('pay.split')}</Button>
            ) : null}
            <Button size="lg" style={{ flex: 1 }} disabled={!canComplete} onClick={() => onPay?.({ parts: finalParts, change: Math.max(0, method === 'cash' ? cashChange : 0), version })}>
              {t('pay.complete')}
            </Button>
          </div>
        ) : null}
      </div>
    )}</BosFrame>
  )
}
