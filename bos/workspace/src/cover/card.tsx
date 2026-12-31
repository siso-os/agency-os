// origin: siso build. The floor of the shift desk on the first page: how many wait now, who is on, and whether a shift still needs somebody.
import { useMemo } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { Bare, CardPeople, HomeCard, put } from '../home/card.tsx'
import { forLong } from './words.ts'
import { boardOf, desksOf } from './fields.ts'
import { floorOf } from './floor.ts'
import { useDesk } from './use-now.ts'

const useT = words(
  { wait: 'wait for an answer', one: 'waits for an answer', long: 'The longest for {time}', open: '{n} shifts need somebody', openOne: '1 shift needs somebody', calm: 'Nobody waits' },
  { wait: 'khách chờ trả lời', one: 'khách chờ trả lời', long: 'Lâu nhất {time}', open: '{n} ca chưa có người', openOne: '1 ca chưa có người', calm: 'Không ai phải chờ' },
)
export default function CoverCard() {
  const box = useBox(), t = useT(), { lang } = useHouse(), { now, at, beat } = useDesk()
  const { floor, open, some } = useMemo(() => ({ floor: floorOf(box, now), some: desksOf(box).length > 0, open: boardOf(box, at.day, now).reduce((n, row) => n + row.cells.filter((one) => one.open).length, 0) }), [box, now, at.day, beat])
  if (!some) return null
  const { all, people } = floor, needs = open === 1 ? t.openOne : put(t.open, open)
  return <HomeCard href={to('cover')} icon={all.late ? 'Headphones:crit' : 'Headphones:ok'} hue={all.late ? 28 : 168} art={people.length ? <CardPeople who={people.map(({ person }) => person)} /> : <Bare id="roleDesk" />} figure={String(all.n)} says={all.n === 1 ? t.one : t.wait} line={open ? needs : all.n ? t.long.replace('{time}', forLong(now - all.since!, lang)) : t.calm} />
}
