// origin: siso build. The coach: coach, coach/me, coach/practice, coach/practice/<who|film>, coach/team, coach/who/<person>, coach/good, coach/good/<id>, coach/<look>.
import { NotHere } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { Good, GoodPage } from './good.tsx'
import { LookPage } from './look.tsx'
import { leadsHere } from './may.ts'
import { Mine, OnePage } from './mine.tsx'
import { Pile } from './pile.tsx'
import { PracticeOne, PracticePage } from './practice.tsx'
import { TeamPage } from './team.tsx'
import { keyOf, readKey } from './score.ts'
import { useCoach } from './use-coach.ts'
import { useT } from './words.ts'
import './coach.css'

export default function Coach({ path: [tab, id] }: { path: string[] }) {
  const t = useT(), { box } = useCoach(), lead = leadsHere(box, box.me), pages = lead ? (['pile', 'me', 'practice', 'team', 'good'] as const) : (['me', 'practice', 'good'] as const), sent = tab === 'practice' ? box.one('practice', id) : undefined, look = sent ? keyOf({ of: 'practice', id: sent.id }, sent.who) : tab, own = readKey(look)?.who === box.me
  const here = pages.find((one) => one === tab) ?? (tab === 'who' ? 'team' : own || !lead ? 'me' : 'pile')
  if (tab && !['pile', 'me', 'practice', 'team', 'good', 'who'].includes(tab) && !readKey(look)) return <NotHere title={t.gone} line={t.goneLine} back={['coach']} backLabel={t.title} />
  const nav = <nav className="ws-two co-tabs" aria-label={t.title}>{pages.map((one) => <a key={one} href={to('coach', one === 'pile' ? undefined : one)} aria-current={here === one ? 'page' : undefined}>{t[one]}</a>)}</nav>
  return <>
    {here === 'me' ? <Mine nav={nav} /> : here === 'practice' ? <PracticePage nav={nav} /> : here === 'team' ? <TeamPage nav={nav} /> : here === 'good' ? <Good nav={nav} /> : <Pile nav={nav} />}
    <PracticeOne id={tab === 'practice' && !sent ? id : undefined} />
    <GoodPage id={tab === 'good' ? id : undefined} />
    <OnePage id={tab === 'who' ? id : undefined} />
    <LookPage id={readKey(look) ? look : undefined} />
  </>
}
