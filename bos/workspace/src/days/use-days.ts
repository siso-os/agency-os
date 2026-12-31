// origin: siso build. Somebody's days for the page that shows them: yours, or those of one who shares them with you.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import { useAs } from '../roles/as.ts'
import type { ActiveDay, DaysSource, MyDays } from './days.ts'

const made = new WeakMap<object, DaysSource>()
export function useDays(person: string): { days: ActiveDay[]; shared: number | null; share?: (on: boolean) => void } | null {
  const box = useBox(), looks = useAs(), mine = person === box.me && !looks, [said, setSaid] = useState<{ who: string; is: MyDays } | null>(null)
  const from = async (): Promise<DaysSource | undefined> => { if (box.source.days) return box.source.days; if (!box.demo) return undefined; const had = made.get(box) ?? (await import('./sample.ts')).sampleSource(box); made.set(box, had); return had }
  useEffect(() => { let here = true; void (async () => { const door = looks ? undefined : await from(); if (!door) { if (here) setSaid(null); return } const is = mine ? await door.mine() : await door.of(person).then((days) => days && { days, shared: 1 }); if (here) setSaid(is ? { who: person, is } : null) })().catch(() => { if (here) setSaid(null) }); return () => { here = false } }, [box, person, mine, looks])
  if (said?.who !== person) return null
  return { ...said.is, ...(mine ? { share: (on: boolean) => { void from().then((door) => door?.share(on)).then((is) => { if (is) setSaid({ who: person, is }) }) } } : {}) }
}
