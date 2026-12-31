// origin: siso build. Somebody new: a name, the work, the team and the first day. What they will see stands there in a sentence before anybody presses.
import { useState } from 'react'
import { Plus, ShieldAlert } from 'lucide-react'
import { Button, DateBox, Select } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Pop } from '../base/pop.tsx'
import { go } from '../base/words.ts'
import { useJoins } from './joins.ts'
import { isOwner, manages } from '../base/line.ts'
import { teamsOf } from '../base/teams.ts'
import { bringIn, opensWhat, rolesFor } from './ways-in.ts'
import './joins.css'

export function Bring() {
  const t = useJoins(), box = useBox()
  return isOwner(useMe()) || !box.source.keys ? <Pop label={t.invite} align="end" trigger={<Do icon={<Plus aria-hidden="true" />} label={t.invite} />}>{(close) => <Form onDone={close} />}</Pop> : null
}
function Form({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useJoins(), me = useMe(), house = useHouse(), teams = teamsOf({ all: box.all.bind(box), one: box.one.bind(box) }), allDepts = [...useAll('department')].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)), allRoles = useAll('role')
  const [team, setTeam] = useState(house.joins?.team ?? me.team), [dept, setDept] = useState(''), [rolePick, setRolePick] = useState<string | undefined>(undefined)
  const roles = rolePick !== undefined ? (rolePick ? [rolePick] : []) : rolesFor(box, team), says = opensWhat(box, { access: 'member', roles }, house.lang)
  return <form className="ws-field-form jn-bring" onSubmit={(event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget), said = (key: string) => String(form.get(key) ?? '').trim()
    if (!said('name')) return
    // Whoever brings somebody in is who they answer to; without people of their own it is their boss.
    const lead = teams.find((one) => one.name === team)?.lead ?? allDepts.find((one) => one.id === dept)?.head, boss = lead ?? (isOwner(me) || manages(box, box.me) ? box.me : me.boss), one = bringIn(box, { name: said('name'), email: said('mail'), job: said('job'), team, dept: dept || undefined, first: said('day') || undefined, boss, roles })
    onDone(); go('people', one.id, 'start')
  }}>
    <input autoFocus name="name" autoComplete="off" className="ws-box" placeholder={t.name} aria-label={t.name} /><input name="mail" type="email" autoComplete="off" className="ws-box" placeholder={t.mail} aria-label={t.mail} /><input name="job" autoComplete="off" className="ws-box" placeholder={t.job} aria-label={t.job} />
    {allDepts.length ? <label><span>{t.dept}</span><Select className="ws-box" value={dept} onChange={(event) => setDept(event.target.value)}><option value="">{t.noDept}</option>{allDepts.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label> : null}
    <label><span>{t.team}</span><Select className="ws-box" value={team} onChange={(event) => setTeam(event.target.value)}><option value="">{t.noTeam}</option>{teams.map((one) => <option key={one.id} value={one.name}>{one.name}</option>)}</Select></label>
    {allRoles.length ? <label><span>{t.pickRole}</span><Select className="ws-box" value={rolePick ?? rolesFor(box, team)[0] ?? ''} onChange={(event) => setRolePick(event.target.value)}><option value="">{t.noRole}</option>{allRoles.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label> : null}
    <label><span>{t.day}</span><DateBox name="day" className="ws-box" /></label>
    <p data-open={says.open || undefined}>{says.open ? <><ShieldAlert aria-hidden="true" />{t.everything}</> : says.words}</p>
    <footer><Button size="sm" type="submit">{t.add}</Button></footer>
  </form>
}
