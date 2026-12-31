// origin: siso build. Under the name: one short sentence for this moment of the day (`moment.ts`), and the day so far.
import { useMemo } from 'react'
import { Newspaper, Play } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { useQuietSince } from '../base/reading.ts'
import { Unread } from '../base/reading.tsx'
import { to, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { useHourHere } from '../base/turn.ts'
import { momentSays } from './moment.ts'
import { useLast } from './use-last.ts'

const useT = words({ day: 'Watch the day', paper: 'Read the paper' }, { day: 'Xem lại hôm nay', paper: 'Đọc báo sáng' })
export function useMoment() {
  const box = useBox(), { lang } = useHouse(), now = useNow(60_000), last = useLast(box.me), rows = useAll('row'), days = useAll('day'), duties = useAll('duty'), leaves = useAll('leave')
  return useMemo(() => momentSays(box, lang, now, last), [box, lang, now, last, rows, days, duties, leaves])
}
export function Now() {
  const t = useT(), has = useHas(), { words: says, nothing } = useMoment(), since = useQuietSince(), morning = useHourHere() < 12
  // The day is played back once there is something of it to see; until noon yesterday is what counts.
  return <p className="ws-hero-says">{nothing && since !== null ? <Unread since={since} plain /> : <span>{says}</span>}{morning ? (has('paper') ? <a href={to('paper')}><Newspaper aria-hidden="true" />{t.paper}</a> : null) : has('story') ? <a href={to('story')}><Play aria-hidden="true" />{t.day}</a> : null}</p>
}
