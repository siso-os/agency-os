// origin: siso build. The shift desk: who answers for whom, this shift. cover, cover/<day>, cover/me, cover/me/over, cover/lines, cover/floor, cover/account/<id>.
import { usePhone } from '@siso-blocks/bos/desk'
import { useAll, useBox, useMe } from '../base/box.ts'
import { to } from '../base/words.ts'
import { AccountPage } from './account.tsx'
import { Board } from './board.tsx'
import { FloorPage } from './floor-page.tsx'
import { LinesPage } from './lines-page.tsx'
import { leadsAny } from './may.ts'
import { Mine } from './mine.tsx'
import { Over } from './over-page.tsx'
import { useT } from './words.ts'
import './cover.css'

const DAY = /^\d{4}-\d\d-\d\d$/
export default function Cover({ path: [tab, id] }: { path: string[] }) {
  const t = useT(), box = useBox(), me = useMe(), phone = usePhone(); useAll('person'); useAll('desk')
  const lead = leadsAny(box, me.id), here = tab === 'lines' || tab === 'me' ? tab : lead && tab === 'floor' ? 'floor' : lead && !phone ? 'board' : 'me'
  // On a phone somebody holds their own shift; the board is a thing for a desk.
  const pages = lead ? (phone ? (['me', 'lines', 'floor'] as const) : (['board', 'me', 'lines', 'floor'] as const)) : (['me', 'lines'] as const)
  const nav = <nav className="ws-two cv-tabs" aria-label={t.title}>{pages.map((one) => <a key={one} href={to('cover', one === 'board' ? undefined : one)} aria-current={here === one ? 'page' : undefined}>{t[one]}</a>)}</nav>
  return <>
    {here === 'me' ? <Mine nav={nav} /> : here === 'lines' ? <LinesPage nav={nav} /> : here === 'floor' ? <FloorPage nav={nav} /> : <Board nav={nav} day={tab && DAY.test(tab) ? tab : undefined} />}
    <Over open={tab === 'me' && id === 'over'} />
    <AccountPage id={tab === 'account' ? id : undefined} />
  </>
}
