// origin: siso build. The keys of a customer's own page, as the server gives them out: a link, who is in, and everybody out.
import { useCallback, useEffect, useState } from 'react'
import type { Source } from '../base/model.ts'

export function useLatch(doors: Source['trade'], row: string) {
  const [all, setAll] = useState<{ row: string; link: string; until: number }>(), /** Never the link of somebody else, whoever the page speaks of now. */ made = all?.row === row ? all : undefined, [inside, setInside] = useState<{ at: number; on: string }[]>([]), [busy, setBusy] = useState(false), [wrong, setWrong] = useState('')
  const look = useCallback(async () => { if (doors) setInside(await doors.inside(row).catch(() => [])) }, [doors, row])
  useEffect(() => { let on = true; void doors?.inside(row).then((all) => { if (on) setInside(all) }, () => {}); return () => { on = false } }, [doors, row])
  const run = (work: () => Promise<unknown>) => { setBusy(true); setWrong(''); void work().catch((error: unknown) => setWrong(error instanceof Error ? error.message : String(error))).finally(() => setBusy(false)) }
  return { made, inside, busy, wrong, make: () => { run(async () => { setAll({ row, ...(await doors!.link(row)) }) }) }, shut: (then: () => void) => { run(async () => { await doors!.shut(row); setAll(undefined); await look(); then() }) } }
}
