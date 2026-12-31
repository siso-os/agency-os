// uihub: siso:bos-ledger
// Append-only double-entry ledger: entries are never edited or deleted, only reversed with an offsetting entry.
// Debits always equal credits, and the header carries the tamper-evident hash-chain seal (from ours/audit-chain).
import { useMemo } from 'react'
import { Lock, Scale, ShieldAlert, ShieldCheck, Undo2 } from 'lucide-react'
import { Button, Money, formatNumber, formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { ledgerTotals, reversedIdsOf, type AuditVerification, type LedgerEntry } from './ledger-core.ts'
import './control.css'

export interface LedgerProps extends BosCommon {
  /** Posted double-entry ledger rows (immutable). */
  entries: readonly LedgerEntry[]
  /** Result of verifyAudit(log) proving nothing was changed. */
  chainStatus?: AuditVerification | null
  /** Post a reversing entry for an entry that has not yet been reversed. There is intentionally no edit or delete. */
  onReverse?: (entry: LedgerEntry) => void
}

export function Ledger({ entries, chainStatus, onReverse, readOnly, status, why, onRetry, className }: LedgerProps) {
  const t = useBosT()
  const totals = useMemo(() => ledgerTotals(entries), [entries])
  const reversed = useMemo(() => reversedIdsOf(entries), [entries])
  const win = useWindow(entries, 30)
  const effective = (status ?? 'ready') === 'ready' && !entries.length ? 'empty' : status

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('ledger.label')} height={300}>
      {() => {
        const sealState = !chainStatus ? 'unknown' : chainStatus.ok ? 'ok' : 'broken'
        const SealIcon = sealState === 'ok' ? ShieldCheck : sealState === 'broken' ? ShieldAlert : Lock
        const sealText = !chainStatus
          ? t('ledger.chainUnknown')
          : chainStatus.ok
            ? t('ledger.chainOk', { count: formatNumber(chainStatus.count) })
            : t('ledger.chainBroken', { index: formatNumber(chainStatus.brokenAt) })

        return (
          <section className={['bos bos-ledger', className].filter(Boolean).join(' ')} aria-label={t('ledger.label')}>
            <header className="bos-ledger-head">
              <div>
                <h2 className="bos-title">{t('ledger.title')}</h2>
                <p className="bos-sub">{t('ledger.appendOnly')} · {t('ledger.entries', { count: entries.length })}</p>
              </div>
              <div className="bos-actions">
                <span className="bos-chip" data-tone={totals.balanced ? 'ok' : 'crit'}>
                  <Scale size={12} aria-hidden="true" />
                  <span>{totals.balanced ? t('ledger.balanced') : t('ledger.unbalanced', { diff: formatNumber(Math.abs(totals.diff)) })}</span>
                </span>
                <span className="bos-ledger-seal" data-state={sealState} role={sealState === 'broken' ? 'alert' : 'status'}>
                  <SealIcon size={14} aria-hidden="true" />
                  <span>{sealText}</span>
                </span>
              </div>
            </header>

            <ol className="bos-ledger-entries">
              {win.shown.map((entry) => {
                const isReversed = reversed.has(entry.id)
                const canReverse = !readOnly && !!onReverse && !isReversed && !entry.reversesId
                return (
                  <li key={entry.id} className="bos-ledger-entry" data-reversed={isReversed ? 'true' : undefined}>
                    <div className="bos-ledger-entry-hd">
                      <div className="bos-ledger-entry-title">
                        <span className="bos-ctl-mono">{entry.id}</span>
                        <Trunc>{entry.description}</Trunc>
                        {entry.reversesId ? <span className="bos-chip" data-tone="info">{t('ledger.reverses', { id: entry.reversesId })}</span> : null}
                        {isReversed ? <span className="bos-chip" data-tone="quiet">{t('ledger.reversed')}</span> : null}
                      </div>
                      <div className="bos-actions">
                        <span className="bos-sub bos-num">{formatVnDateTime(entry.at)} · {entry.actor}</span>
                        {canReverse ? (
                          <Button size="sm" variant="outline" onClick={() => onReverse(entry)}>
                            <Undo2 size={12} aria-hidden="true" />{t('ledger.reverse')}
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <table className="bos-ledger-lines">
                      <thead>
                        <tr>
                          <th>{t('ledger.account')}</th>
                          <th data-num="">{t('ledger.debit')}</th>
                          <th data-num="">{t('ledger.credit')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {entry.lines.map((line, i) => (
                          <tr key={`${entry.id}-${i}`}>
                            <td><Trunc>{line.account}</Trunc></td>
                            <td data-num="">{line.side === 'debit' ? <Money value={line.amount} tone="auto" /> : '—'}</td>
                            <td data-num="">{line.side === 'credit' ? <Money value={line.amount} tone="auto" /> : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </li>
                )
              })}
            </ol>

            <footer className="bos-ledger-totals">
              <span>{t('ledger.total')}</span>
              <div className="bos-ledger-pair">
                <span>{t('ledger.debit')}: <Money value={totals.debit} tone="auto" /></span>
                <span>{t('ledger.credit')}: <Money value={totals.credit} tone="auto" /></span>
              </div>
            </footer>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          </section>
        )
      }}
    </BosFrame>
  )
}
