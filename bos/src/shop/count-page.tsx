// uihub: siso:bos-count-page
// Stock counting by scan or tap: variance over threshold requires a reason and note; supports concurrent counting by
// surfacing conflicts with who counted what and offering Keep mine / Use fresh.
import { useMemo, useRef, useState } from 'react'
import { Minus, Plus, Search, TriangleAlert, Users } from 'lucide-react'
import { Button, StatusBadge, formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { emptyScan, feedKey, lookupCode, type ScanState } from './barcode.ts'
import {
  COUNT_TOLERANCE_PCT, STOCK_REASONS, countVariance, foldText,
  type CountConflict,
} from './rules.ts'
import './shop.css'

export interface CountPageItem {
  id: string
  name: string
  sku?: string
  barcode?: string
  unit: string
  expected: number
  counted: number | null
  version: number
  reason?: string
  note?: string
}

export interface CountPageProps extends BosCommon {
  items: readonly CountPageItem[]
  /** Percent variance above which a short explanatory note is required (default 5%). */
  tolerancePct?: number
  /** Names of other staff currently counting this sheet. */
  activeCounters?: readonly string[]
  /** Version conflicts returned by the server when two people counted the same item. */
  conflicts?: readonly CountConflict[]
  onSave?: (rows: CountPageItem[]) => void
  onResolveConflict?: (itemId: string, choice: 'mine' | 'theirs', serverCounted: number, serverVersion: number) => void
}

type FilterTab = 'all' | 'todo' | 'diff'
const COUNT_REASONS = STOCK_REASONS.filter((r) => r.use === 'count' || r.use === 'both')

export function CountPage({
  items: initial, tolerancePct = COUNT_TOLERANCE_PCT, activeCounters = [], conflicts = [],
  onSave, onResolveConflict, status, why, onRetry, readOnly, className,
}: CountPageProps) {
  const t = useBosT()
  const [rows, setRows] = useState<CountPageItem[]>(() => [...initial])
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<FilterTab>('all')
  const scanRef = useRef<ScanState>(emptyScan())

  const conflictMap = useMemo(() => new Map(conflicts.map((c) => [c.itemId, c])), [conflicts])
  const doneCount = useMemo(() => rows.filter((r) => r.counted !== null).length, [rows])

  const filtered = useMemo(() => {
    const q = foldText(query.trim())
    return rows.filter((r) => {
      if (tab === 'todo' && r.counted !== null) return false
      if (tab === 'diff' && (r.counted === null || r.counted === r.expected)) return false
      if (!q) return true
      return foldText([r.name, r.sku ?? '', r.barcode ?? ''].join(' ')).includes(q)
    })
  }, [rows, query, tab])
  const { shown, total, step, showMore, hasMore } = useWindow(filtered, 25)

  const patchRow = (id: string, patch: Partial<CountPageItem>) => {
    if (readOnly) return
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const bump = (id: string, delta: number) => {
    if (readOnly) return
    setRows((prev) => prev.map((r) => {
      if (r.id !== id) return r
      const base = r.counted ?? r.expected
      return { ...r, counted: Math.max(0, base + delta) }
    }))
  }

  const missingValid = useMemo(() => rows.some((r) => {
    if (r.counted === null) return false
    const v = countVariance(r.expected, r.counted, tolerancePct)
    if (v.diff !== 0 && !r.reason) return true
    const rule = COUNT_REASONS.find((x) => x.id === r.reason)
    if ((v.overTolerance || rule?.noteRequired) && !r.note?.trim()) return true
    return false
  }), [rows, tolerancePct])

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('cnt.label')} height={360}>{() => (
      <div className={['bos bos-count', className].filter(Boolean).join(' ')}>
        <div className="bos-count-head">
          <div>
            <div className="bos-count-progress">{t('cnt.countedOf', { done: formatNumber(doneCount), total: formatNumber(rows.length) })}</div>
            {activeCounters.length > 0 ? (
              <span className="bos-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <Users size={14} aria-hidden="true" />{t('cnt.others')}: {activeCounters.join(', ')}
              </span>
            ) : null}
          </div>
          {!readOnly ? (
            <Button disabled={missingValid || conflicts.length > 0 || doneCount === 0} onClick={() => onSave?.(rows)}>
              {t('cnt.submit')}
            </Button>
          ) : null}
        </div>

        {conflicts.length > 0 ? (
          <div className="bos-shop-banner" data-tone="warn" role="alert">
            <span className="bos-shop-banner-msg"><TriangleAlert aria-hidden="true" />{t('cnt.conflicts', { count: formatNumber(conflicts.length) })}</span>
          </div>
        ) : null}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div className="bos-sell-search" style={{ flex: '1 1 220px' }}>
            <Search aria-hidden="true" />
            <input
              type="search"
              className="bos-shop-input"
              value={query}
              placeholder={t('cnt.scan')}
              aria-label={t('cnt.scan')}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                const res = feedKey(scanRef.current, e.key, e.timeStamp)
                scanRef.current = res.state
                const code = res.code ?? (e.key === 'Enter' ? query.trim() : undefined)
                if (code) {
                  const hit = lookupCode(rows, code)
                  if (hit) { bump(hit.id, 1); setQuery('') }
                }
              }}
            />
          </div>
          <div className="bos-shop-pills" role="group">
            {(['all', 'todo', 'diff'] as const).map((k) => (
              <button key={k} type="button" className="bos-shop-pill" aria-pressed={tab === k} onClick={() => setTab(k)}>
                {t(`cnt.${k}Tab`)}
              </button>
            ))}
          </div>
        </div>

        <ul className="bos-count-list">
          {shown.map((r) => {
            const v = r.counted === null ? null : countVariance(r.expected, r.counted, tolerancePct)
            const needReason = !!v && v.diff !== 0 && !r.reason
            const rule = COUNT_REASONS.find((x) => x.id === r.reason)
            const needNote = !!v && (v.overTolerance || !!rule?.noteRequired) && !r.note?.trim()
            const conflict = conflictMap.get(r.id)
            const diffTone = !v ? undefined : v.diff === 0 ? 'ok' : v.overTolerance ? 'crit' : 'warn'
            return (
              <li key={r.id} className="bos-count-row">
                {conflict ? (
                  <div className="bos-count-conflict" role="alert">
                    <span>{t('cnt.conflictNote', { who: conflict.serverBy, remote: formatNumber(conflict.serverCounted), local: formatNumber(r.counted ?? 0) })}</span>
                    {!readOnly ? (
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <Button size="sm" variant="outline" onClick={() => {
                          patchRow(r.id, { counted: conflict.serverCounted, version: conflict.serverVersion })
                          onResolveConflict?.(r.id, 'theirs', conflict.serverCounted, conflict.serverVersion)
                        }}>{t('cnt.useTheirs')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => {
                          patchRow(r.id, { version: conflict.serverVersion })
                          onResolveConflict?.(r.id, 'mine', conflict.serverCounted, conflict.serverVersion)
                        }}>{t('cnt.keepMine')}</Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="bos-count-main">
                  <div className="bos-count-name">
                    <Trunc className="bos-sell-name">{r.name}</Trunc>
                    <span className="bos-muted bos-num" style={{ fontSize: 12 }}>
                      {r.sku ? `${r.sku} · ` : ''}{t('cnt.expected')}: {formatNumber(r.expected)} {r.unit}
                    </span>
                  </div>
                  <div className="bos-count-stepper">
                    {!readOnly ? (
                      <button type="button" className="bos-sell-step" aria-label={t('cnt.tapMinus')} onClick={() => bump(r.id, -1)}>
                        <Minus size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                    <input
                      type="number"
                      min={0}
                      className="bos-shop-num-input"
                      aria-label={t('cnt.counted')}
                      value={r.counted ?? ''}
                      disabled={readOnly}
                      placeholder="—"
                      onChange={(e) => patchRow(r.id, { counted: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
                    />
                    {!readOnly ? (
                      <button type="button" className="bos-sell-step" aria-label={t('cnt.tapPlus')} onClick={() => bump(r.id, 1)}>
                        <Plus size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <div className="bos-count-diff" data-tone={diffTone}>
                    {v === null ? '—' : v.diff === 0 ? (
                      <StatusBadge tone="ok">{t('cnt.matched')}</StatusBadge>
                    ) : (
                      <span>{v.diff > 0 ? '+' : '−'}{formatNumber(Math.abs(v.diff))}{v.pct !== null ? ` (${v.pct > 0 ? '+' : ''}${v.pct}%)` : ''}</span>
                    )}
                  </div>
                </div>

                {v && v.diff !== 0 && !readOnly ? (
                  <div className="bos-count-extra">
                    <select className="bos-shop-select" aria-label={t('cnt.reason')} value={r.reason ?? ''} onChange={(e) => patchRow(r.id, { reason: e.target.value || undefined })}>
                      <option value="">{t('cnt.reasonPick')}</option>
                      {COUNT_REASONS.map((cr) => <option key={cr.id} value={cr.id}>{t(`cnt.reason_${cr.id}` as Parameters<typeof t>[0])}</option>)}
                    </select>
                    <input
                      type="text"
                      className="bos-shop-input"
                      style={{ flex: '1 1 200px', minBlockSize: 38 }}
                      value={r.note ?? ''}
                      placeholder={t('cnt.note', { tol: String(tolerancePct) })}
                      aria-label={t('cnt.note', { tol: String(tolerancePct) })}
                      onChange={(e) => patchRow(r.id, { note: e.target.value })}
                    />
                    {needReason ? <StatusBadge tone="warn">{t('cnt.needReason')}</StatusBadge> : null}
                    {needNote ? <StatusBadge tone="crit">{t('cnt.needNote')}</StatusBadge> : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
      </div>
    )}</BosFrame>
  )
}
