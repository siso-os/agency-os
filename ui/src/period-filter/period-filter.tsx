// uihub: spaceui:components-spaceui-date-selector
// The dashboard's period filter, rebuilt on kit parts from Space UI's date selector (MIT; the hub holds its shot, not
// its code): pick the grain (Ngày, Tuần, Tháng, Quý, Năm, or a free Khoảng), step one period back or on, and, where a
// list asks for it, say how the date relates to it (Trong, Trước, Sau, Khoảng). Vietnam's calendar: weeks from Monday,
// today in the region's time zone, dd/mm/yyyy. A report cannot step past today. The arithmetic lives in ./period.ts.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { kitT, useKitT } from '../i18n/charts.ts'
import { SegmentedControl } from '../segmented-control/segmented-control.tsx'
import { DateRangeField } from '../date/date.tsx'
import { useToday } from '../arc/lib/use-today.ts'
import { operatorLabel, periodHolds, periodSpan, shiftPeriod, type PeriodGrain, type PeriodOperator, type PeriodValue } from './period.ts'
import './period-filter.css'

export type { PeriodGrain, PeriodOperator, PeriodValue }

const GRAIN_WORDS: Record<PeriodGrain, string> = { get day() { return kitT('period.day') }, get week() { return kitT('period.week') }, get month() { return kitT('chart.month') }, get quarter() { return kitT('period.quarter') }, get year() { return kitT('period.year') }, get custom() { return kitT('period.custom') } }
const OPERATOR_WORDS: Record<PeriodOperator, string> = { get is() { return kitT('period.is') }, get before() { return kitT('period.before') }, get after() { return kitT('period.after') }, get between() { return kitT('period.custom') } }
const CURRENT_WORDS: Record<Exclude<PeriodGrain, 'custom'>, string> = { get day() { return kitT('date.today') }, get week() { return kitT('chart.thisWeek') }, get month() { return kitT('date.thisMonth') }, get quarter() { return kitT('date.thisQuarter') }, get year() { return kitT('period.thisYear') } }

export interface PeriodFilterProps {
  value: PeriodValue
  onChange: (value: PeriodValue) => void
  /** The grains on offer, in order. */
  grains?: PeriodGrain[]
  /** Show the operator switch (lists that filter by a date: due before, created after). Reports leave it out. */
  operators?: PeriodOperator[]
  /** The group's name for screen readers. */
  label?: string
  /** Let the stepper go past today (plans, due dates). Off for reports. */
  allowFuture?: boolean
  className?: string
}

export function PeriodFilter({
  value, onChange, grains = ['day', 'week', 'month', 'quarter', 'year', 'custom'], operators, label = kitT('period.label'), allowFuture = false, className,
}: PeriodFilterProps) {
  const t = useKitT()
  const today = useToday()
  const custom = value.grain === 'custom'
  const next = custom ? null : shiftPeriod(value, 1)
  const nextBlocked = !allowFuture && !!today && !!next && next.grain !== 'custom' && periodSpan(next.grain, next.anchor).start > today
  const current = !custom && today ? periodHolds(value, today) : true

  const pickGrain = (grain: string) => {
    const g = grain as PeriodGrain
    if (g === value.grain) return
    if (g === 'custom') {
      const span = periodSpan(value.grain === 'custom' ? 'month' : value.grain, value.anchor)
      onChange({ ...value, grain: 'custom', operator: operators ? 'between' : value.operator, range: value.range ?? span })
      return
    }
    const anchor = custom ? value.range?.end ?? today ?? value.anchor : value.anchor
    onChange({ ...value, grain: g, anchor, operator: value.operator === 'between' ? 'is' : value.operator })
  }

  const pickOperator = (operator: string) => {
    const op = operator as PeriodOperator
    if (op === 'between') return pickGrain('custom') // a range is its own period
    onChange({ ...value, operator: op, grain: custom ? 'month' : value.grain, anchor: custom ? value.range?.end ?? today ?? value.anchor : value.anchor })
  }

  return (
    <div role="group" aria-label={label} className={['pf', className].filter(Boolean).join(' ')}>
      {operators?.length ? (
        <SegmentedControl
          label={t('period.relation')}
          options={operators.map((op) => ({ value: op, label: OPERATOR_WORDS[op] }))}
          value={custom && operators.includes('between') ? 'between' : value.operator ?? 'is'}
          onValueChange={pickOperator}
        />
      ) : null}
      <SegmentedControl
        label={t('period.grain')}
        options={grains.filter((g) => !(operators?.includes('between') && g === 'custom')).map((g) => ({ value: g, label: GRAIN_WORDS[g] }))}
        value={value.grain}
        onValueChange={pickGrain}
      />
      {custom ? (
        <div className="pf-range">
          <DateRangeField
            label={t('date.rangeLabel')}
            value={value.range ?? null}
            onChange={(range) => { if (range) onChange({ ...value, range }) }}
          />
        </div>
      ) : (
        <div className="pf-step">
          <button type="button" className="pf-arrow" aria-label={t('period.previous')} onClick={() => onChange(shiftPeriod(value, -1))}>
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <span className="pf-label" aria-live="polite">{operatorLabel(value, today)}</span>
          <button
            type="button" className="pf-arrow" aria-label={t('period.next')} disabled={nextBlocked}
            title={nextBlocked ? t('period.noFuture') : undefined}
            onClick={() => next && onChange(next)}
          >
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {!current && today && value.grain !== 'custom' ? (
            <button type="button" className="pf-now" onClick={() => onChange({ ...value, anchor: today })}>{CURRENT_WORDS[value.grain]}</button>
          ) : null}
        </div>
      )}
    </div>
  )
}
