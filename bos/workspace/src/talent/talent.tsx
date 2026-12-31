// origin: siso build. The people an agency works for: the roster, their dates, their statements, and the pages clients look at.
import { useAll } from '../base/box.ts'
import { to } from '../base/words.ts'
import { Dates } from './dates.tsx'
import { Lists } from './lists.tsx'
import { One } from './one.tsx'
import { Roster } from './roster.tsx'
import { useT } from './say.ts'
import { Statements } from './statements.tsx'
import './talent.css'

const TABS = ['roster', 'dates', 'statements', 'lists'] as const
export default function TalentPage({ path: [at, id] }: { path: string[] }) {
  const t = useT(), here = TABS.includes(at as 'dates') ? (at as (typeof TABS)[number]) : 'roster', any = useAll('talent').length > 0
  const nav = any ? <nav className="ws-two" aria-label={t.title}>{TABS.map((one) => <a key={one} href={to('talent', one === 'roster' ? undefined : one)} aria-current={one === here ? 'page' : undefined}>{t[one]}</a>)}</nav> : null
  if (here === 'dates') return <Dates nav={nav} at={id} />
  if (here === 'statements') return <Statements nav={nav} at={id} />
  if (here === 'lists') return <Lists nav={nav} at={id} />
  return <><Roster nav={nav} />{at && at !== 'roster' ? <One key={at} id={at} /> : null}</>
}
