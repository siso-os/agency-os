// origin: siso build. The part of the day it is, kept up while the page stands, and what the shift desk is made of, read again whenever a piece of it changes.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { partNow, type At } from './shifts.ts'

export function useDesk(): { now: number; at: At; beat: unknown } {
  const box = useBox(), house = useHouse(), now = useNow(15_000), desk = useAll('desk'), cover = useAll('cover'), duty = useAll('duty'), person = useAll('person'), leave = useAll('leave'), thread = useAll('thread'), turn = useAll('turn'), handover = useAll('handover')
  // One value that is another as soon as any of them is.
  const beat = useMemo(() => ({}), [house, now, desk, cover, duty, person, leave, thread, turn, handover])
  return { now, at: partNow(box, now), beat }
}
