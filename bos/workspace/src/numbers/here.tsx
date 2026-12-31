// origin: siso build. Up to three goals on the first page of the day: how far, and whether it will be enough.
import type { ComponentType, ReactNode } from 'react'
import { ArrowRight, Target } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { closedTo } from '../roles/sees.ts'
import { useHas } from '../modules.tsx'
import { sayDay } from './days.ts'
import { needs } from './facts.ts'
import { runningIn } from './goals.ts'
import { Roll } from './roll.tsx'
import { Track, useN, willSays } from './track.tsx'

const useT = words({ title: 'Goals', all: 'Reports' }, { title: 'Mục tiêu', all: 'Báo cáo' })
/** `in`: the part of the page it stands in, where the page has its own. */
export default function GoalsHere({ in: Part }: { in?: ComponentType<{ id: string; title: string; out?: ReactNode; children: ReactNode }> }) {
  const box = useBox(), t = useT(), has = useHas(), n = useN(), goals = useAll('goal'); useAll('round'); useAll('bill'); useAll('row')
  const since = useQuietSince(), near = runningIn(box, goals).filter(({ goal, is }) => is.will !== 'over' && !closedTo(box, box.me, needs(box, goal.ask))).slice(0, 3)
  if (!has('numbers') || !near.length) return null
  const list = <ul className="ws-num-near">{near.map(({ goal, is }) => (
    <li key={goal.id}>
      <a href={to('numbers', 'goal', goal.id)}>
        <b title={goal.name}>{goal.name}</b>
        <p>
          <strong>{heldBack(is.unit.whole(is.value), since).is === 'read' ? <Roll text={is.unit.whole(is.value)} /> : '—'}</strong>
          <span>{n.of} {is.unit.whole(goal.to)}</span>
        </p>
        <Track is={is} goal={goal} />
        <small><b>{willSays(goal, is, n)}</b> <span>{n.by} {sayDay(is.until)}</span></small>
      </a>
    </li>
  ))}</ul>
  if (Part) return <Part id="goals" title={t.title} out={<a href={to('numbers')}>{t.all}</a>}>{list}</Part>
  return <section aria-labelledby="ws-goals" data-wide=""><h2 id="ws-goals"><Target aria-hidden="true" />{t.title}<a href={to('numbers')}>{t.all}<ArrowRight aria-hidden="true" /></a></h2>
    {list}</section>
}
