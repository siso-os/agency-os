// origin: a partner's screen, taken over as code and set on the box. Which of our things a supplier's line is, when nothing was found or what was found is wrong:
// those most like it first, then whatever is searched for, each with what differs said in red. The last way out is to make it new.
import { useMemo, useState } from 'react'
import { Button, SearchInput, formatNumber } from '@siso-blocks/bos/ui'
import { ActionFoot, best } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { pictureOf } from '../buying/find.ts'
import { sum } from '../base/money-say.ts'
import { judgeOf, nearOnes, type Ours } from './match/search.ts'
import { chipOf, type Point } from './match/score.ts'
import { sideOf } from './match/side.ts'
import { nameOf } from './sides.tsx'
import { fill, useT } from './say.ts'
import { sellOf, theirsOf, type Their, type Work } from './work.ts'

/** Something differs: then the names have to be this much alike to be worth a look. */
const NEAR = 8, FOUND = 40, LIKE = 60
interface Near { thing: Ours; score: number; off: Point[] }
/** Those of ours a line is most like. One of another brand, colour or size is none of them. */
export function nearOf(work: Work, one: Their): Near[] {
  const line = sideOf(work.index.known, theirsOf(one.line), one.who)
  return nearOnes(work.index, line).flatMap((id): Near[] => { const { points } = judgeOf(work.index, line, id), off = points.filter((each) => each.is === 'differs'); return one.not.has(id) || off.some((each) => ['brand', 'colour', 'size'].includes(chipOf(each) ?? '')) ? [] : [{ thing: work.index.things.get(id)!, score: points.find((each) => each.of === 'name')?.score ?? 0, off }] })
    .filter((each) => !each.off.length || each.score >= LIKE).sort((a, z) => a.off.length - z.off.length || z.score - a.score).slice(0, NEAR)
}
export function Pick({ one, work, onPick, onNew, onBack }: { one: Their; work: Work; onPick: (row: string) => void; onNew: () => void; onBack?: () => void }) {
  const box = useBox(), house = useHouse(), t = useT(), [asked, setAsked] = useState(''), q = asked.trim(), all = useMemo(() => [...work.index.things.values()], [work.index]), near = useMemo(() => nearOf(work, one), [work, one])
  const found = q ? best(q, all, (each) => ({ label: [each.name, each.brand].filter(Boolean).join(' '), codes: [...each.codes, ...(each.models ?? [])] })) : [], line = sideOf(work.index.known, theirsOf(one.line), one.who)
  const shown: Near[] = q ? found.slice(0, FOUND).map((thing) => ({ thing, score: 0, off: judgeOf(work.index, line, thing.id, undefined, true).points.filter((each) => each.is === 'differs') })) : near
  return (
    <section className="grid gap-3" aria-label={t.pickFor}>
      <SearchInput value={asked} onValueChange={setAsked} label={t.pickSearch} placeholder={t.pickSearch} />
      {shown.length || q ? <p className="text-xs text-muted-foreground" role="status">{q ? fill(t.foundN, { n: formatNumber(found.length) }) : t.most}</p> : null}
      {shown.length ? <ul className="ws-sup-picks">{shown.map(({ thing, off }) => { const price = sellOf(box, thing.id); return (
        <li key={thing.id}><Two picture={pictureOf(box, thing.id)} top={thing.name} under={off.length ? <span className="ws-sup-off">{fill(t.differs, { list: off.map((each) => nameOf(t, each)).join(', ') })}</span> : [thing.codes[0], thing.brand, price ? sum(price, house.currency, true) : ''].filter(Boolean).join(' · ')} />
          <Button size="sm" variant="outline" aria-label={fill(t.pickOf, { n: thing.name })} onClick={() => onPick(thing.id)}>{t.pick}</Button></li>) })}</ul>
        : <p className="ws-sup-none">{q ? `${t.noneFound}. ${t.noneFoundWhy}` : t.noNear}</p>}
      <ActionFoot stick>{onBack ? <Button variant="ghost" onClick={onBack}>{t.backTo}</Button> : null}<Button variant="outline" onClick={onNew}>{t.make}</Button></ActionFoot>
    </section>
  )
}
