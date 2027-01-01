// origin: siso build. A short list for the owner: logins worth a second look. Empty, it is not there.
import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to, when } from '../base/words.ts'
import { isOwner, works } from '../base/line.ts'
import { lastSigns, secondLooks, type Look } from './really.ts'
import { fill, moneySays, useW } from './really-say.ts'
import { useLately } from './use-lately.ts'
import { joined } from './say.ts'
import './may.css'
import { called } from '../base/called.ts'

export default function Second() {
  const box = useBox(), w = useW(), { lang } = useHouse(), people = useAll('person'), roles = useAll('role'), tables = useAll('table'), lately = useLately(), [now] = useState(() => Date.now()), role = (id: string) => roles.find((one) => one.id === id)?.name ?? ''
  const all = useMemo(() => secondLooks(box, now, lastSigns(box, lately)), [box, now, lately, people, roles, tables]), loose = roles.length ? people.filter((one) => works(one) && !isOwner(one) && !one.roles?.length) : []
  const says = (one: Look) => (one.why === 'money' ? fill(w.money, { role: role(one.role), what: moneySays(one.opens, lang) }) : one.why === 'both' ? w.both : one.why === 'extra' ? fill(w.extraOf, { roles: joined(one.roles.map(role), lang === 'vi') }) : one.since ? fill(w.quiet, { day: when(one.since) }) : w.never)
  if (!all.length && !loose.length) return null
  return <section className="rm-second"><h3>{w.twice}</h3><p>{w.twiceLine}</p><ul>
    {all.map(({ person, looks }) => <li key={person.id}><a href={to('people', person.id, 'may')}><Who person={person} size={40} /><span><b>{person.name}</b>{looks.map((one) => <small key={one.why + ('role' in one ? one.role : '')}>{says(one)}</small>)}</span><ChevronRight aria-hidden="true" /></a></li>)}
    {loose.length ? <li><a href={to('settings', 'people')}><i>{loose.length}</i><span><b>{fill(w.loose, { n: loose.length })}</b><small>{joined(loose.map((one) => called(one, box.one('house', 'house')?.lang)), lang === 'vi')}</small></span><ChevronRight aria-hidden="true" /></a></li> : null}
  </ul></section>
}
