// origin: siso build. Who is on air, on the first page: how many watch as a line, else who is on next.
import { useMemo } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { count, to, words } from '../base/words.ts'
import { Bare, CardPeople, CardLine, HomeCard } from '../home/card.tsx'
import { clockInZone, currentViewers, isLiveShow, next24Hours, viewerCurveOf } from './shows.ts'
import { useShowClock } from './use-clock.ts'

const useT = words(
  { air: 'on air', watch: 'watches now|watch now', next: 'shows in 24 hours', at: '{who} at {time}', none: 'Nobody is on air' },
  { air: 'đang phát', watch: 'người đang xem', next: 'buổi trong 24 giờ', at: '{who} lúc {time}', none: 'Chưa ai lên sóng' },
)
export default function ShowsCard() {
  const box = useBox(), t = useT(), house = useHouse(), shows = useAll('show'), people = useAll('person'), now = useShowClock(), zone = house.zone || 'UTC'
  const live = useMemo(() => shows.filter(isLiveShow), [shows]), next = useMemo(() => (live.length ? [] : next24Hours(shows, now, zone)), [shows, live, now, zone])
  const hosts = useMemo(() => [...new Set((live.length ? live : next.map((one) => one.show)).flatMap((one) => one.on))].flatMap((id) => { const one = box.one('person', id); return one ? [one] : [] }), [box, live, next, people])
  const seen = live.map((one) => currentViewers(one).value).filter((one): one is number => one !== null), curve = live.length === 1 ? viewerCurveOf(live[0]!) : null
  const art = curve && curve.points.length > 3 ? <CardLine points={curve.points.map((one) => ({ at: String(one.at), now: one.viewers, before: 0 }))} /> : hosts.length ? <CardPeople who={hosts} /> : <Bare id="shows" />
  if (live.length) return <HomeCard of={['show']} href={to('shows')} icon="Video:crit" hue={12} art={art} figure={String(live.length)} says={t.air} line={seen.length ? count(seen.reduce((a, z) => a + z, 0), t.watch) : hosts.map((one) => one.name).join(', ')} />
  const soon = next[0]
  return <HomeCard of={['show']} href={to('shows')} icon="Video:action" hue={300} art={art} figure={String(next.length)} says={t.next} line={soon ? t.at.replace('{who}', hosts[0]?.name ?? soon.show.title).replace('{time}', clockInZone(soon.start, zone)) : t.none} />
}
