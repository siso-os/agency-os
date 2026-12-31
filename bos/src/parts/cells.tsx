// origin: kit build. The three things every row says, written one way everywhere:
//   Person   who: a name, under it a phone or a role, portrait before it when a face helps to tell people apart.
//   When     since when: "5 phút", "hôm qua 14:20", "12/12/2026"; the full time is its title. It keeps itself true.
//   Amount   how much: the amount, under it the part that matters more (what is still owed, the old price struck out).
//   Sums     how an amount came about: one line a part, the total last.
import { portraitOf } from '@siso-blocks/ui'
import { useSyncExternalStore, type ReactNode } from 'react'
import { Money, formatNumber, formatVnDate, formatVnDateTime, useLocale, vnDateKey } from './kit.ts'
import { MINUTE, ticks, watchMinute } from './minute.ts'
import { partT, usePartT } from './words.ts'
import './cells.css'

/** "Nguyễn Thị Hoa" is TH: the last two words, as people are called here; one word gives one letter. */
export function initials(name: string): string {
  const words = name.replace(/\(.*?\)/g, ' ').split(/[\s.]+/).filter((w) => /\p{L}/u.test(w))
  return words.slice(-2).map((w) => [...w.replace(/[^\p{L}]/gu, '')][0]?.toLocaleUpperCase('vi') ?? '').join('')
}

export function Person({ name, hint, face, className }: { name: string; hint?: ReactNode; /** Initials, or a small picture. */ face?: boolean | ReactNode; className?: string }) {
  return (
    <span className={['ds-person', className].filter(Boolean).join(' ')}>
      {face === true ? <span className="ds-person-face" aria-hidden="true"><img src={portraitOf(name)} alt="" /></span> : face || null}
      <span className="ds-person-main"><span title={name}>{name}</span>{hint ? <small>{hint}</small> : null}</span>
    </span>
  )
}

/** The words of `When`, for a title or a message. */
export function ago(at: string | Date, now: number = Date.now()): string {
  const day = typeof at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(at)
  const then = new Date(day ? `${at}T12:00:00+07:00` : at)
  if (Number.isNaN(then.getTime())) return '—'
  const iso = then.toISOString()
  const key = vnDateKey(then)
  if (key === vnDateKey(new Date(now))) {
    if (day) return partT('today')
    const minutes = Math.floor((now - then.getTime()) / MINUTE)
    if (minutes >= 0 && minutes < 1) return partT('now')
    if (minutes >= 0 && minutes < 60) return partT('minutes', { n: minutes })
    if (minutes >= 0) return partT('hours', { n: Math.floor(minutes / 60) })
    return clockOf(iso)
  }
  if (key === vnDateKey(new Date(now - 86_400_000))) return partT('yesterday', { time: day ? '' : clockOf(iso) }).trim()
  return formatVnDate(iso)
}
const clockOf = (iso: string) => formatVnDateTime(iso).slice(-5)

export function When({ at, form = 'ago', late, className }: {
  at: string | Date | null | undefined
  /** ago (default): how long since; day: the date; time: date and hour. */
  form?: 'ago' | 'day' | 'time'
  /** Waiting too long: red. */
  late?: boolean
  className?: string
}) {
  useLocale()
  useSyncExternalStore(form === 'ago' ? watchMinute : none, ticks, () => 0)
  if (!at) return <span className={className}>—</span>
  const iso = typeof at === 'string' ? at : at.toISOString()
  return <time className={['ds-when', className].filter(Boolean).join(' ')} dateTime={iso} data-late={late || undefined} title={form === 'time' ? undefined : formatVnDateTime(iso)}>
    {form === 'ago' ? ago(at) : form === 'day' ? formatVnDate(iso) : formatVnDateTime(iso)}
  </time>
}
const none = () => () => {}

export function Amount({ value, was, note, tone, strong, hidden, className }: {
  value: number | null | undefined
  /** The price before: struck out, smaller. */
  was?: number | null
  /** Under it, short: "còn nợ 2.000.000 ₫". */
  note?: ReactNode
  /** The colour of the note: red for what is wrong, green for what came in. */
  tone?: 'crit' | 'warn' | 'ok'
  strong?: boolean
  /** The viewer may not see it (the server already left it out). */
  hidden?: boolean
  className?: string
}) {
  const t = usePartT()
  const cut = was != null && value != null && was !== value && !hidden
  return (
    <span className={['ds-amount', className].filter(Boolean).join(' ')} data-strong={strong || undefined}>
      <Money value={value} hidden={hidden} />
      {cut ? <s title={t('was')}><Money value={was} /></s> : null}
      {note ? <small data-tone={tone}>{note}</small> : null}
    </span>
  )
}

export interface SumRow { id: string; label: ReactNode; value: number | ReactNode; /** Drawn as "− 50.000 ₫". */ minus?: boolean; note?: ReactNode }

export function Sums({ rows, total, totalLabel, className }: { rows: readonly (SumRow | false | null | undefined)[]; total?: number | ReactNode; totalLabel?: ReactNode; className?: string }) {
  const t = usePartT()
  const draw = (v: number | ReactNode, minus?: boolean) => (typeof v === 'number' ? <Money value={minus ? -Math.abs(v) : v} /> : v)
  return (
    <dl className={['ds-sums', className].filter(Boolean).join(' ')}>
      {rows.filter((r): r is SumRow => !!r).map((r) => <div key={r.id}><dt>{r.label}{r.note ? <small>{r.note}</small> : null}</dt><dd>{draw(r.value, r.minus)}</dd></div>)}
      {total !== undefined ? <div data-total=""><dt>{totalLabel ?? t('total')}</dt><dd>{draw(total)}</dd></div> : null}
    </dl>
  )
}

export interface Figure {
  id: string
  label: ReactNode
  value: ReactNode
  /** The same figure in the period before: draws "▲ 12%". */
  was?: number | null
  /** The figure as a number, needed with `was`. */
  is?: number | null
  /** More is worse (debt, returns): a rise is red. */
  lessIsGood?: boolean
  /** Only for a figure that asks for something. */
  tone?: 'crit' | 'warn'
  onClick?: () => void
  /** Its part of the page is what is shown now. */
  on?: boolean
}

/** The few numbers a screen opens with, on one line, the number then its name. Under 768 px they wrap two to a row:
 *  nothing is hidden past the edge. A figure with onClick is a button to the rows it counts. */
export function Figures({ items, label, loading, className }: { items: readonly (Figure | false | null | undefined)[]; label?: string; loading?: boolean; className?: string }) {
  const t = usePartT()
  const shown = items.filter((x): x is Figure => !!x)
  if (!shown.length) return null
  return (
    <div className={['ds-figs', className].filter(Boolean).join(' ')} role="group" aria-label={label} aria-busy={loading || undefined}>
      {shown.map((f) => {
        const by = !loading && f.is != null && f.was != null && f.was !== 0 ? Math.round(((f.is - f.was) / Math.abs(f.was)) * 100) : null
        const inside = <>
          <b data-tone={f.tone}>{loading ? <i className="ds-figs-wait" aria-hidden="true" /> : f.value}</b>
          <span>{f.label}</span>
          {by ? <small data-way={(by > 0) !== !!f.lessIsGood ? 'good' : 'bad'} aria-label={t(by > 0 ? 'up' : 'down', { n: formatNumber(Math.abs(by)) })}>{by > 0 ? '▲' : '▼'} {formatNumber(Math.abs(by))}%</small> : null}
        </>
        return f.onClick
          ? <button key={f.id} type="button" className="ds-fig" aria-pressed={f.on === undefined ? undefined : f.on} disabled={loading} onClick={f.onClick}>{inside}</button>
          : <div key={f.id} className="ds-fig">{inside}</div>
      })}
    </div>
  )
}
