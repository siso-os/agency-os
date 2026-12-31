// origin: siso build. One view of a table, whichever shape it has.
import { Suspense, useState } from 'react'
import { useBox } from '../base/box.ts'
import { late } from '../base/late.ts'
import { rowName } from '../base/links.ts'
import { Faces } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { DaysHead, Month } from '../calendar/days.tsx'
import { Diary } from './diary.tsx'
import { Grid } from './grid.tsx'
import { useNarrow, useSheet } from './use-hand.ts'
import { dayKey, list, makeRow, momentAt, onDay, optionOf, setValue, startOf, timeIn } from '../fields/api.ts'
import type { View } from '../base/model.ts'
import { Beside } from './preview.tsx'
import { Board, Cards, Chart, FormView, Timeline, type ViewProps } from './views.tsx'

const Shelf = late(() => import('../stock/shelf.tsx')), Hand = late(() => import('./hand.tsx'))
export function Show(props: ViewProps) {
  const narrow = useNarrow(), [sheet] = useSheet(props.table.id)
  if (narrow && !sheet && props.view.kind === 'grid') return <Suspense fallback={null}><Hand {...props} /></Suspense>
  return BESIDE.has(props.view.kind) && !props.small ? <Beside {...props}><Shape {...props} /></Beside> : <Shape {...props} />
}
/** A press on one of their rows opens it beside them. A grid and a phone's list see to that themselves. */
const BESIDE = new Set<View['kind']>(['board', 'gallery', 'calendar', 'diary', 'timeline'])
function Shape(props: ViewProps) {
  switch (props.view.kind) {
    case 'board': return <Board {...props} />
    case 'gallery': return <Cards {...props} />
    case 'timeline': return <Timeline {...props} />
    case 'chart': return <Chart {...props} />
    case 'form': return <FormView {...props} />
    case 'diary': return <Diary {...props} />
    case 'calendar': return <Dates {...props} />
    case 'shelf': return <Suspense fallback={null}><Shelf {...props} /></Suspense>
    default: return <Grid {...props} />
  }
}
function Dates({ table, view, rows }: ViewProps) {
  const box = useBox(), [at, setAt] = useState(() => Date.now()), field = table.fields.find((one) => one.id === view.date) ?? table.fields.find((one) => one.type === 'date'), mark = table.fields.find((one) => one.type === 'choice'), who = table.fields.find((one) => one.type === 'person')
  if (!field) return null
  return <div className="ws-dates"><DaysHead at={at} onAt={setAt} by="month" /><Month at={at} items={rows.flatMap((row) => { const start = momentAt(row.values[field.id]); return Number.isNaN(start) ? [] : [{ id: row.id, title: rowName(box, row.id), start, all: !timeIn(row.values[field.id]), tone: optionOf(mark, mark && row.values[mark.id])?.tone ?? 'neutral', mark: who ? <Faces ids={list(row.values[who.id]).slice(0, 1)} size={16} /> : undefined, href: to('tables', table.id, 'row', row.id) }] })} onMove={(id, start) => { const row = box.one('row', id); if (row) setValue(box, row, field.id, onDay(row.values[field.id], dayKey(start))) }} onAdd={(start) => go('tables', table.id, 'row', makeRow(box, table, { ...startOf(view), [field.id]: dayKey(start) }).id)} /></div>
}
