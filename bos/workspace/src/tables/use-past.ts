// origin: siso build. The history of one row, asked for again whenever the row has changed and that has been kept.
import { useEffect, useState } from 'react'
import { useBox, useSaving } from '../base/box.ts'
import type { Change, Row } from '../base/model.ts'
import { seenHere } from './past.ts'

export function usePast(row: Row): Change[] | null {
  const box = useBox(), saving = useSaving().state, [past, setPast] = useState<{ id: string; changes: Change[] } | null>(null)
  useEffect(() => {
    if (saving === 'saving') return
    let on = true
    const own = () => { if (on) setPast({ id: row.id, changes: seenHere(box, row.id) }) }
    if (box.source.steps) void box.source.steps(row.id).then((changes) => { if (on) setPast({ id: row.id, changes }) }, own); else own()
    return () => { on = false }
  }, [box, row, saving])
  return past?.id === row.id ? past.changes : null
}
