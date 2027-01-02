// origin: siso build. Bilingual (EN + VI) Approval Friction Meter view inside the Approvals screen.
// Pure presentational component backed by useApprovalMeter (kit Select and DataTable, --sys-* tokens only).
import { ShieldCheck } from 'lucide-react'
import { Select, StateNotice, StatusBadge, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import {
  METER_WINDOWS,
  type ApprovalMeterSummary,
  type KindFrictionRow,
  type WeeklyTrendBucket,
} from './meter.ts'
import { hintWord, kindWord, useMeterWords, windowWord, type MeterWords } from './meter-words.ts'
import { formatMeterDuration, formatWeekLabel, toneForHint, useApprovalMeter } from './use-meter.ts'
import './meter.css'

export function ApprovalMeter() {
  const t = useMeterWords()
  const state = useApprovalMeter()

  if (!state.allowed || !state.report) {
    return (
      <section className="ws-ym" data-testid="approval-meter-restricted">
        <StateNotice kind="empty" title={t.restrictedTitle} why={t.restrictedLine} />
      </section>
    )
  }

  const { report } = state
  const empty = report.summary.totalCount === 0

  return (
    <section className="ws-ym" data-testid="approval-meter">
      <div className="ws-ym-top">
        <div className="ws-ym-intro">
          <h2>{t.heading}</h2>
          <p>{t.subtitle}</p>
        </div>
        <div className="ws-ym-controls">
          <label className="ws-ym-field">
            <span>{t.windowLabel}</span>
            <Select
              aria-label={t.windowLabel}
              className="ws-ym-select"
              value={state.window}
              onChange={(event) => state.setWindow(event.target.value)}
            >
              {METER_WINDOWS.map((one) => (
                <option key={one} value={one}>{windowWord(t, one)}</option>
              ))}
            </Select>
          </label>
          {report.availableKinds.length > 1 ? (
            <label className="ws-ym-field">
              <span>{t.kindLabel}</span>
              <Select
                aria-label={t.kindLabel}
                className="ws-ym-select"
                value={state.kind}
                onChange={(event) => state.setKind(event.target.value)}
              >
                <option value="">{t.allKinds}</option>
                {report.availableKinds.map((one) => (
                  <option key={one} value={one}>{kindWord(t, one)}</option>
                ))}
              </Select>
            </label>
          ) : null}
        </div>
      </div>

      {empty ? (
        <StateNotice kind="empty" title={t.emptyTitle} why={t.emptyLine} />
      ) : (
        <>
          <MetricSummary summary={report.summary} t={t} />
          <FrictionBreakdown rows={report.kinds} t={t} />
          <WeeklyTrend buckets={report.weeklyTrend} lang={state.lang} t={t} />
        </>
      )}
    </section>
  )
}

function MetricSummary({ summary, t }: { summary: ApprovalMeterSummary; t: MeterWords }) {
  const staleNote = summary.staleWaitingCount > 0
    ? `${formatNumber(summary.staleWaitingCount)} ${t.staleTag} · ${t.oldestWaiting} ${formatMeterDuration(summary.oldestWaitingAgeMs, t)}`
    : t.noStale
  const p90Note = summary.p90TurnaroundMs !== null
    ? `${t.p90Prefix} ${formatMeterDuration(summary.p90TurnaroundMs, t)}`
    : t.noDecisionsYet

  return (
    <div className="ws-ym-kpis" data-testid="approval-meter-kpis">
      <div className="ws-ym-kpi" data-alert={summary.staleWaitingCount > 0 ? 'warn' : undefined}>
        <span>{t.kpiWaiting}</span>
        <b>{formatNumber(summary.waitingCount)}</b>
        <small>{staleNote}</small>
      </div>
      <div className="ws-ym-kpi">
        <span>{t.kpiTotal}</span>
        <b>{formatNumber(summary.totalCount)}</b>
        <small>
          {formatNumber(summary.approvedCount)} {t.approvedShort} · {formatNumber(summary.rejectedCount)} {t.rejectedShort}
        </small>
      </div>
      <div className="ws-ym-kpi">
        <span>{t.kpiMedian}</span>
        <b>{formatMeterDuration(summary.medianTurnaroundMs, t)}</b>
        <small>{p90Note}</small>
      </div>
      <div className="ws-ym-kpi">
        <span>{t.kpiHumanLoad}</span>
        <b>{formatNumber(summary.humanApprovalRatePct)}%</b>
        <small>{formatNumber(summary.autoOrDirectCount)} {t.autoShort}</small>
      </div>
      <div className="ws-ym-kpi">
        <span>{t.kpiDeputyShare}</span>
        <b>{formatNumber(summary.deputyHandledSharePct)}%</b>
        <small>
          {t.ownerLabel} {formatNumber(summary.ownerHandledCount)} · {t.deputyLabel} {formatNumber(summary.deputyHandledCount)}
        </small>
      </div>
    </div>
  )
}

function FrictionBreakdown({ rows, t }: { rows: readonly KindFrictionRow[]; t: MeterWords }) {
  const columns: DeskColumn<KindFrictionRow>[] = [
    {
      id: 'kind',
      header: t.colKind,
      value: (row) => kindWord(t, row.kind),
      cell: (row) => (
        <span className="ws-ym-kind">
          <b>{kindWord(t, row.kind)}</b>
          {row.protected ? (
            <StatusBadge tone="info">
              <ShieldCheck size={12} aria-hidden="true" /> {t.protectedWall}
            </StatusBadge>
          ) : null}
        </span>
      ),
    },
    {
      id: 'total',
      header: t.colTotal,
      numeric: true,
      value: (row) => row.total,
      cell: (row) => <span className="ws-ym-num">{formatNumber(row.total)}</span>,
    },
    {
      id: 'waiting',
      header: t.colWaiting,
      numeric: true,
      value: (row) => row.waiting,
      cell: (row) => <span className="ws-ym-num">{formatNumber(row.waiting)}</span>,
    },
    {
      id: 'decisions',
      header: t.colDecisions,
      numeric: true,
      value: (row) => row.approved,
      cell: (row) => (
        <span className="ws-ym-num">
          {formatNumber(row.approved)} / {formatNumber(row.rejected)}
        </span>
      ),
    },
    {
      id: 'split',
      header: t.colSplit,
      numeric: true,
      value: (row) => row.ownerOnlyCount,
      cell: (row) => (
        <span className="ws-ym-num">
          {formatNumber(row.ownerOnlyCount)} / {formatNumber(row.deputyCount)}
        </span>
      ),
    },
    {
      id: 'median',
      header: t.colMedian,
      numeric: true,
      value: (row) => row.medianTurnaroundMs ?? 0,
      cell: (row) => <span className="ws-ym-num">{formatMeterDuration(row.medianTurnaroundMs, t)}</span>,
    },
    {
      id: 'hint',
      header: t.colHint,
      value: (row) => hintWord(t, row.frictionHint),
      cell: (row) => <StatusBadge tone={toneForHint(row.frictionHint)}>{hintWord(t, row.frictionHint)}</StatusBadge>,
    },
  ]

  return (
    <div className="ws-ym-sec" data-testid="approval-meter-kinds">
      <div className="ws-ym-sec-head">
        <h3>{t.kindsTitle}</h3>
        <p>{t.kindsSubtitle}</p>
      </div>
      <DataTable
        label={t.kindsTitle}
        columns={columns}
        rows={[...rows]}
        rowKey={(row) => row.kind}
      />
    </div>
  )
}

function WeeklyTrend({ buckets, lang, t }: { buckets: readonly WeeklyTrendBucket[]; lang: 'en' | 'vi'; t: MeterWords }) {
  const peak = Math.max(1, ...buckets.map((b) => b.total))

  return (
    <div className="ws-ym-sec" data-testid="approval-meter-trend">
      <div className="ws-ym-sec-head">
        <h3>{t.trendTitle}</h3>
        <p>{t.trendSubtitle}</p>
      </div>
      <div className="ws-ym-legend">
        <span><i className="ws-ym-dot" data-tone="owner" aria-hidden="true" />{t.legendOwner}</span>
        <span><i className="ws-ym-dot" data-tone="deputy" aria-hidden="true" />{t.legendDeputyAuto}</span>
        <span><i className="ws-ym-dot" data-tone="waiting" aria-hidden="true" />{t.legendWaiting}</span>
      </div>
      <ul className="ws-ym-weeks">
        {buckets.map((bucket) => {
          const ownerPct = Math.round((bucket.ownerHandled / peak) * 100)
          const deputyPct = Math.round((bucket.deputyOrAuto / peak) * 100)
          const waitPct = Math.round((bucket.waiting / peak) * 100)
          return (
            <li key={bucket.weekStart} className="ws-ym-week" data-week={bucket.weekStart}>
              <div className="ws-ym-week-top">
                <span>{formatWeekLabel(bucket.weekStart, lang)}</span>
                <b>{formatNumber(bucket.total)}</b>
              </div>
              <div className="ws-ym-track" aria-hidden="true">
                {ownerPct > 0 ? <span className="ws-ym-seg-owner" style={{ inlineSize: `${ownerPct}%` }} /> : null}
                {deputyPct > 0 ? <span className="ws-ym-seg-deputy" style={{ inlineSize: `${deputyPct}%` }} /> : null}
                {waitPct > 0 ? <span className="ws-ym-seg-waiting" style={{ inlineSize: `${waitPct}%` }} /> : null}
              </div>
              <small>
                {t.ownerLabel} {formatNumber(bucket.ownerHandled)} · {t.deputyLabel} {formatNumber(bucket.deputyOrAuto)}
              </small>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
