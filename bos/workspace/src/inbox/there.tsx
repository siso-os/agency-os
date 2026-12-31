// origin: siso build. The clock of a customer who lives by another one, in a line under their name: theirs, ours, and whether they sleep.
import { useNow } from '@siso-blocks/bos'
import { Globe, MessageCircle, Moon } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Thread } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { wall } from '../calendar/times.ts'
import { askHour, clockSays, hourOf, oursNow, useThere } from './there-says.ts'
import { cityOf, clocksOf, thereOf } from './there.ts'
import { toLine } from './use-inbox.ts'
import './there.css'

export function TheirClock({ thread }: { thread: Thread }) {
  const box = useBox(), t = useThere(), now = useNow(30_000), many = clocksOf(thread.who.phone ?? ''); useHouse(); useAll('site')
  const one = thereOf(box, thread.who, now)
  if (!one) return null
  const line = <><b>{clockSays(one)}</b> {t.there}<span>{oursNow(box, now)} {t.here}</span></>
  return (
    <p className="ws-there" data-night={one.night}>
      {one.night === 'no' ? <Globe aria-hidden="true" /> : <Moon aria-hidden="true" />}
      {many.length > 1 ? <Pop label={t.which} trigger={<button type="button" className="ws-there-which" title={t.which}>{line}</button>} className="ws-menu">{(close) => many.map((zone) => <button key={zone} type="button" aria-pressed={thread.who.zone === zone} onClick={() => { box.patch('thread', thread.id, { who: { ...thread.who, zone: thread.who.zone === zone ? undefined : zone } }); close() }}><span>{cityOf(zone)}</span><small>{hourOf(wall(now, zone))}</small></button>)}</Pop> : <span className="ws-there-which">{line}</span>}
      <button type="button" className="ws-quiet" onClick={() => { askHour(box, thread, one, now); toLine() }}><MessageCircle aria-hidden="true" />{one.ask ? t.ask : t.offer}</button>
    </p>
  )
}
