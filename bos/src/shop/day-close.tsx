// uihub: siso:bos-day-close
// End-of-day till close: count cash (by note or total), see expected vs counted and variance, require a reason over
// tolerance, seal an immutable Z-report. Closed days never change; late voids show on the next open close.
import { useMemo, useState } from 'react'
import { Lock, Printer } from 'lucide-react'
import { Button, MoneyInput, StatusBadge, formatMoney, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { printOn } from './print.ts'
import {
  CASH_TENDER, checkClose, closeDay, countNotesTotal, needsCashReason, openDay, zLabel,
  type CashLedger, type CashUpConfig, type CloseRecord,
} from './rules.ts'
import './shop.css'

export interface DayCloseProps extends BosCommon {
  shopName: string
  place?: string
  /** Current timestamp with shop offset, e.g. '2026-12-23T21:00:00+07:00'. */
  at: string
  ledger: CashLedger
  config: CashUpConfig
  floatAmount: number
  staffId: string
  approvedBy?: string
  canApprove?: boolean
  /** Map of staff id -> display name. */
  names?: Record<string, string>
  /** Pre-selected frozen close to inspect. */
  selectedCloseId?: string
  onCloseDay?: (close: CloseRecord, allCloses: CloseRecord[]) => void
  money?: (minor: number) => string
}

export function DayClose({
  shopName, place, at, ledger, config, floatAmount, staffId, approvedBy = staffId, canApprove = true,
  names = {}, selectedCloseId, onCloseDay, money = formatMoney,
  status, why, onRetry, readOnly, className,
}: DayCloseProps) {
  const t = useBosT()
  const [byNotes, setByNotes] = useState(config.denominations.length > 0)
  const [notes, setNotes] = useState<Record<string, number>>({})
  const [directCount, setDirectCount] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [viewingId, setViewingId] = useState<string | null>(selectedCloseId ?? null)

  const open = useMemo(() => openDay(ledger, at, config), [ledger, at, config])
  // Nothing typed yet is not a short drawer: the difference stays quiet until the first number goes in (0 counts).
  const started = byNotes ? Object.keys(notes).length > 0 : directCount !== null
  const countedCash = byNotes ? countNotesTotal(notes, config.denominations) : directCount ?? 0
  const expectedCash = floatAmount + open.cashIn
  const diff = countedCash - expectedCash
  const overTol = needsCashReason(diff, config.tolerance)
  const problems = useMemo(
    () => checkClose(open, { at, floatAmount, countedCash, reason: reason || undefined, note: note || undefined, notes: byNotes ? notes : undefined, canApprove }, config),
    [open, at, floatAmount, countedCash, reason, note, byNotes, notes, canApprove, config],
  )
  const selectedReason = config.reasons.find((r) => r.id === reason)
  const closes = ledger.closes ?? []
  const viewingClose = viewingId ? closes.find((c) => c.id === viewingId) ?? null : null
  const staffName = (id: string) => names[id] ?? id
  const reasonLabel = (id: string) => {
    const k = `close.reason_${id}` as const
    return k in ({ 'close.reason_miscount': 1, 'close.reason_wrong_change': 1, 'close.reason_float_wrong': 1, 'close.reason_unrecorded_refund': 1, 'close.reason_unrecorded_sale': 1, 'close.reason_theft_suspected': 1, 'close.reason_other': 1 })
      ? t(k as Parameters<typeof t>[0])
      : id
  }
  const tenderLabel = (id: string) => {
    const known = ['cash', 'transfer', 'qr', 'card', 'account']
    return known.includes(id) ? t(`close.tender_${id}` as Parameters<typeof t>[0]) : id
  }

  const seal = () => {
    if (readOnly || !started || problems.length) return
    const id = `z-${open.z}-${at.slice(0, 10)}`
    const res = closeDay(ledger, { id, at, floatAmount, countedCash, reason: reason || undefined, note: note || undefined, notes: byNotes ? notes : undefined, staffId, approvedBy, canApprove }, config)
    if ('close' in res) {
      setViewingId(res.close.id)
      onCloseDay?.(res.close, res.closes)
    }
  }

  const shownTotals = viewingClose ? viewingClose.totals : open.totals
  const shownZ = viewingClose ? viewingClose.z : open.z
  const shownExpected = viewingClose ? viewingClose.expectedCash : expectedCash
  const shownCounted = viewingClose ? viewingClose.countedCash : countedCash
  const shownDiff = viewingClose ? viewingClose.diff : diff
  const shownFloat = viewingClose ? viewingClose.floatAmount : floatAmount

  const unknown = !viewingClose && !started
  const diffTone = unknown || shownDiff === 0 ? 'ok' : needsCashReason(shownDiff, config.tolerance) ? 'crit' : 'warn'

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('close.label')} height={420}>{() => (
      <div className={['bos bos-close', className].filter(Boolean).join(' ')}>
        <div className="bos-close-grid">
          <section className="bos-close-card bos-no-print" aria-label={t('close.countTitle')}>
            <div className="bos-head">
              <h2 className="bos-title" style={{ fontSize: 20, fontFamily: 'var(--sys-font-display)' }}>{t('close.countTitle')}</h2>
              <StatusBadge tone={viewingClose ? 'ok' : 'info'}>{viewingClose ? t('close.frozenBadge') : t('close.openBadge')}</StatusBadge>
            </div>

            <div style={{ display: 'grid', gap: 6 }}>
              <div className="bos-shop-kv"><span>{t('close.float')}</span><span>{money(floatAmount)}</span></div>
              <div className="bos-shop-kv"><span>{t('close.cashSales')}</span><span>+{money(open.totals.byTender[CASH_TENDER]?.amount ?? 0)}</span></div>
              <div className="bos-shop-kv"><span>{t('close.cashRefunds')}</span><span>−{money(open.totals.refundByTender[CASH_TENDER] ?? 0)}</span></div>
              {open.totals.lateVoids > 0 ? (
                <div className="bos-shop-kv"><span>{t('close.lateCash')}</span><span>−{money(open.totals.lateVoidByTender[CASH_TENDER] ?? 0)}</span></div>
              ) : null}
              <div className="bos-shop-kv" style={{ paddingBlockStart: 8, borderBlockStart: '1px solid var(--sys-line)' }}>
                <span style={{ fontWeight: 600, color: 'var(--sys-ink)' }}>{t('close.expected')}</span>
                <b className="bos-close-big">{money(expectedCash)}</b>
              </div>
            </div>

            {!readOnly && config.denominations.length > 0 ? (
              <div className="bos-shop-pills">
                <button type="button" className="bos-shop-pill" aria-pressed={byNotes} onClick={() => setByNotes(true)}>{t('close.byNotes')}</button>
                <button type="button" className="bos-shop-pill" aria-pressed={!byNotes} onClick={() => setByNotes(false)}>{t('close.totalInput')}</button>
              </div>
            ) : null}

            {!readOnly && byNotes ? (
              <div className="bos-close-denoms">
                {config.denominations.map((d) => {
                  const qty = notes[String(d)] ?? 0
                  return (
                    <div key={d} className="bos-close-denom">
                      <span className="bos-num">{money(d)}</span>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        className="bos-shop-num-input"
                        aria-label={money(d)}
                        value={notes[String(d)] ?? ''}
                        onChange={(e) => setNotes((prev) => {
                          const { [String(d)]: _old, ...rest } = prev
                          return e.target.value === '' ? rest : { ...rest, [String(d)]: Math.max(0, Math.floor(Number(e.target.value) || 0)) }
                        })}
                      />
                      <span className="bos-muted bos-num" style={{ textAlign: 'end' }}>{money(qty * d)}</span>
                    </div>
                  )
                })}
              </div>
            ) : !readOnly ? (
              <MoneyInput label={t('close.counted')} value={directCount} onValueChange={setDirectCount} />
            ) : null}

            <div className="bos-close-diff" data-tone={!started ? 'wait' : diff === 0 ? 'ok' : overTol ? 'crit' : 'warn'} aria-live="polite">
              {started ? (
                <>
                  <span>{t('close.diff')} · {diff === 0 ? t('close.balanced') : diff > 0 ? t('close.diffOver') : t('close.diffShort')}</span>
                  <span className="bos-num">{diff > 0 ? '+' : diff < 0 ? '−' : ''}{money(Math.abs(diff))}</span>
                </>
              ) : <span>{t('close.waiting')}</span>}
            </div>

            {!readOnly && started && (overTol || reason) ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span className="bos-muted" style={{ fontSize: 12 }}>{t('close.reason')}</span>
                  <select className="bos-shop-select" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="">{t('close.reasonPick')}</option>
                    {config.reasons.map((r) => <option key={r.id} value={r.id}>{reasonLabel(r.id)}</option>)}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span className="bos-muted" style={{ fontSize: 12 }}>{t('close.note')}{selectedReason?.noteRequired ? ' *' : ''}</span>
                  <input type="text" className="bos-shop-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={selectedReason?.noteRequired ? t('close.noteRequired') : ''} />
                </label>
              </div>
            ) : null}

            {!canApprove ? (
              <div className="bos-shop-banner" data-tone="crit" role="alert">
                <span className="bos-shop-banner-msg"><Lock aria-hidden="true" />{t('close.noApproval')}</span>
              </div>
            ) : null}

            {!readOnly ? (
              <Button size="lg" disabled={!started || problems.length > 0} onClick={seal}>
                <Lock size={16} aria-hidden="true" />{t('close.seal')}
              </Button>
            ) : null}

            {closes.length > 0 ? (
              <div style={{ display: 'grid', gap: 8, paddingBlockStart: 8, borderBlockStart: '1px solid var(--sys-line)' }}>
                <span className="bos-muted" style={{ fontSize: 12, fontWeight: 600 }}>{t('close.history')}</span>
                <ul className="bos-close-history">
                  <li key="open">
                    <button type="button" aria-pressed={!viewingClose} onClick={() => setViewingId(null)}>
                      <span>{zLabel(open.z)} · {open.day}</span>
                      <StatusBadge tone="info">{t('close.openBadge')}</StatusBadge>
                    </button>
                  </li>
                  {closes.map((c) => (
                    <li key={c.id}>
                      <button type="button" aria-pressed={viewingClose?.id === c.id} onClick={() => setViewingId(c.id)}>
                        <span>{zLabel(c.z)} · {c.day}</span>
                        <span className="bos-num" style={{ fontWeight: 600 }}>{money(c.totals.net)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="bos-paper-wrap" aria-label={zLabel(shownZ)}>
            <div className="bos-paper-bar bos-no-print">
              <span className="bos-muted" style={{ fontSize: 12 }}>{zLabel(shownZ)} · {viewingClose ? t('close.frozenBadge') : t('close.openBadge')}</span>
              <Button size="sm" variant="outline" onClick={() => printOn('80mm')}><Printer size={14} aria-hidden="true" />{t('close.print80')}</Button>
            </div>
            <article className="bos-paper-doc" data-paper="80mm">
              <div className="bos-paper-head">
                <div className="bos-paper-brand">{shopName}</div>
                {place ? <div className="bos-paper-sub">{place}</div> : null}
                <div className="bos-paper-title">{t('close.zTitle')}</div>
                <div className="bos-shop-mono">{zLabel(shownZ)} · {viewingClose ? viewingClose.day : open.day}</div>
              </div>
              <div className="bos-paper-block">
                <div className="bos-paper-row"><span>{t('close.sales')}</span><span className="n">{formatNumber(shownTotals.sales)} · {money(shownTotals.gross)}</span></div>
                {config.tenders.map((tid) => (
                  <div key={tid} className="bos-paper-row sub">
                    <span>{tenderLabel(tid)}</span>
                    <span className="n">{formatNumber(shownTotals.byTender[tid]?.count ?? 0)} · {money(shownTotals.byTender[tid]?.amount ?? 0)}</span>
                  </div>
                ))}
                <div className="bos-paper-row"><span>{t('close.voids')}</span><span className="n">{formatNumber(shownTotals.voids)} · {money(shownTotals.voidAmount)}</span></div>
                <div className="bos-paper-row"><span>{t('close.refunds')}</span><span className="n">{formatNumber(shownTotals.refunds)} · {money(shownTotals.refundAmount)}</span></div>
                {shownTotals.lateVoids > 0 ? (
                  <div className="bos-paper-row"><span>{t('close.lateVoids')}</span><span className="n">{formatNumber(shownTotals.lateVoids)} · {money(shownTotals.lateVoidAmount)}</span></div>
                ) : null}
                <div className="bos-paper-row tot"><span>{t('close.net')}</span><span className="n">{money(shownTotals.net)}</span></div>
                {shownTotals.refused > 0 ? <div className="bos-paper-row"><span>{t('close.refused')}</span><span className="n">{formatNumber(shownTotals.refused)}</span></div> : null}
                {shownTotals.imported > 0 ? <div className="bos-paper-row"><span>{t('close.imported')}</span><span className="n">{formatNumber(shownTotals.imported)}</span></div> : null}
              </div>
              <div className="bos-paper-block">
                <div className="bos-paper-row"><span>{t('close.float')}</span><span className="n">{money(shownFloat)}</span></div>
                <div className="bos-paper-row"><span>{t('close.expected')}</span><span className="n">{money(shownExpected)}</span></div>
                <div className="bos-paper-row"><span>{t('close.counted')}</span><span className="n">{unknown ? '—' : money(shownCounted)}</span></div>
                <div className="bos-paper-row tot" style={{ color: diffTone === 'crit' ? 'var(--sys-crit-ink)' : undefined }}>
                  <span>{t('close.diff')}</span>
                  <span className="n">{unknown ? '—' : `${shownDiff > 0 ? '+' : shownDiff < 0 ? '−' : ''}${money(Math.abs(shownDiff))}`}</span>
                </div>
                {(viewingClose?.reason ?? reason) ? (
                  <div className="bos-paper-row"><span>{t('close.reason')}</span><span>{reasonLabel((viewingClose?.reason ?? reason)!)}</span></div>
                ) : null}
                {(viewingClose?.note ?? note) ? <div className="bos-paper-sub">{viewingClose?.note ?? note}</div> : null}
              </div>
              <div className="bos-paper-block">
                <div className="bos-paper-row"><span>{t('close.countedBy')}</span><span>{staffName(viewingClose?.staffId ?? staffId)}</span></div>
                <div className="bos-paper-row"><span>{t('close.approvedBy')}</span><span>{staffName(viewingClose?.approvedBy ?? approvedBy)}</span></div>
              </div>
              <div className="bos-paper-foot">{t('close.frozenNote')}</div>
            </article>
          </section>
        </div>
      </div>
    )}</BosFrame>
  )
}
