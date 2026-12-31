// origin: kit build.
// Steps      where one piece of work is: what is done, what is being done, what comes after. One line on a desk; on a phone
//            the step now, in words, and a mark for each of the others. `stack` draws them down the page with who and when.
// NextStep   what to offer the moment something is finished: it says what happened and puts the next thing under the
//            person's hand, so nobody has to know which menu comes next.
import { useRef, type ReactNode } from 'react'
import { useFocusOn } from '../hooks/page.ts'
import { Check, X } from '../icons/index.ts'
import { usePartT } from './words.ts'
import './steps.css'

export type StepState = 'done' | 'now' | 'next' | 'stopped'
export interface StepItem {
  id: string
  /** One to three words. */
  label: string
  state: StepState
  /** Who and when, or what is missing. Drawn by `stack`, else the step's title. */
  note?: ReactNode
  onClick?: () => void
}

export function Steps({ items, label, stack, className }: { items: readonly StepItem[]; label: string; stack?: boolean; className?: string }) {
  const t = usePartT()
  const at = Math.max(0, items.findIndex((s) => s.state === 'now' || s.state === 'stopped'))
  const all = items.every((s) => s.state === 'done')
  const now = all ? items[items.length - 1] : items[at]
  return (
    <div className={['ds-steps', className].filter(Boolean).join(' ')} data-stack={stack || undefined}>
      <ol aria-label={label}>
        {items.map((s, i) => {
          const inside = <>
            <i aria-hidden="true">{s.state === 'done' ? <Check size={12} strokeWidth={3} /> : s.state === 'stopped' ? <X size={12} strokeWidth={3} /> : i + 1}</i>
            <span>{s.label}<span className="sr-only"> ({t(`state.${s.state}`)})</span>{stack && s.note ? <small>{s.note}</small> : null}</span>
          </>
          return (
            <li key={s.id} data-state={s.state} aria-current={s.state === 'now' ? 'step' : undefined}>
              {s.onClick ? <button type="button" onClick={s.onClick} title={typeof s.note === 'string' ? s.note : undefined}>{inside}</button> : <span title={typeof s.note === 'string' ? s.note : undefined}>{inside}</span>}
            </li>
          )
        })}
      </ol>
      {!stack && now ? <p aria-hidden="true"><b>{now.label}</b> {t('step', { n: (all ? items.length - 1 : at) + 1, of: items.length })}</p> : null}
    </div>
  )
}

export function NextStep({ title, value, note, focus = true, className, children }: {
  /** What just happened, past tense: "Đã bán". */
  title: ReactNode
  /** The figure worth reading again: the total, the document's number. */
  value?: ReactNode
  note?: ReactNode
  /** Put the cursor on the first button, so Enter goes on. */
  focus?: boolean
  className?: string
  /** One to three buttons, the usual one first (filled), the others outline. */
  children: ReactNode
}) {
  const go = useRef<HTMLDivElement>(null)
  // After a moment: the Enter that finished the work must not press the next button too.
  useFocusOn(focus, () => go.current?.querySelector<HTMLElement>('button, a'), 350)
  return (
    <section className={['ds-next', className].filter(Boolean).join(' ')} role="status">
      <span className="ds-next-mark" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>
      <div className="ds-next-said"><b>{title}</b>{value !== undefined ? <strong>{value}</strong> : null}{note ? <small>{note}</small> : null}</div>
      <div ref={go} className="ds-next-go">{children}</div>
    </section>
  )
}
