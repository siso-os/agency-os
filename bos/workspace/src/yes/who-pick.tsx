// origin: siso build. Whose yes: the usual ones first, then the teams, then people. Several people or teams may be picked together.
import { UsersRound } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { PickList, type Pickable } from '../base/pop.tsx'
import { count, words } from '../base/words.ts'
import { works } from '../base/line.ts'
import { membersOf, TEAM, teamKey, teamsOf } from '../base/teams.ts'

const useT = words({ team: 'person|people' }, { team: 'người' })
export function WhoPick({ label, who, usual, onWho }: { label: string; who: string | string[]; usual: Pickable[]; onWho: (who: string | string[]) => void }) {
  const box = useBox(), t = useT(), people = useAll('person').filter(works), had = Array.isArray(who) ? who : []
  useHouse()
  const pick = (id: string) => {
    if (usual.some((one) => one.id === id)) { onWho(id); return }
    const one = id.startsWith(TEAM) ? `${TEAM}${teamKey(box, id.slice(1))}` : id, next = had.includes(id) ? had.filter((each) => each !== id) : [...had, one]
    onWho(next.length ? next : usual[0]!.id)
  }
  const teams = teamsOf(box).flatMap((one): Pickable[] => { const many = membersOf(box, one).length; return many ? [{ id: `${TEAM}${one.id}`, label: one.name, line: count(many, t.team), mark: <i className="ws-who-team" style={TONE[one.tone]} aria-hidden="true"><UsersRound /></i> }] : [] })
  return <PickList label={label} chosen={Array.isArray(who) ? who : [who]} items={[...usual, ...teams, ...people.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))]} onPick={pick} />
}
