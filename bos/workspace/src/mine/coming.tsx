// uihub: siso:task-row
import type { ReactNode } from 'react'
import { useBox } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Row, Table } from '../base/model.ts'
import { daysTo, when, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { TaskRow, rowWork, useTaskRows } from './task-row.tsx'

const useT = words({ late: 'late', today: 'Today' }, { late: 'trễ', today: 'Hôm nay' })
export default function Coming({ due, empty }: { empty: ReactNode; due: { row: Row; table: Table; at: number }[] }) {
  const t = useT(), box = useBox(), has = useHas(), { show } = useTaskRows()
  const rows = due.slice(0, 6).map(({ table, row, at }) => ({ ...rowWork(box, table, row), time: String(at) }))
  const visible = show(rows)
  if (!visible.length) return empty
  return <ul className="ws-due">{visible.map(props => {
    const { one, leaving } = props, at = Number(one.time), off = daysTo(at)
    const body = <><span className="ws-task-name">{one.title}</span><small><Glyph icon={one.table!.icon} size={14} />{one.where}</small></>
    return <li key={one.key} data-task-leaving={leaving || undefined} inert={leaving}>
      <TaskRow {...props}>
        {has('tables') ? <a href={one.href}>{body}</a> : <span>{body}</span>}
        <time data-late={off < 0 || undefined}>{off < 0 ? `${-off} d ${t.late}` : when(at + (off === 0 ? 0 : 43_200_000)).replace(/^\d\d:\d\d.*$/, t.today)}</time>
      </TaskRow>
    </li>
  })}</ul>
}
