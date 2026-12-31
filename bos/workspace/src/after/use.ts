// origin: siso build. What the pages after a sale read, anew when something in it changes.
import { useEffect, useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { dayAfter, dayIn, zoneOf } from '../calendar/times.ts'
import { sendKept } from '../till/kept.ts'
import { careOf, isDue } from './care.ts'
import { stillOn, whenOf } from './errand.ts'
import { isOpen } from './claim.ts'

/** What was done at a customer's without signal, and the page was closed before it came through. */
export function useUnsent() { const box = useBox(); useEffect(() => { if (box.source.rules) sendKept(box) }, [box]) }
export function useAfter() {
  const box = useBox(), now = useNow(60_000), claims = useAll('claim'), errands = useAll('errand'), cares = useAll('care'), orders = useAll('order'), days = useAll('day'), rows = useAll('row'), returns = useAll('returnRequest'), on = dayIn(now, zoneOf(box))
  return useMemo(() => {
    const week = dayAfter(on, 7), care = careOf(box, on), day = (id: string) => { const one = box.one('day', id); return one ? dayIn(one.start, zoneOf(box)) : '' }
    const visits = errands.map((one) => ({ one, day: day(one.day), start: whenOf(box, one)?.start ?? one.at })).sort((a, z) => Number(stillOn(z.one)) - Number(stillOn(a.one)) || (stillOn(a.one) ? a.start - z.start : z.start - a.start))
    const openRet = (state: string) => state === 'asked' || state === 'approved'
    const sortedReturns = [...returns].sort((a, z) => Number(openRet(z.state)) - Number(openRet(a.state)) || z.at - a.at)
    return { today: on, claims: [...claims].sort((a, z) => Number(isOpen(z)) - Number(isOpen(a)) || z.at - a.at), visits, soon: visits.filter(({ one, day: at }) => stillOn(one) && at >= on && at < week), care, due: care.filter(isDue), returns: sortedReturns,
      /** How many of each wait for somebody, as the tabs say it. */
      waits: { claims: claims.filter((one) => one.state === 'asked').length, returns: returns.filter((one) => openRet(one.state)).length, visits: visits.filter(({ one, day: at }) => at === on && ['open', 'going', 'there'].includes(one.state)).length } }
  }, [box, on, claims, errands, cares, orders, days, rows, returns])
}
export type After = ReturnType<typeof useAfter>
/** Without a signal: what is written down is kept in the browser and goes out by itself. */
export function useSignal(): boolean {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => { const heard = () => setOn(navigator.onLine); addEventListener('online', heard); addEventListener('offline', heard); return () => { removeEventListener('online', heard); removeEventListener('offline', heard) } }, [])
  return on
}
