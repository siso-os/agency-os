// origin: siso build. Films and pictures on the first page: the newest pieces as prints, and how many wait for whoever looks.
import { useBox, useAll, useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { Picture } from '../base/picture.tsx'
import { Bare, HomeCard } from '../home/card.tsx'
import { isLate, isWaitingOn, stillOf } from './engine.ts'
import './card.css'

const useT = words(
  { wait: 'wait for you|waits for you', make: 'in the making', out: 'out', late: '{name} is late', next: 'Next: {name}', last: 'Newest: {name}' },
  { wait: 'chờ bạn', make: 'đang làm', out: 'đã đăng', late: '{name} đang trễ', next: 'Tiếp theo: {name}', last: 'Mới nhất: {name}' },
)
export default function StudioCard() {
  const box = useBox(), t = useT(), clips = useAll('clip').filter((one) => !one.bin), today = dayIn(Date.now(), zoneOf(box)), vi = useHouse().lang === 'vi'
  if (!clips.length) return null
  const newest = [...clips].sort((a, z) => z.at - a.at), seen = new Set<string>()
  const prints = newest.flatMap((one) => { const src = stillOf(one); return src && !seen.has(src) && seen.add(src) ? [{ id: one.id, src }] : [] }).slice(0, 4)
  const soonest = (all: typeof clips) => [...all].sort((a, z) => (a.due ?? '9').localeCompare(z.due ?? '9'))[0]
  const mine = clips.filter((one) => isWaitingOn(one, box.me)), making = clips.filter((one) => one.state !== 'out'), of = mine.length ? mine : making.length ? making : clips, late = of.find((one) => isLate(one, today)), next = soonest(of)!
  const says = mine.length ? (vi || mine.length > 1 ? t.wait.split('|')[0]! : t.wait.split('|')[1]!) : making.length ? t.make : t.out
  const name = (words: string, title: string) => words.replace('{name}', title)
  return (
    <HomeCard href={to('studio')} icon="Camera:action" hue={330} figure={String(of.length)} says={says}
      line={late ? name(t.late, late.title) : making.length ? name(t.next, next.title) : name(t.last, newest[0]!.title)}
      art={prints.length ? <span className="ws-st-prints">{prints.map((one) => <span key={one.id} className="ws-st-print"><Picture src={one.src} soon /></span>)}</span> : <Bare id="studio" />} />
  )
}
