// origin: siso build. What the finder found: asked a moment after the typing stops, and the last rows stay until the next are in.
import { useEffect, useState } from 'react'

export function useFound<Row>(query: string | null, search: (query: string) => Promise<Row[]>): Row[] {
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => {
    if (query === null) return
    let alive = true
    const id = window.setTimeout(() => void search(query).then((found) => { if (alive) setRows(found) }, () => { if (alive) setRows([]) }), query ? 160 : 0)
    return () => { alive = false; window.clearTimeout(id) }
  }, [query, search])
  return rows
}
