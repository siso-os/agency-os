// origin: siso build. The roster on the first page: who works today or this week, their pictures, and what comes next.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { dayAfter } from '../base/clock.ts'
import { HomeCard } from '../home/card.tsx'
import { todayIn } from './acts.ts'
import { keeps } from './dates.ts'
import { Portrait } from './parts.tsx'
import { spanWords } from './say.ts'
import './card.css'

const useT = words(
  { today: 'at work today', week: 'booked this week', free: 'free this week', now: '{who} today: {what}', next: 'Next {who}, {when}', none: 'No booking ahead' },
  { today: 'làm việc hôm nay', week: 'có lịch tuần này', free: 'rảnh tuần này', now: 'Hôm nay {who}: {what}', next: 'Tiếp theo {who}, {when}', none: 'Chưa có lịch nào phía trước' },
)
export default function TalentCard() {
  const box = useBox(), t = useT(), { lang } = useHouse(), now = useNow(60_000), talents = useAll('talent'), bookings = useAll('booking'), today = todayIn(box, now)
  const { sure, on, week } = useMemo(() => {
    const sure = bookings.filter((one) => one.state === 'sure' && one.until >= today && keeps(one, now)).sort((a, z) => (a.from < z.from ? -1 : 1)), who = (some: typeof sure) => new Set(some.map((one) => one.talent))
    return { sure, on: who(sure.filter((one) => one.from <= today)), week: who(sure.filter((one) => one.from <= dayAfter(today, 6))) }
  }, [bookings, today, now])
  const here = talents.filter((one) => one.state === 'working')
  if (!here.length) return null
  // Whoever works stands first, then whoever is next, then the rest.
  const rank = (id: string) => { const n = sure.findIndex((one) => one.talent === id); return n < 0 ? sure.length : n }, shown = [...here].sort((a, z) => rank(a.id) - rank(z.id) || Number(!!z.photo) - Number(!!a.photo)).slice(0, 4)
  const first = on.size ? sure.find((one) => on.has(one.talent)) : sure[0], name = here.find((one) => one.id === first?.talent)?.stage ?? talents.find((one) => one.id === first?.talent)?.stage ?? ''
  const line = !first ? t.none : (on.size ? t.now : t.next).replace('{who}', name).replace('{what}', first.title || first.client).replace('{when}', spanWords(first, lang))
  const [figure, says] = on.size ? [on.size, t.today] : week.size ? [week.size, t.week] : [here.length, t.free]
  return <HomeCard href={to('talent')} icon="Star:action" hue={262} art={<span className="tal-home">{shown.map((one) => <span key={one.id} data-on={on.has(one.id) || undefined}><Portrait one={one} /></span>)}</span>} figure={String(figure)} says={says} line={line} />
}
