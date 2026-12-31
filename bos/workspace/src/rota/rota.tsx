// origin: siso build. The rota: who works when. Whoever plans has the week of everybody as one picture; everybody else has their own.
import { useMe, useBox, useAll } from '../base/box.ts'
import { Head } from '../base/parts.tsx'
import { to } from '../base/words.ts'
import { zoneOf } from '../calendar/times.ts'
import { Plan } from './team.tsx'
import { dayAt, mondayOn } from './plan.ts'
import { Usual } from './usual.tsx'
import { useT } from './words.ts'
import { Yours } from './yours.tsx'
import { seesDraft } from './who.ts'
import { plans } from './word.ts'
import './rota.css'

const DAY = /^\d{4}-\d\d-\d\d$/
export default function Rota({ path: [tab, at] }: { path: string[] }) {
  const t = useT(), box = useBox(), me = useMe(); useAll('person')
  const plan = plans(box, me.id), one = tab === 'at' ? box.one('duty', at) : undefined, own = !plan || tab === 'mine' || (!!one && !seesDraft(box, me.id, one)), zone = zoneOf(box), here = own ? 'mine' : tab === 'usual' ? 'usual' : 'team'
  const nav = plan ? <nav className="ws-two" aria-label={t.rota}>{(['team', 'mine', 'usual'] as const).map((each) => <a key={each} href={to('rota', each === 'team' ? undefined : each)} aria-current={here === each ? 'page' : undefined}>{t[each]}</a>)}</nav> : null
  if (here === 'usual') return <div className="ws-sheet ws-rota"><Head title={t.rota}>{nav}</Head><Usual /></div>
  if (here === 'mine') return <div className="ws-sheet ws-rota"><Head title={t.rota}>{nav}</Head><Yours at={one?.id} /></div>
  return <Plan nav={nav} side={tab === 'jobs' ? 'jobs' : 'people'} monday={mondayOn(one ? dayAt(one.start, zone) : at && DAY.test(at) ? at : dayAt(Date.now(), zone))} at={one?.id} />
}
