import './timeline.css'
import { PlanLinks, PlanTimeline } from '@siso-blocks/bos'
import { useBox } from '../base/box.ts'
import type { Row, Table, View } from '../base/model.ts'
import { Faces, Tag } from '../base/parts.tsx'
import { groupsOf, viewsOf } from '../fields/api.ts'
import { usePlan, usePlanWords } from './use-plan.tsx'
import type { ViewProps } from './views.tsx'

export function Timeline({ table, view, rows, small }: ViewProps) {
  const box = useBox(), t = usePlanWords(), { date, ...plan } = usePlan(table, view)
  if (!date) return <p className="ws-none">{t.noDate}</p>
  const groups = groupsOf(box, table, table.fields.find(field => field.id === view.group), rows, t.none, false)
    .map(group => ({ ids: group.rows.map(row => row.id), label: !view.group ? null : group.choice ? <Tag choice={group.choice} dot /> : group.person ? <Faces ids={[group.person]} names /> : group.label }))
  return <PlanTimeline {...plan} groups={groups} className={small ? 'bos-timeline-embed' : undefined} />
}

export function RowDependencies({ table, row }: { table: Table; row: Row }) {
  const box = useBox(), view = viewsOf(table, box.me).find(one => one.kind === 'timeline')
  return view && !row.bin ? <Links table={table} view={view} id={row.id} /> : null
}
function Links({ table, view, id }: { table: Table; view: View; id: string }) {
  const plan = usePlan(table, view)
  return plan.date ? <PlanLinks {...plan} id={id} /> : null
}
