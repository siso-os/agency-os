// uihub: siso:bos-plan-page
// The plan you are on, what you have used of it as bars with the day it runs out at this pace, side-by-side plan comparison
// with a Differences-only toggle, monthly or yearly billing, seat stepper, and exact amount due today before you confirm.
// All currency and tax rules come in as data props — never hardcoded to one country.
import { useMemo, useState } from 'react'
import { Check, Minus, Plus } from 'lucide-react'
import { Button, SegmentedControl, formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Switch } from '../parts/switch.tsx'
import { formatAcctDate, formatAcctMoney } from './shared.tsx'
import './account.css'

export type BillingCycle = 'monthly' | 'yearly'

export interface PlanUsageMeter {
  id: string
  label: string
  used: number
  /** Omit or null for unlimited. */
  limit?: number | null
  unit?: string
  /** Projected days until hitting the limit at the current pace (negative = already over, null = unknown). */
  daysToLimit?: number | null
  /** Projected calendar date when limit is hit (ISO yyyy-mm-dd). */
  runsOutOn?: string | null
  /** Share of the billing cycle already elapsed (0..1), drawn as a quiet pace tick on the bar. */
  cycleShare?: number
}

export interface PlanFeatureRow {
  id: string
  label: string
  /** Keyed by plan id. Boolean renders included/not included; string/number renders as text. */
  values: Record<string, string | boolean>
}

export interface PlanOption {
  id: string
  name: string
  note?: string
  /** Whole minor units per seat (or flat if perSeat is false). */
  monthlyPrice: number
  /** Whole minor units per month when billed yearly (total/12). */
  yearlyMonthlyPrice: number
  perSeat?: boolean
  recommended?: boolean
}

export interface PlanTaxRule {
  /** e.g. 0.1 for 10%, 0 for no tax. */
  rate: number
  /** e.g. "VAT", "GST", "Sales tax". */
  label: string
  /** True when listed prices already include tax. */
  inclusive?: boolean
}

export interface PlanPageProps extends BosCommon {
  plans: readonly PlanOption[]
  features: readonly PlanFeatureRow[]
  usage: readonly PlanUsageMeter[]
  currentPlanId: string
  cycle: BillingCycle
  seats: number
  seatsUsed: number
  /** Whole minor units of credit remaining from the current cycle. */
  prorationCredit?: number
  daysLeftInCycle: number
  daysInCycle: number
  renewsOn?: string
  /** ISO 4217 code (e.g. 'USD', 'VND', 'EUR'); defaults to kit region currency. */
  currency?: string
  /** Minor unit decimals (0 for VND/JPY, 2 for USD/EUR). */
  currencyDigits?: number
  tax?: PlanTaxRule
  onCycleChange?: (next: BillingCycle) => void
  onSeatsChange?: (next: number) => void
  onChangePlan?: (planId: string, cycle: BillingCycle, seats: number, dueToday: number) => void
}

export function PlanPage({
  plans,
  features,
  usage,
  currentPlanId,
  cycle,
  seats,
  seatsUsed,
  prorationCredit = 0,
  daysLeftInCycle,
  daysInCycle,
  renewsOn,
  currency,
  currencyDigits = 0,
  tax,
  onCycleChange,
  onSeatsChange,
  onChangePlan,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: PlanPageProps) {
  const t = useBosT()
  const [diffOnly, setDiffOnly] = useState(false)
  const [pickedPlanId, setPickedPlanId] = useState<string | null>(null)
  const [draftCycle, setDraftCycle] = useState<BillingCycle>(cycle)
  const [draftSeats, setDraftSeats] = useState<number>(Math.max(seats, seatsUsed))
  const [justConfirmed, setJustConfirmed] = useState<string | null>(null)

  const effectiveStatus = status && status !== 'ready' ? status : plans.length ? 'ready' : 'empty'
  const currentPlan = plans.find((p) => p.id === currentPlanId) ?? plans[0]
  const chosenPlan = plans.find((p) => p.id === pickedPlanId) ?? null
  const money = (v: number) => formatAcctMoney(v, currency, currencyDigits)

  const maxSavingPct = useMemo(() => {
    let best = 0
    for (const p of plans) {
      if (p.monthlyPrice > 0 && p.yearlyMonthlyPrice < p.monthlyPrice) {
        const pct = Math.round((1 - p.yearlyMonthlyPrice / p.monthlyPrice) * 100)
        if (pct > best) best = pct
      }
    }
    return best
  }, [plans])

  const shownFeatures = useMemo(() => {
    if (!diffOnly) return features
    return features.filter((row) => {
      const vals = plans.map((p) => String(row.values[p.id] ?? ''))
      return new Set(vals).size > 1
    })
  }, [diffOnly, features, plans])

  const calcDue = (plan: PlanOption, nextCycle: BillingCycle, nextSeats: number) => {
    const unit = nextCycle === 'yearly' ? plan.yearlyMonthlyPrice : plan.monthlyPrice
    const perMonth = plan.perSeat === false ? unit : unit * nextSeats
    const periodGross = nextCycle === 'yearly' ? perMonth * 12 : perMonth
    const ratio = daysInCycle > 0 ? Math.max(0, Math.min(1, daysLeftInCycle / daysInCycle)) : 1
    const rawNew = nextCycle === 'yearly' && cycle === 'monthly' ? periodGross : Math.round(periodGross * ratio)
    const netBeforeTax = rawNew - prorationCredit
    const rate = tax?.rate ?? 0
    if (netBeforeTax <= 0) {
      return { rawNew, credit: prorationCredit, subtotal: 0, taxAmount: 0, dueToday: 0, creditNext: -netBeforeTax }
    }
    if (tax?.inclusive) {
      const taxAmount = rate > 0 ? Math.round(netBeforeTax - netBeforeTax / (1 + rate)) : 0
      return { rawNew, credit: prorationCredit, subtotal: netBeforeTax - taxAmount, taxAmount, dueToday: netBeforeTax, creditNext: 0 }
    }
    const taxAmount = rate > 0 ? Math.round(netBeforeTax * rate) : 0
    return { rawNew, credit: prorationCredit, subtotal: netBeforeTax, taxAmount, dueToday: netBeforeTax + taxAmount, creditNext: 0 }
  }

  const handleCycle = (next: BillingCycle) => {
    setDraftCycle(next)
    onCycleChange?.(next)
  }

  const handleSeats = (next: number) => {
    const clamped = Math.max(Math.max(1, seatsUsed), next)
    setDraftSeats(clamped)
    onSeatsChange?.(clamped)
  }

  const renderMeterNote = (m: PlanUsageMeter) => {
    if (m.limit == null) return <span className="bos-muted">{t('acctPlan.unlimited')}</span>
    if (m.used > m.limit) return <span className="bos-plan-tone" data-tone="crit">{t('acctPlan.overLimit')}</span>
    if (m.runsOutOn) return <span className="bos-plan-tone" data-tone={m.daysToLimit != null && m.daysToLimit <= 10 ? 'warn' : 'muted'}>{t('acctPlan.runsOutDate', { date: formatAcctDate(m.runsOutOn) })}</span>
    if (m.daysToLimit === undefined || m.daysToLimit === null) return <span className="bos-muted">{t('acctPlan.paceUnknown')}</span>
    if (m.daysToLimit < 0) return <span className="bos-plan-tone" data-tone="crit">{t('acctPlan.overLimit')}</span>
    if (m.daysToLimit > daysLeftInCycle && daysLeftInCycle > 0) return <span className="bos-plan-tone" data-tone="ok">{t('acctPlan.safePace')}</span>
    return (
      <span className="bos-plan-tone" data-tone={m.daysToLimit <= 7 ? 'crit' : m.daysToLimit <= 14 ? 'warn' : 'muted'}>
        {t('acctPlan.runsOutIn', { days: formatNumber(m.daysToLimit) })}
      </span>
    )
  }

  const renderFeatureCell = (val: string | boolean | undefined) => {
    if (val === true) return <span className="bos-plan-yes"><Check size={15} aria-hidden="true" /><span>{t('acctPlan.included')}</span></span>
    if (val === false || val === undefined) return <span className="bos-plan-no">—</span>
    return <span>{val}</span>
  }

  const activeCycle = onCycleChange ? cycle : draftCycle
  const activeSeats = onSeatsChange ? seats : draftSeats

  return (
    <BosFrame status={effectiveStatus} why={why} onRetry={onRetry} label={t('acctPlan.label')} height={520}>
      {() => {
        const calc = chosenPlan ? calcDue(chosenPlan, activeCycle, activeSeats) : null
        return (
          <div className={['bos bos-acct-page bos-plan', className].filter(Boolean).join(' ')}>
            <header className="bos-acct-page-head">
              <div>
                <h1 className="bos-acct-h1">{t('acctPlan.title')}</h1>
                {currentPlan ? (
                  <p className="bos-acct-lead">
                    <b>{currentPlan.name}</b>
                    {renewsOn ? ` · ${t('acctPlan.renews', { date: formatAcctDate(renewsOn) })}` : ''}
                    {daysInCycle > 0 ? ` · ${t('acctPlan.cycleNote', { left: formatNumber(daysLeftInCycle), total: formatNumber(daysInCycle) })}` : ''}
                  </p>
                ) : null}
              </div>
              <div className="bos-plan-controls">
                <SegmentedControl
                  label={t('acctPlan.billedMonthly')}
                  value={activeCycle}
                  onValueChange={(v) => handleCycle(v as BillingCycle)}
                  options={[
                    { value: 'monthly', label: t('acctPlan.monthly') },
                    { value: 'yearly', label: maxSavingPct > 0 ? `${t('acctPlan.yearly')} · ${t('acctPlan.savePct', { pct: maxSavingPct })}` : t('acctPlan.yearly') },
                  ]}
                />
              </div>
            </header>

            {currentPlan ? (
              <section className="bos-plan-hero" aria-label={t('acctPlan.title')}>
                <div className="bos-plan-hero-main">
                  <div className="bos-plan-hero-title">
                    <span className="bos-plan-hero-price bos-num">
                      {money(activeCycle === 'yearly' ? currentPlan.yearlyMonthlyPrice : currentPlan.monthlyPrice)}
                    </span>
                    <span className="bos-muted">{currentPlan.perSeat === false ? t('acctPlan.perMonth') : t('acctPlan.perSeat')}</span>
                  </div>
                  <p className="bos-acct-lead">{activeCycle === 'yearly' ? t('acctPlan.billedYearly') : t('acctPlan.billedMonthly')}</p>
                </div>
                <div className="bos-plan-seats">
                  <span className="bos-plan-seats-label">
                    <b>{t('acctPlan.seats')}</b>
                    <small>{t('acctPlan.seatsUsed', { used: formatNumber(seatsUsed) })}</small>
                  </span>
                  <div className="bos-plan-stepper">
                    <button
                      type="button"
                      disabled={Boolean(readOnly) || activeSeats <= Math.max(1, seatsUsed)}
                      onClick={() => handleSeats(activeSeats - 1)}
                      aria-label={t('acctPlan.seatsLess')}
                    >
                      <Minus size={15} aria-hidden="true" />
                    </button>
                    <output className="bos-num" aria-live="polite">{formatNumber(activeSeats)}</output>
                    <button
                      type="button"
                      disabled={Boolean(readOnly)}
                      onClick={() => handleSeats(activeSeats + 1)}
                      aria-label={t('acctPlan.seatsMore')}
                    >
                      <Plus size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </section>
            ) : null}

            {usage.length ? (
              <section className="bos-acct-section" aria-labelledby="bos-plan-usage-h">
                <h2 id="bos-plan-usage-h" className="bos-acct-h2">{t('acctPlan.usage')}</h2>
                <div className="bos-plan-meters">
                  {usage.map((m) => {
                    const share = m.limit && m.limit > 0 ? Math.min(1, Math.max(0, m.used / m.limit)) : 0
                    const tone = m.limit != null && m.used > m.limit ? 'crit' : m.daysToLimit != null && m.daysToLimit <= 7 ? 'crit' : m.daysToLimit != null && m.daysToLimit <= 14 ? 'warn' : share > 0.85 ? 'warn' : 'ok'
                    return (
                      <div key={m.id} className="bos-plan-meter" data-tone={tone}>
                        <div className="bos-plan-meter-top">
                          <span className="bos-plan-meter-label"><Trunc>{m.label}</Trunc></span>
                          <span className="bos-plan-meter-val bos-num">
                            {m.limit == null
                              ? `${formatNumber(m.used)}${m.unit ? ` ${m.unit}` : ''}`
                              : t('acctPlan.ofLimit', {
                                  used: formatNumber(m.used),
                                  limit: `${formatNumber(m.limit)}${m.unit ? ` ${m.unit}` : ''}`,
                                })}
                          </span>
                        </div>
                        <div className="bos-plan-bar" role="progressbar" aria-valuemin={0} aria-valuemax={m.limit ?? Math.max(1, m.used)} aria-valuenow={m.used} aria-label={m.label}>
                          <span className="bos-plan-bar-fill" style={{ inlineSize: m.limit == null ? '18%' : `${share * 100}%` }} />
                          {m.cycleShare != null && m.limit != null ? (
                            <i className="bos-plan-bar-pace" style={{ insetInlineStart: `${Math.max(2, Math.min(98, m.cycleShare * 100))}%` }} aria-hidden="true" />
                          ) : null}
                        </div>
                        <div className="bos-plan-meter-foot">{renderMeterNote(m)}</div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ) : null}

            <section className="bos-acct-section" aria-labelledby="bos-plan-cmp-h">
              <div className="bos-acct-section-head">
                <h2 id="bos-plan-cmp-h" className="bos-acct-h2">{t('acctPlan.compare')}</h2>
                <label className="bos-plan-diff-toggle">
                  <span>{t('acctPlan.diffOnly')}</span>
                  <Switch checked={diffOnly} onCheckedChange={setDiffOnly} label={t('acctPlan.diffOnly')} />
                </label>
              </div>

              <div className="bos-plan-matrix-wrap">
                <table className="bos-plan-matrix">
                  <thead>
                    <tr>
                      <th scope="col">{t('acctPlan.feature')}</th>
                      {plans.map((p) => {
                        const isCurrent = p.id === currentPlanId
                        const isPicked = p.id === pickedPlanId
                        const price = activeCycle === 'yearly' ? p.yearlyMonthlyPrice : p.monthlyPrice
                        return (
                          <th key={p.id} scope="col" data-current={isCurrent || undefined} data-picked={isPicked || undefined}>
                            <div className="bos-plan-col-head">
                              <div className="bos-plan-col-title">
                                <b>{p.name}</b>
                                {isCurrent ? <span className="bos-chip" data-tone="info">{t('acctPlan.current')}</span> : p.recommended ? <span className="bos-chip" data-tone="ok">{t('acctPlan.recommended')}</span> : null}
                              </div>
                              <span className="bos-plan-col-price bos-num">{money(price)} <small>{p.perSeat === false ? t('acctPlan.perMonth') : t('acctPlan.perSeat')}</small></span>
                              {!readOnly ? (
                                <Button
                                  size="sm"
                                  variant={isPicked ? 'default' : isCurrent ? 'outline' : 'secondary'}
                                  disabled={isCurrent && activeCycle === cycle && activeSeats === seats}
                                  onClick={() => {
                                    setJustConfirmed(null)
                                    setPickedPlanId(p.id === pickedPlanId ? null : p.id)
                                  }}
                                >
                                  {isCurrent && activeCycle === cycle && activeSeats === seats ? t('acctPlan.keepBtn') : t('acctPlan.changeBtn', { name: p.name })}
                                </Button>
                              ) : null}
                            </div>
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {shownFeatures.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.label}</th>
                        {plans.map((p) => (
                          <td key={p.id} data-current={p.id === currentPlanId || undefined} data-picked={p.id === pickedPlanId || undefined}>
                            {renderFeatureCell(row.values[p.id])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {chosenPlan && calc && !readOnly ? (
              <section className="bos-plan-receipt" aria-label={t('acctPlan.dueTitle')}>
                <div className="bos-plan-receipt-head">
                  <h3 className="bos-acct-h3">{t('acctPlan.dueTitle')}</h3>
                  <span className="bos-plan-receipt-total bos-num">{money(calc.dueToday)}</span>
                </div>
                <dl className="bos-plan-receipt-lines">
                  <div>
                    <dt>{t('acctPlan.newPlanLine', { name: chosenPlan.name, seats: formatNumber(activeSeats), cycle: activeCycle === 'yearly' ? t('acctPlan.yearly') : t('acctPlan.monthly') })}</dt>
                    <dd className="bos-num">{money(calc.rawNew)}</dd>
                  </div>
                  {calc.credit > 0 ? (
                    <div>
                      <dt>{t('acctPlan.creditLine')}</dt>
                      <dd className="bos-num">−{money(calc.credit)}</dd>
                    </div>
                  ) : null}
                  {tax && tax.rate > 0 ? (
                    <div>
                      <dt>{tax.inclusive ? t('acctPlan.taxIncluded', { label: `${tax.label} ${Math.round(tax.rate * 100)}%` }) : `${tax.label} (${Math.round(tax.rate * 100)}%)`}</dt>
                      <dd className="bos-num">{money(calc.taxAmount)}</dd>
                    </div>
                  ) : null}
                  {calc.creditNext > 0 ? (
                    <div data-credit="">
                      <dt>{t('acctPlan.creditNext')}</dt>
                      <dd className="bos-num">{money(calc.creditNext)}</dd>
                    </div>
                  ) : null}
                </dl>
                <div className="bos-plan-receipt-actions">
                  <Button variant="outline" onClick={() => setPickedPlanId(null)}>{t('acctPlan.cancelChange')}</Button>
                  <Button
                    onClick={() => {
                      onChangePlan?.(chosenPlan.id, activeCycle, activeSeats, calc.dueToday)
                      setJustConfirmed(t('acctPlan.changeDone', { name: chosenPlan.name }))
                      setPickedPlanId(null)
                    }}
                  >
                    {t('acctPlan.confirmChange')}
                  </Button>
                </div>
              </section>
            ) : null}

            {justConfirmed ? <p className="bos-plan-confirmed" role="status">{justConfirmed}</p> : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
