// origin: siso build. What the pages of work agreed by the month read, anew when something of it changes: every customer with this month counted.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import type { Monthly } from './kinds.ts'
import { isOver, monthOf, paceOf, tallyOf, termOn, todayOf, type Pace, type Tally } from './deal.ts'
import { roomOf } from './room.ts'
import { waitsOf, type DealWait } from './waits.ts'
import { workFor, type Work } from './work.ts'

export interface Line { one: Monthly; work: Work[]; tally?: Tally; pace: Pace; waits: DealWait[]; ended: boolean }
export function useDeals() {
  const box = useBox(), now = useNow(60_000), today = todayOf(box, now), deals = useAll('deal'), rows = useAll('row'), tables = useAll('table'), shifts = useAll('shift'), weeks = useAll('week'), pieces = useAll('commission'), jobs = useAll('errand'), visits = useAll('visit'), days = useAll('day'), threads = useAll('thread')
  const lines = useMemo(() => {
    const worst = (line: Line) => (line.pace.is === 'over' ? 0 : line.pace.is === 'will' ? 1 : line.waits.length ? 2 : 3)
    return deals.map((one): Line => { const work = workFor(box, one, termOn(one, today).unit, now), tally = tallyOf(one, work, monthOf(today)); return { one, work, ...(tally ? { tally } : {}), pace: tally ? paceOf(box, one, tally, today) : { is: 'none' }, waits: waitsOf(box, one, now), ended: isOver(one, today) } }).sort((a, z) => worst(a) - worst(z) || a.one.who.localeCompare(z.one.who))
  }, [box, now, today, deals, rows, tables, shifts, weeks, pieces, jobs, visits, days, threads])
  return { today, now, lines }
}
export function useRoom() {
  const box = useBox(), now = useNow(300_000), people = useAll('person'), deals = useAll('deal'), leave = useAll('leave'), days = useAll('day'), duties = useAll('duty')
  return useMemo(() => roomOf(box, now), [box, now, people, deals, leave, days, duties])
}
