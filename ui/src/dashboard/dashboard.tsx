// origin: siso build: KpiTile, Leaderboard, ProgressRing, ActivityFeed and KanbanBoard, on the kit's formatting, region and theme.
import { getLocale, intlLocale, useLocale } from '../i18n/i18n.ts'
import { zoneFormat } from '../region/region.ts'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { MetricCard } from '../library/blocks/metric-card/metric-card.tsx'
import { Standings } from '../library/platform/leaderboard-rankings.tsx'
import { CompletionMark } from '../library/platform/data-table-cells.tsx'
import { Progress } from '../library/blocks/progress/progress.tsx'
import { Timeline, type TimelineItem } from '../timeline/timeline.tsx'
import type { Tone } from '../status-badge/status-badge.tsx'
import { formatDong, formatDongShort, vnTodayKey } from '../format/format.ts'
import './dashboard.css'
import { kitT, useKitT } from '../i18n/kit.ts'
import { currencyDigits, getRegion } from '../region/region.ts'

/** A headline number that rolls to its value, its change and one line of context. Đồng is shown in triệu (48 tr ₫); any other currency in its whole units (£48,250). */
export function KpiTile({ label, value, money, unit, context, change }: { label: string; value: number; money?: boolean; unit?: string; context: string; change?: string }) {
  const { currency } = getRegion()
  if (money && currency !== 'VND') {
    const parts = new Intl.NumberFormat(intlLocale(getLocale()), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).formatToParts(0)
    const sign = parts.find((p) => p.type === 'currency')?.value ?? currency, before = parts.findIndex((p) => p.type === 'currency') < parts.findIndex((p) => p.type === 'integer')
    return <div className="kit-kpi" title={formatDong(value)}><MetricCard label={label} value={Math.round(value / 10 ** currencyDigits())} prefix={before ? sign : undefined} suffix={before ? undefined : `\u00a0${sign}`} context={context} change={change} /></div>
  }
  const shown = money ? Math.round(value / 1e6) : value
  // No-break spaces: the counter draws the suffix in its own box, where a plain leading space collapses (53tr ₫).
  const suffix = money ? '\u00a0tr\u00a0₫' : unit ? `\u00a0${unit}` : undefined
  return <div className="kit-kpi" title={money ? formatDong(value) : undefined}><MetricCard label={label} value={shown} suffix={suffix} context={context} change={change} /></div>
}

export type { LeaderRow } from '../library/platform/leaderboard-rankings.tsx'

type LeaderboardProps = Omit<ComponentProps<typeof Standings>, 'format'> & { label: string; money?: boolean }

/** Rows stay in the order supplied by the caller. Only rows with an action are buttons. */
export function Leaderboard({ label, money = true, ...props }: LeaderboardProps) {
  const locale = useLocale()
  const format = money ? formatDongShort : new Intl.NumberFormat(intlLocale(locale)).format
  return (
    <section className="kit-leaderboard" aria-label={label || kitT('leaderboard.label')}>
      <Standings {...props} format={format} />
    </section>
  )
}

export interface FeedItem { id: string; at: string | Date; title: ReactNode; detail?: ReactNode; tone?: Tone }
const DAY = { format: (at: Date) => zoneFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(at) }
const TIME = { format: (at: Date) => zoneFormat(intlLocale(getLocale()), { hour: '2-digit', minute: '2-digit' }).format(at) }
function dayWord(key: string, today: string): string {
  const dayBefore = new Date(Date.parse(`${today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)
  if (key === today) return kitT('date.today')
  if (key === dayBefore) return kitT('date.yesterday')
  const [y, m, d] = key.split('-')
  return `${d}/${m}/${y}`
}
/** What happened, newest first, in days (Hôm nay, Hôm qua, dd/mm/yyyy) with the time on each line: alerts, approvals,
 *  receipts. Tones mark what needs a hand (crit, warn); the rest stay quiet. */
export function ActivityFeed({ items, label, today = vnTodayKey(), limit }: { items: FeedItem[]; label: string; today?: string; limit?: number }) {
  const sorted = [...items].sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, limit)
  const days = new Map<string, FeedItem[]>()
  for (const item of sorted) {
    const key = DAY.format(new Date(item.at))
    days.set(key, [...(days.get(key) ?? []), item])
  }
  return (
    <div className="kit-feed" role="feed" aria-label={label}>
      {[...days].map(([key, list]) => (
        <Timeline key={key} label={`${label}, ${dayWord(key, today)}`} heading={dayWord(key, today)}
          items={list.map<TimelineItem>((item) => ({ id: item.id, tone: item.tone, title: item.title, detail: item.detail, aside: <time className="kit-feed-time" dateTime={new Date(item.at).toISOString()}>{TIME.format(new Date(item.at))}</time> }))} />
      ))}
    </div>
  )
}

/** A percentage as a small ring beside its number, for a table cell or a tile's corner. 100% turns ok, under 50 warn. */
export const ProgressRing = CompletionMark

/** A determinate bar with a label and the percentage, counted with the fill: a stock count, an import. */
export function ProgressBar({ value, max = 100, label, showValue = true }: { value: number; max?: number; label?: string; showValue?: boolean }) {
  return <div className="kit-progress"><Progress value={value} max={max} label={label} showValue={showValue} /></div>
}

export interface KanbanCard { id: string; title: ReactNode; meta?: ReactNode; amount?: number; badge?: ReactNode; tone?: Tone; draggable?: boolean }
/** A lane's title is words unless the caller says it draws something there: who reads it back gets what they put in. */
export interface KanbanLane<Title extends ReactNode = string> { id: string; title: Title; cards: KanbanCard[]; tone?: Tone; empty?: string; /** How many cards it should hold; the count says so and warns past it. */ limit?: number }
/** Work in columns by state. Cards open their record; an optional onMove asks the owner to persist a drag.
 *  Existing boards without onMove keep their record-specific transition actions. */
export function KanbanBoard<Title extends ReactNode = string>({ lanes, label, onOpen, onMove }: { lanes: KanbanLane<Title>[]; label: string; onOpen?: (card: KanbanCard, lane: KanbanLane<Title>) => void; onMove?: (card: KanbanCard, lane: KanbanLane<Title>) => void }) {
  const t = useKitT()
  const id = useId()
  return (
    <div className="kit-kanban" role="region" aria-label={label}>
      {lanes.map((lane) => {
        const total = lane.cards.reduce((sum, c) => sum + (c.amount ?? 0), 0)
        return (
          <section key={lane.id} className="kit-lane" data-lane={lane.id} data-tone={lane.tone ?? 'quiet'} aria-labelledby={`${id}-${lane.id}`}
            onDragOver={onMove ? e => e.preventDefault() : undefined}
            onDrop={onMove ? e => {
              e.preventDefault();
              const card = lanes.flatMap(l => l.cards).find(c => c.id === e.dataTransfer.getData('text/x-kit-task'));
              if (card?.draggable !== false && card && !lane.cards.includes(card)) onMove(card, lane);
            } : undefined}>
            <header className="kit-lane-head">
              <h4 id={`${id}-${lane.id}`}>{lane.title}</h4>
              <span className="kit-lane-count" data-over={lane.limit != null && lane.cards.length > lane.limit ? '' : undefined}>{lane.cards.length}{lane.limit != null ? ` / ${lane.limit}` : ''}</span>
              {total ? <span className="kit-lane-total">{formatDongShort(total)}</span> : null}
            </header>
            {lane.cards.length ? (
              <ol className="kit-lane-cards">
                {lane.cards.map((card) => {
                  const body = (
                    <>
                      <span className="kit-card-title">{card.title}</span>
                      {card.meta ? <span className="kit-card-meta">{card.meta}</span> : null}
                      {card.amount != null || card.badge ? (
                        <span className="kit-card-foot">{card.badge}{card.amount != null ? <span className="kit-card-amount">{formatDong(card.amount)}</span> : null}</span>
                      ) : null}
                    </>
                  )
                  return (
                    <li key={card.id} className="kit-card" data-tone={card.tone}>
                      {onOpen ? <button type="button" data-card={card.id} draggable={!!onMove && card.draggable !== false}
                        onDragStart={onMove ? e => { e.dataTransfer.setData('text/x-kit-task', card.id); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                        onClick={() => onOpen(card, lane)}>{body}</button> : <div>{body}</div>}
                    </li>
                  )
                })}
              </ol>
            ) : <p className="kit-lane-empty">{lane.empty ?? t('lane.empty')}</p>}
          </section>
        )
      })}
    </div>
  )
}
