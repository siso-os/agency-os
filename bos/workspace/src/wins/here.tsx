// origin: siso build. On the first page, on its day only: somebody has been here a year. One press thanks them.
import { Heart } from 'lucide-react'
import { DoLink } from '../base/do.tsx'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useMe } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { firstName } from '../people/who.tsx'
import { useHas } from '../modules.tsx'
import { comingOn } from './road.ts'
import { Tree } from './tree.tsx'
import './wins.css'

const useT = words({ been: 'has been here', today: 'today', thank: 'Say thanks' }, { been: 'hôm nay đã ở đây tròn', today: '', thank: 'Nói cảm ơn' })
export default function StepsHere() {
  const box = useBox(), t = useT(), has = useHas(), me = useMe(); useAll('person')
  const thanked = new Set(useAll('thanks').filter((one) => one.by === me.id && Date.now() - one.at < 86_400_000).flatMap((one) => one.to)), some = comingOn(box, 0, 0).filter((one) => one.person.id !== me.id && !thanked.has(one.person.id)).slice(0, 3)
  if (!has('wins') || !some.length) return null
  return <section className="ws-step-here" data-wide=""><ul>{some.map(({ person, step }) => <li key={person.id}>{has('people') ? <a href={to('people', person.id)} aria-label={person.name}><Who person={person} size={52} /></a> : <Who person={person} size={52} />}<Tree step={step.after} size={56} /><p>{firstName(person)} {t.been} <b>{step.name}</b> {t.today}</p><DoLink data-quiet="" icon={<Heart aria-hidden="true" />} label={t.thank} href={to('wins', 'new', person.id)} /></li>)}</ul></section>
}
