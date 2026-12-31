// origin: siso build. The day's report, live: what is seen of a day, and the clock it closes by.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Seen } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { isAbove, isOwner } from '../base/line.ts'
import { seenOf } from './day.ts'

export function useClock() { const box = useBox(), house = useHouse(), now = useNow(60_000); return { now, today: dayIn(now, zoneOf(box)), rule: house.daily, zone: house.zone } }
/** Whose days somebody reads beside their own: everybody's for an owner, and those under them for whoever leads. */
export function useBelow() { const box = useBox(), people = useAll('person'), me = box.me, own = isOwner(box.one('person', me)); return useMemo(() => new Set(people.filter((one) => !one.agent && one.id !== me && (own || isAbove(box, me, one.id))).map((one) => one.id)), [box, people, me, own]) }
export function useSeen(who: string, day: string, now: number): Seen[] {
  const box = useBox(), all = [useAll('shift'), useAll('order'), useAll('turn'), useAll('call'), useAll('round'), useAll('case'), useAll('row'), useAll('table'), useAll('thread'), useAll('house'), useAll('bill'), useAll('payment'), useAll('share'), useAll('week'), useAll('trip'), useAll('batch')] as const
  return useMemo(() => seenOf(box, who, day, now), [box, who, day, now, ...all])
}
