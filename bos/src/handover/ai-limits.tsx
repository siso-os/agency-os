// uihub: siso:bos-ai-limits
// "Who decides": one line per kind of work with three places to put it — helper alone, manager, owner only.
// For money work: per-action cap, daily cap, and max drift from usual price. Changing one shows in plain words
// what changes today ("4 of last week's 31 refunds would now go through without you"). Locked kinds cannot move.
import { useMemo, useState } from 'react'
import { Lock } from 'lucide-react'
import { Button, MoneyInput, QuantityStepper, SegmentedControl, StatusBadge, formatNumber } from '@siso-blocks/ui'
import { Scene } from '../art/scenes.tsx'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  compareRuleChange,
  type DryRunJudgement,
  type DryRunLimits,
  type DryRunRow,
  type HandoverTier,
  type LimitRule,
} from './engine.ts'
import './handover.css'

export interface AiLimitsProps<R extends DryRunRow = DryRunRow> extends BosCommon {
  rules: readonly LimitRule[]
  /** Optional historical rows per rule id to compute live plain-language impact. */
  samplesByRule?: Record<string, readonly R[]>
  /** Optional pure judge(row, limits) used with samplesByRule. */
  judge?: (row: R, limits: DryRunLimits) => DryRunJudgement
  /** Called when a rule changes; host persists and returns ok or refused. */
  onSaveRule?: (rule: LimitRule) => void | 'ok' | 'refused' | Promise<'ok' | 'refused'>
}

export function AiLimits<R extends DryRunRow = DryRunRow>({
  rules,
  samplesByRule = {},
  judge,
  onSaveRule,
  readOnly,
  status,
  why,
  onRetry,
  className,
}: AiLimitsProps<R>) {
  const t = useBosT()
  const [drafts, setDrafts] = useState<Record<string, LimitRule>>({})
  const [saved, setSaved] = useState<Record<string, LimitRule>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'crit'; text: string } | null>(null)

  const tierSegments = useMemo(
    () => [
      { value: 'auto' as HandoverTier, label: t('ho.lim.tier.auto') },
      { value: 'manager' as HandoverTier, label: t('ho.lim.tier.manager') },
      { value: 'owner' as HandoverTier, label: t('ho.lim.tier.owner') },
    ],
    [t],
  )

  // Nothing is saved while a figure is being typed: "3" on the way to "300.000" would be a real limit for a moment.
  // A change stands as a draft with what it would mean, until Save.
  const change = (base: LimitRule, patch: Partial<LimitRule>) => {
    if (readOnly || base.lockedReason) return
    setNotice(null)
    setDrafts((prev) => ({ ...prev, [base.id]: { ...(prev[base.id] ?? base), ...patch } }))
  }
  const drop = (id: string) => setDrafts((prev) => { const next = { ...prev }; delete next[id]; return next })
  const save = async (base: LimitRule) => {
    const next = drafts[base.id]
    if (!next || readOnly) return
    setSavingId(base.id)
    try {
      const outcome = (await onSaveRule?.(next)) ?? 'ok'
      if (outcome !== 'refused') { setSaved((prev) => ({ ...prev, [base.id]: next })); drop(base.id) }
      setNotice(outcome === 'refused' ? { tone: 'crit', text: t('ho.lim.refused') } : { tone: 'ok', text: t('ho.lim.saved') })
    } catch {
      setNotice({ tone: 'crit', text: t('ho.lim.refused') })
    } finally {
      setSavingId(null)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ho.lim.label')} height={260}>
      {() => (
        <section className={['bos bos-ho', className].filter(Boolean).join(' ')} aria-label={t('ho.lim.label')}>
          <header className="bos-ho-head">
            <h3 className="bos-ho-title">{t('ho.lim.label')}</h3>
            {notice ? <span role="status"><StatusBadge tone={notice.tone}>{notice.text}</StatusBadge></span> : null}
          </header>

          {!rules.length ? (
            <div className="bos-ho-empty">
              <Scene name="empty" width={112} />
              <p>{t('ho.lim.empty')}</p>
            </div>
          ) : (
            <ul className="bos-ho-lim-list">
              {rules.map((given) => {
                const base = saved[given.id] ?? given
                const current = drafts[base.id] ?? base
                const locked = Boolean(base.lockedReason)
                const samples = samplesByRule[base.id]
                const hasChanged =
                  drafts[base.id] != null &&
                  (current.tier !== base.tier ||
                    current.perActionMinor !== base.perActionMinor ||
                    current.dailyMinor !== base.dailyMinor ||
                    current.priceDriftPct !== base.priceDriftPct)
                const impact =
                  hasChanged && samples && samples.length > 0 && judge
                    ? compareRuleChange(samples, base, current, judge)
                    : null

                return (
                  <li key={base.id} className="bos-ho-lim-row" data-rule={base.id} data-locked={locked || undefined}>
                    <div className="bos-ho-lim-top">
                      <div className="bos-ho-lim-name">
                        <strong><Trunc>{base.name}</Trunc></strong>
                        {locked ? (
                          <span className="bos-ho-lim-locked">
                            <Lock size={13} aria-hidden="true" />
                            <span>{t('ho.lim.locked')}: {base.lockedReason}</span>
                          </span>
                        ) : null}
                      </div>

                      {!locked ? (
                        <div style={readOnly || savingId === base.id ? { opacity: 0.6, pointerEvents: 'none' } : undefined}>
                          <SegmentedControl
                            options={tierSegments}
                            value={current.tier}
                            onValueChange={(nextTier) => change(base, { tier: nextTier as HandoverTier })}
                            label={base.name}
                          />
                        </div>
                      ) : null}
                    </div>

                    {!locked && current.isMoney && current.tier === 'auto' ? (
                      <div className="bos-ho-lim-bounds">
                        <MoneyInput label={t('ho.lim.perAction')} value={current.perActionMinor ?? 0} disabled={readOnly || savingId === base.id} onValueChange={(value) => change(base, { perActionMinor: value ?? 0 })} />
                        <MoneyInput label={t('ho.lim.daily')} value={current.dailyMinor ?? 0} disabled={readOnly || savingId === base.id} onValueChange={(value) => change(base, { dailyMinor: value ?? 0 })} />
                        <QuantityStepper size="md" label={t('ho.lim.drift')} suffix="%" min={0} max={100} value={current.priceDriftPct ?? 10} disabled={readOnly || savingId === base.id} onValueChange={(value) => change(base, { priceDriftPct: value })} />
                      </div>
                    ) : null}

                    {hasChanged ? (
                      <div className="bos-ho-lim-impact">
                        <span role="status" aria-live="polite">{impact ? t(impact.newlyAuto > 0 ? 'ho.lim.impactAuto' : impact.newlyManual > 0 ? 'ho.lim.impactManual' : 'ho.lim.impactNone', { count: formatNumber(impact.newlyAuto || impact.newlyManual), total: formatNumber(impact.total), unit: base.unit }) : t('ho.lim.notSaved')}</span>
                        <span className="bos-ho-btn-row">
                          <Button size="sm" variant="ghost" disabled={savingId === base.id} onClick={() => drop(base.id)}>{t('ho.lim.reset')}</Button>
                          <Button size="sm" disabled={savingId === base.id} onClick={() => void save(base)}>{t(savingId === base.id ? 'ho.lim.saving' : 'ho.lim.save')}</Button>
                        </span>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </BosFrame>
  )
}
