// origin: siso build. What the three pages of time share: picking the work an hour went to, and stepping from week to week.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { getLocale, intlLocale } from '@siso-blocks/bos/ui'
import type { ReactElement } from 'react'
import type { Box } from '../base/box.ts'
import { useBox } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { doneOf, isDone, list } from '../fields/values.ts'
import { daysOn, span } from './hours.ts'

const useT = words({ on: 'What are you on?', before: 'The week before', after: 'The week after', this: 'This week' }, { on: 'Bạn đang làm gì?', before: 'Tuần trước', after: 'Tuần sau', this: 'Tuần này' })

/** Open rows of every table that has a finished state, yours first: whatever this business calls its work. */
const openWork = (box: Box) => box.all('table').filter(doneOf).flatMap((table) => { const who = table.fields.filter((one) => one.type === 'person'); return box.all('row').filter((row) => row.table === table.id && !row.bin && !isDone(table, row)).map((row) => ({ id: row.id, label: rowName(box, row.id), group: table.name, mark: <Glyph icon={table.icon} size={16} />, mine: who.some((field) => list(row.values[field.id]).includes(box.me)) ? 0 : 1, order: table.order })) }).sort((a, z) => a.order - z.order || a.mine - z.mine)
export function PickWork({ value, onPick, trigger }: { value?: string; onPick: (id: string | undefined) => void; trigger: ReactElement }) {
  const box = useBox(), t = useT()
  return <Pop label={t.on} trigger={trigger}>{(close) => <PickList label={t.on} items={openWork(box)} chosen={value ? [value] : []} onPick={(id) => { onPick(id === value ? undefined : id); close() }} />}</Pop>
}
export function WeekStep({ monday, now, onStep, ahead }: { monday: number; now: number; /** Weeks to come can be looked at too. */ ahead?: boolean; onStep: (monday: number) => void }) {
  const t = useT()
  return <span className="ws-week-step"><button type="button" aria-label={t.before} onClick={() => onStep(daysOn(monday, -7))}><ChevronLeft aria-hidden="true" /></button><b>{monday === now ? t.this : span(monday, daysOn(monday, 6))}</b><button type="button" aria-label={t.after} disabled={!ahead && monday >= now} onClick={() => onStep(daysOn(monday, 7))}><ChevronRight aria-hidden="true" /></button></span>
}
