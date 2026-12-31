// uihub: siso:bos-report-page
// A monthly report page built to send or print on A4: editorial cover header, the three things that changed, charts with
// one takeaway line each, a summary table, and real @media print breaks with running header and page numbers.
import type { ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { chartValue } from './scales.ts'
import './boards.css'

export interface ReportHighlight {
  id: string
  /** Headline figure: "+18%", "142M ₫", "3 days faster". */
  figure: string
  /** Short title of what changed. */
  title: string
  /** One sentence explaining why it matters. */
  note: string
}

export interface ReportSection {
  id: string
  title: string
  /** The single plain takeaway sentence beneath the section title. */
  takeaway: string
  /** Any chart or visual (TrendChart, ShareChart, RankingBars, etc.). */
  chart: ReactNode
}

export interface ReportTableRow {
  id: string
  label: string
  current: number | null
  previous: number | null
  note?: string
  /** Which way is good news. Refunds and what people owe are better `down`; `none` for a row that is neither. Default `up`. */
  goodWhen?: 'up' | 'down' | 'none'
  money?: boolean
  unit?: string
  percent?: boolean
}

export interface ReportPageProps extends BosCommon {
  /** Organisation or team name shown on the cover and print header. */
  organisation: string
  /** Report title (e.g. "Monthly operating report"). */
  title: string
  /** Period name (e.g. "December 2026"). */
  period: string
  /** Author / owner name. */
  preparedBy?: string
  /** One crisp headline summary on the cover. */
  headline?: string
  /** The three things that changed most. */
  highlights: readonly ReportHighlight[]
  /** Charts with one takeaway line each. */
  sections: readonly ReportSection[]
  /** Optional summary table printed on its own clean block/page. */
  table?: {
    caption: string
    currentLabel: string
    previousLabel: string
    rows: readonly ReportTableRow[]
  }
  /** Optional print callback (defaults to `window.print()`). */
  onPrint?: () => void
}

export function ReportPage({
  organisation,
  title,
  period,
  preparedBy,
  headline,
  highlights,
  sections,
  table,
  onPrint,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: ReportPageProps) {
  const t = useBosT()
  const handlePrint = () => {
    if (onPrint) onPrint()
    else if (typeof window !== 'undefined' && typeof window.print === 'function') window.print()
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('report.label')} height={520}>
      {() => (
        <article className={['bos bos-report', className].filter(Boolean).join(' ')}>
          <div className="bos-report-print-head" aria-hidden="true">
            <span>{organisation} · {title}</span>
            <span>{period}</span>
          </div>

          <header className="bos-report-cover">
            <div className="bos-report-cover-top">
              <div className="bos-report-org">{organisation}</div>
              {!readOnly ? (
                <Button size="sm" variant="outline" className="bos-report-print-btn" onClick={handlePrint}>
                  <Printer aria-hidden="true" />
                  {t('report.print')}
                </Button>
              ) : null}
            </div>
            <h1 className="bos-report-title">{title}</h1>
            <p className="bos-report-period">{period}{preparedBy ? ` · ${t('report.preparedBy', { name: preparedBy })}` : ''}</p>
            {headline ? <p className="bos-report-headline">{headline}</p> : null}
          </header>

          {highlights.length ? (
            <section className="bos-report-block" aria-label={t('report.changes')}>
              <h2 className="bos-report-h2">{t('report.changes')}</h2>
              <ol className="bos-report-highlights">
                {highlights.slice(0, 3).map((item, i) => (
                  <li key={item.id}>
                    <span className="bos-report-hnum bos-num">{formatNumber(i + 1)}</span>
                    <strong className="bos-report-hfig bos-num">{item.figure}</strong>
                    <h3>{item.title}</h3>
                    <p>{item.note}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {sections.length ? (
            <section className="bos-report-sections">
              {sections.map((section) => (
                <div key={section.id} className="bos-report-section">
                  <h2 className="bos-report-h2">{section.title}</h2>
                  <p className="bos-report-takeaway">{section.takeaway}</p>
                  <div className="bos-report-chart">{section.chart}</div>
                </div>
              ))}
            </section>
          ) : null}

          {table && table.rows.length ? (
            <section className="bos-report-block bos-report-table-block">
              <h2 className="bos-report-h2">{table.caption}</h2>
              <div className="bos-report-table-wrap">
                <table className="bos-report-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('report.metric')}</th>
                      <th scope="col" className="num">{table.currentLabel}</th>
                      <th scope="col" className="num">{table.previousLabel}</th>
                      <th scope="col" className="num">{t('report.change')}</th>
                      <th scope="col">{t('report.note')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => {
                      const fmt = (v: number | null) => chartValue(v, { money: row.money, unit: row.unit, percent: row.percent })
                      const delta = row.current != null && row.previous != null ? row.current - row.previous : null
                      const deltaPct = row.current != null && row.previous != null && row.previous !== 0
                        ? `${delta! > 0 ? '+' : delta! < 0 ? '−' : ''}${formatNumber(Math.round(Math.abs(delta! / row.previous) * 1000) / 10)}%`
                        : '—'
                      return (
                        <tr key={row.id}>
                          <th scope="row">{row.label}</th>
                          <td className="num bos-num">{fmt(row.current)}</td>
                          <td className="num bos-num">{fmt(row.previous)}</td>
                          <td className="num bos-num" data-tone={!delta || row.goodWhen === 'none' ? undefined : delta > 0 === (row.goodWhen !== 'down') ? 'good' : 'bad'}>{deltaPct}</td>
                          <td className="note">{row.note ?? '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <footer className="bos-report-foot">
            <span>{organisation} · {period}</span>
            <span>{t('report.generated')}</span>
          </footer>
        </article>
      )}
    </BosFrame>
  )
}
