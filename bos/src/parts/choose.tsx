// origin: kit build.
// Chips     a few ways to narrow a list, each with its count, one tap each. Up to six; more go in FilterMenu.
// PickBar   rows are ticked: how many, take them all, let go, and what to do with them. At the bottom on a phone.
// Fold      one line that opens what is seldom needed, in place. Its summary says what is inside, so most people never open it.
//           Several under one another go in a <div className="ds-folds">: one list, a line between them.
import { useRef, useState, type ReactNode } from 'react'
import { useAfter } from '../hooks/time.ts'
import { ChevronRight, Sun, X } from '../icons/index.ts'
import { formatNumber } from './kit.ts'
import { usePartT } from './words.ts'
import './choose.css'

export interface Chip { value: string; label: ReactNode; count?: number; tone?: 'crit' | 'warn'; disabled?: boolean }

type One = { multi?: false; value: string; onValueChange: (value: string) => void; /** A first chip for no choice: its words. */ all?: string }
type Many = { multi: true; value: readonly string[]; onValueChange: (value: string[]) => void; all?: undefined }

export function Chips(props: { label: string; options: readonly Chip[]; className?: string } & (One | Many)) {
  const { label, options, className } = props
  const on = (v: string) => (props.multi ? props.value.includes(v) : props.value === v)
  const press = (v: string) => {
    if (props.multi) props.onValueChange(props.value.includes(v) ? props.value.filter((x) => x !== v) : [...props.value, v])
    else props.onValueChange(props.value === v && props.all === undefined ? '' : v)
  }
  const shown: readonly Chip[] = !props.multi && props.all !== undefined ? [{ value: '', label: props.all }, ...options] : options
  return (
    <div className={['ds-chips', className].filter(Boolean).join(' ')} role="group" aria-label={label}>
      {shown.map((o) => (
        <button key={o.value} type="button" aria-pressed={on(o.value)} disabled={o.disabled} data-tone={o.tone} data-value={o.value} onClick={() => press(o.value)}>
          {o.label}{o.count === undefined ? null : <small>{formatNumber(o.count)}</small>}
        </button>
      ))}
    </div>
  )
}

export function PickBar({ count, says, total, onAll, onNone, className, children }: {
  count: number
  /** What is ticked, when the count alone does not say it: "Đã chọn 2 phiếu · 1.400.000đ". */
  says?: ReactNode
  /** How many could be ticked, on every page. */
  total?: number
  onAll?: () => void
  onNone: () => void
  className?: string
  /** What to do with them: one or two buttons. */
  children: ReactNode
}) {
  const t = usePartT()
  if (!count) return null
  return (
    <div className={['ds-pickbar', className].filter(Boolean).join(' ')} role="group" aria-label={t('chosen', { n: count })}>
      <button type="button" className="ds-pickbar-x" aria-label={t('letGo')} title={t('letGo')} onClick={onNone}><X size={16} aria-hidden="true" /></button>
      <b role="status">{says ?? t('chosen', { n: formatNumber(count) })}</b>
      {onAll && total !== undefined && total > count ? <button type="button" className="ds-pickbar-all" onClick={onAll}>{t('chooseAll', { n: formatNumber(total) })}</button> : null}
      <span className="ds-pickbar-go">{children}</span>
    </div>
  )
}

export function Fold({ title, says, open, className, children }: {
  title: ReactNode
  /** What is inside, in a few words: "chưa giảm", "2 ghi chú". */
  says?: ReactNode
  /** Open from the start, or from the moment this turns true (something inside now needs an answer). It never closes by itself. */
  open?: boolean
  className?: string
  children: ReactNode
}) {
  const box = useRef<HTMLDetailsElement>(null)
  const [first] = useState(open)
  useAfter(open, 0, () => { if (box.current) box.current.open = true })
  return (
    <details ref={box} className={['ds-fold', className].filter(Boolean).join(' ')} open={first}>
      <summary><ChevronRight size={14} aria-hidden="true" /><span>{title}</span>{says !== undefined ? <small>{says}</small> : null}</summary>
      <div>{children}</div>
    </details>
  )
}

/** An independent choice beside a due date. Native button activation covers touch, Space and Enter. */
export function PlanToggle({ label, name, pressed, onChange, showLabel }: {
  label: string; name: string; pressed: boolean; onChange: (on: boolean) => void; showLabel?: boolean
}) {
  return <button className="ds-plan" type="button" aria-pressed={pressed} title={label} aria-label={label + ': ' + name} onClick={() => onChange(!pressed)}>
    <Sun size={19} aria-hidden="true" />{showLabel ? label : null}
  </button>
}
