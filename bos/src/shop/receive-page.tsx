// uihub: siso:bos-receive-page
// Goods receiving against a purchase order: 1% tolerance check, damaged units split back to the driver, changed unit
// prices flagged, and expired-on-arrival stock blocked from entering inventory.
import { useMemo, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button, StatusBadge, formatMoney, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  DELIVERY_REASONS, DELIVERY_TOLERANCE_PCT, acceptDelivery, deliveryIssues,
  type DeliveryLine, type DeliveryReasonId, type ReceiveMove,
} from './rules.ts'
import './shop.css'

export interface ReceivePageProps extends BosCommon {
  id: string
  supplierId: string
  supplierName: string
  branchId: string
  docNo?: string
  /** ISO date-time with shop offset. */
  at: string
  lines: readonly DeliveryLine[]
  tolerancePct?: number
  onAccept?: (result: { moves: ReceiveMove[]; costTotal: number; sentBack: { itemId: string; qty: number }[] }) => void
  onRefuse?: (reason: DeliveryReasonId, note?: string) => void
  money?: (minor: number) => string
}

export function ReceivePage({
  id, supplierId, supplierName, branchId, docNo, at, lines: initialLines, tolerancePct = DELIVERY_TOLERANCE_PCT,
  onAccept, onRefuse, money = formatMoney, status, why, onRetry, readOnly, className,
}: ReceivePageProps) {
  const t = useBosT()
  const [lines, setLines] = useState<DeliveryLine[]>(() => initialLines.map((l) => ({ ...l })))
  const [reason, setReason] = useState<DeliveryReasonId | ''>('')
  const [note, setNote] = useState('')
  const day = at.slice(0, 10)

  const issues = useMemo(() => lines.flatMap((l) => deliveryIssues(l, day, tolerancePct)), [lines, day, tolerancePct])
  const expiredBlocked = issues.some((i) => i.blocksAccept)
  const needsReason = issues.some((i) => i.needsReason)
  const check = useMemo(
    () => acceptDelivery({ id, supplierId, branchId, docNo, at, lines, reason: reason || undefined, note: note || undefined, tolerancePct }),
    [id, supplierId, branchId, docNo, at, lines, reason, note, tolerancePct],
  )
  const totalDamaged = lines.reduce((s, l) => s + (l.damaged ?? 0), 0)
  const costPreview = lines.reduce((s, l) => s + Math.max(0, l.received - (l.damaged ?? 0)) * (l.billedUnitCost ?? l.unitCost), 0)

  const patch = (itemId: string, next: Partial<DeliveryLine>) => {
    if (readOnly) return
    setLines((prev) => prev.map((l) => (l.itemId === itemId ? { ...l, ...next } : l)))
  }

  const lineFlags = (l: DeliveryLine) => deliveryIssues(l, day, tolerancePct).map((iss, idx) => {
    if (iss.code === 'SHORT') return <StatusBadge key={idx} tone="warn">{t('rcv.short', { qty: formatNumber(iss.qty ?? 0) })}</StatusBadge>
    if (iss.code === 'OVER') return <StatusBadge key={idx} tone="warn">{t('rcv.over', { qty: formatNumber(iss.qty ?? 0) })}</StatusBadge>
    if (iss.code === 'DAMAGED') return <StatusBadge key={idx} tone="crit">{t('rcv.sentBack', { qty: formatNumber(iss.qty ?? 0) })}</StatusBadge>
    if (iss.code === 'EXPIRED') return <StatusBadge key={idx} tone="crit">{t('rcv.expired')}</StatusBadge>
    return <StatusBadge key={idx} tone="info">{t('rcv.priceChanged', { old: money(iss.oldCost ?? 0), new: money(iss.newCost ?? 0) })}</StatusBadge>
  })

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('rcv.label')} height={360}>{() => (
      <div className={['bos bos-rcv', className].filter(Boolean).join(' ')}>
        <div className="bos-rcv-meta">
          <div>
            <b style={{ fontSize: 18, fontFamily: 'var(--sys-font-display)' }}>{supplierName}</b>
            {docNo ? <span className="bos-muted bos-shop-mono" style={{ marginInlineStart: 10 }}>{t('rcv.docNo')}: {docNo}</span> : null}
          </div>
          <StatusBadge tone="info">{t('rcv.tolerance', { pct: String(tolerancePct) })}</StatusBadge>
        </div>

        {expiredBlocked ? (
          <div className="bos-shop-banner" data-tone="crit" role="alert">
            <span className="bos-shop-banner-msg"><TriangleAlert aria-hidden="true" />{t('rcv.expiredBlock')}</span>
          </div>
        ) : null}

        <table className="bos-rcv-table">
          <thead>
            <tr>
              <th>{t('rcpt.item')}</th>
              <th className="n">{t('rcv.ordered')}</th>
              <th className="n">{t('rcv.received')}</th>
              <th className="n">{t('rcv.damaged')}</th>
              <th className="n">{t('rcv.goodQty')}</th>
              <th className="n">{t('rcv.billedCost')}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const good = Math.max(0, l.received - (l.damaged ?? 0))
              return (
                <tr key={l.itemId}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{l.name}</div>
                    <div className="bos-rcv-flags">{lineFlags(l)}</div>
                  </td>
                  <td className="n">{formatNumber(l.ordered)} {l.unit}</td>
                  <td className="n">
                    <input type="number" min={0} className="bos-shop-num-input" aria-label={t('rcv.received')} disabled={readOnly} value={l.received} onChange={(e) => patch(l.itemId, { received: Math.max(0, Number(e.target.value) || 0) })} />
                  </td>
                  <td className="n">
                    <input type="number" min={0} max={l.received} className="bos-shop-num-input" aria-label={t('rcv.damaged')} disabled={readOnly} value={l.damaged ?? 0} onChange={(e) => patch(l.itemId, { damaged: Math.max(0, Math.min(l.received, Number(e.target.value) || 0)) })} />
                  </td>
                  <td className="n" style={{ fontWeight: 700 }}>{formatNumber(good)}</td>
                  <td className="n">
                    <input type="number" min={0} className="bos-shop-num-input" style={{ inlineSize: 106 }} aria-label={t('rcv.billedCost')} disabled={readOnly} value={l.billedUnitCost ?? l.unitCost} onChange={(e) => patch(l.itemId, { billedUnitCost: Math.max(0, Number(e.target.value) || 0) })} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <div className="bos-rcv-cards">
          {lines.map((l) => {
            const good = Math.max(0, l.received - (l.damaged ?? 0))
            return (
              <div key={l.itemId} className="bos-rcv-card">
                <div>
                  <div style={{ fontWeight: 600 }}>{l.name}</div>
                  <div className="bos-muted bos-num" style={{ fontSize: 12 }}>{t('rcv.ordered')}: {formatNumber(l.ordered)} {l.unit}</div>
                  <div className="bos-rcv-flags">{lineFlags(l)}</div>
                </div>
                <div className="bos-rcv-card-grid">
                  <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                    <span className="bos-muted">{t('rcv.received')}</span>
                    <input type="number" min={0} className="bos-shop-num-input" disabled={readOnly} value={l.received} onChange={(e) => patch(l.itemId, { received: Math.max(0, Number(e.target.value) || 0) })} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                    <span className="bos-muted">{t('rcv.damaged')}</span>
                    <input type="number" min={0} max={l.received} className="bos-shop-num-input" disabled={readOnly} value={l.damaged ?? 0} onChange={(e) => patch(l.itemId, { damaged: Math.max(0, Math.min(l.received, Number(e.target.value) || 0)) })} />
                  </label>
                </div>
                <div className="bos-shop-kv"><span>{t('rcv.goodQty')}</span><b>{formatNumber(good)} {l.unit}</b></div>
              </div>
            )
          })}
        </div>

        <div className="bos-rcv-foot">
          <div style={{ display: 'grid', gap: 8, flex: '1 1 260px' }}>
            {!readOnly && (needsReason || expiredBlocked || reason) ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <select className="bos-shop-select" aria-label={t('rcv.reason')} value={reason} onChange={(e) => setReason(e.target.value as DeliveryReasonId | '')}>
                  <option value="">{t('rcv.reasonPick')}</option>
                  {DELIVERY_REASONS.map((r) => <option key={r.id} value={r.id}>{t(`rcv.reason_${r.id}` as Parameters<typeof t>[0])}</option>)}
                </select>
                <input type="text" className="bos-shop-input" style={{ flex: '1 1 180px', minBlockSize: 38 }} value={note} placeholder={t('rcv.note')} aria-label={t('rcv.note')} onChange={(e) => setNote(e.target.value)} />
              </div>
            ) : null}
            <div className="bos-muted bos-num" style={{ fontSize: 12 }}>
              {t('rcv.costTotal')}: <b style={{ color: 'var(--sys-ink)' }}>{money(costPreview)}</b>
              {totalDamaged > 0 ? ` · ${t('rcv.sentBack', { qty: formatNumber(totalDamaged) })}` : ''}
            </div>
          </div>

          {!readOnly ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Button variant="outline" disabled={!reason} onClick={() => reason && onRefuse?.(reason, note || undefined)}>
                {t('rcv.refuse')}
              </Button>
              <Button disabled={!check.ok} onClick={() => { if (check.ok) onAccept?.({ moves: check.moves, costTotal: check.costTotal, sentBack: check.sentBack }) }}>
                {t('rcv.accept')}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    )}</BosFrame>
  )
}
