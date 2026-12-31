// origin: siso build. A project's checkpoints and the records waiting for a date.
import { useState, type PointerEvent } from 'react'
import { GripVertical, Plus, Trash2, X } from 'lucide-react'
import { dayNumber, dayString, delayFor, milestoneGroups, type PlanMilestone } from './plan-days.ts'
import { useBosT } from './say.ts'
import type { PlanItem } from './plan-timeline.tsx'

export function Diamond({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M10 1 19 10 10 19 1 10Z" strokeLinejoin="round" />
  </svg>
}

interface MarkProps {
  item: PlanItem
  before: PlanItem[]
  onChange?: (id: string, marks: PlanMilestone[]) => void
}

export function Milestones({ item, before, onChange }: MarkProps) {
  const t = useBosT(), points = item.milestones ?? []
  const [edit, setEdit] = useState<PlanMilestone>()
  const form = (point?: PlanMilestone) => <form className="bos-timeline-form" key={point?.id ?? 'new'}
    onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const name = String(fields.get('name')).trim(), day = String(fields.get('day'))
      if (!name || dayNumber(day) === undefined || !onChange) return
      const next = { id: point?.id ?? crypto.randomUUID(), name, day }
      onChange(item.id, point ? points.map(old => old.id === point.id ? next : old) : [...points, next])
      event.currentTarget.reset()
      setEdit(undefined)
    }}>
    <input name="name" required pattern=".*\S.*" maxLength={120} aria-label={t('plan.milestone')} placeholder={t('plan.milestone')} defaultValue={point?.name} />
    <input name="day" type="date" required aria-label={t('plan.date')} defaultValue={point?.day ?? (item.span && dayString(item.span.until))} />
    <button type="submit">{point ? t('plan.save') : <><Plus size={15} />{t('plan.addMark')}</>}</button>
    {point && <button type="button" onClick={() => setEdit(undefined)}>{t('plan.cancel')}</button>}
  </form>
  if (!points.length && !onChange) return null
  return <section className="bos-timeline-mark-list" aria-label={t('plan.milestones')}>
    <strong>{t('plan.milestones')}</strong>
    {[...points].sort((a, b) => a.day.localeCompare(b.day)).map(point => {
      const n = dayNumber(point.day)!, missed = delayFor({ from: n, until: n }, before)
      const body = <><Diamond size={13} />{point.name}<time dateTime={point.day}>{point.day}</time></>
      return <div key={point.id}>
        {edit?.id === point.id ? form(point) : onChange ? <div className="bos-timeline-mark-edit">
          <button type="button" onClick={() => setEdit(point)}>{body}</button>
          <button type="button" aria-label={t('plan.erase') + ' · ' + point.name}
            onClick={() => onChange(item.id, points.filter(old => old.id !== point.id))}><Trash2 size={15} /></button>
        </div> : <div className="bos-timeline-mark-edit">{body}</div>}
        {missed && <small>{t('plan.misses', { name: missed.name })}</small>}
      </div>
    })}
    {onChange && !edit && form()}
  </section>
}

export function Diamonds({ item, before, unit, x, shift, open }: MarkProps & {
  unit: number; x: (day: number) => number; shift: number; open: () => void
}) {
  const t = useBosT(), groups = milestoneGroups(item.milestones ?? [], unit)
  return <>{groups.map((group, i) => {
    const day = group.day + shift, name = group.points.map(p => p.name).join(', '), next = groups[i + 1]
    const delay = delayFor({ from: day, until: day }, before)
    const text = name + ' · ' + dayString(day) + (delay ? ' · ' + t('plan.misses', { name: delay.name }) : '')
    const room = next ? (next.day - group.day) * unit - 34 : 172
    return <button key={group.points[0]!.id} type="button" className="bos-timeline-diamond" data-missed={!!delay || undefined}
      style={{ left: x(day) + unit / 2 }} title={text} aria-label={text} onClick={open}>
      <Diamond size={20} />
      {group.points.length > 1 && <b>{group.points.length}</b>}
      {room >= 56 && <span style={{ maxWidth: room }}>{group.points.length > 1 ? t('plan.milestones') : name}{delay && ' · ' + t('plan.misses', { name: delay.name })}</span>}
    </button>
  })}</>
}

export function Undated({ items, today, close, plan, drag, dragging }: {
  items: PlanItem[]; today: number; close: () => void
  plan?: (id: string, day: number) => void
  drag: (event: PointerEvent<HTMLElement>, id: string) => void
  dragging: boolean
}) {
  const t = useBosT(), [date, setDate] = useState(dayString(today)), day = dayNumber(date)
  return <aside className="bos-timeline-drawer" aria-label={t('plan.undated')} data-dragging={dragging || undefined}>
    <div><strong>{t('plan.undated')} · {items.length}</strong>
      <button type="button" aria-label={t('plan.cancel')} onClick={close}><X size={17} /></button></div>
    {plan && items.some(item => !item.locked) && <>
      <small>{t('plan.hint')}</small>
      <input type="date" aria-label={t('plan.date')} value={date} onChange={e => setDate(e.target.value)} />
    </>}
    {items.map(item => <div key={item.id}>
      {plan && !item.locked && <button type="button" className="bos-timeline-grab" aria-label={t('plan.schedule') + ' · ' + item.name}
        onPointerDown={event => drag(event, item.id)} onClick={event => event.currentTarget.closest('aside')?.querySelector('input')?.focus()}><GripVertical size={17} /></button>}
      <a href={item.href}>{item.name}</a>
      {plan && !item.locked && <button type="button" data-plan-date={item.id} disabled={day === undefined}
        onClick={() => day !== undefined && plan(item.id, day)}>{t('plan.plan')}</button>}
    </div>)}
  </aside>
}
