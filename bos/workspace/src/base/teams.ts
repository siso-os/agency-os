// origin: siso build. Teams: a name, a colour, whoever leads it, and what somebody new in it starts with. People carry the name of theirs, so a house that never
// opened this page has teams all the same.
import type { Box } from './box.ts'
import { called } from './called.ts'
import { fold } from './fold.ts'
import { newId, type Person, type Team, type Tone } from './model.ts'
import { works, type World } from './line.ts'

type Here = Pick<World, 'all' | 'one'>
const TONES: Tone[] = ['action', 'ok', 'warn', 'info', 'crit', 'neutral'], alike = (a: string, z: string) => fold(a.trim()) === fold(z.trim())
/** Every team there is: those the house wrote down, and the names people carry beside them. */
export function teamsOf(here: Here): Team[] {
  const own = here.one('house', 'house')?.teams ?? [], names = [...new Set(here.all('person').filter((one) => works(one) && one.team.trim()).map((one) => one.team.trim()))].filter((name) => !own.some((one) => alike(one.name, name)))
  return [...own, ...names.map((name, n): Team => ({ id: `name ${name}`, name, tone: TONES[(own.length + n) % TONES.length]! }))]
}
export const teamNamed = (here: Here, name: string | undefined): Team | undefined => (name?.trim() ? teamsOf(here).find((one) => alike(one.name, name)) : undefined)
export const membersOf = (here: Here, team: Team): Person[] => here.all('person').filter((one) => works(one) && alike(one.team, team.name)).sort((a, z) => Number(z.id === team.lead) - Number(a.id === team.lead) || a.name.localeCompare(z.name))
/** Somebody named by hand, or by the team they are in: "bob", "@g-office". */
export const TEAM = '@'
export const inHeap = (here: Here, who: string[]): string[] => [...new Set(who.flatMap((one) => { const team = one.startsWith(TEAM) ? teamsOf(here).find((each) => each.id === one.slice(1)) : undefined; return team ? membersOf(here, team).map((each) => each.id) : one.startsWith(TEAM) ? [] : [one] }))]
export const named = (here: Here, who: string[], me: string): boolean => who.includes(me) || (who.some((one) => one.startsWith(TEAM)) && inHeap(here, who).includes(me))
/** Only registered team ids are stable enough to grant access to client records. */
export function assignedTeam(here: Here, id: string, person: Person): boolean {
  const teams = here.one('house', 'house')?.teams ?? []
  const team = teams.find(one => TEAM + one.id === id)
  return !!team && !!person.team.trim() && works(person) && alike(team.name, person.team)
    && !teams.some(other => other !== team && (other.id === team.id || alike(other.name, team.name)))
}
/** What they are called, the teams by their own name. */
export const namesIn = (here: Here, who: string[]): string[] => who.flatMap((one) => (one.startsWith(TEAM) ? teamsOf(here).find((each) => each.id === one.slice(1))?.name : called(here.one('person', one))) ?? [])
/** The lasting name of a team: one that was only a word on people is written down first, so that a new name for it changes nothing. */
export function teamKey(box: Box, id: string): string { const team = teamsOf(box).find((one) => one.id === id); if (!team || !id.startsWith('name ')) return id; setTeam(box, team, {}); return teamNamed(box, team.name)?.id ?? id }
/** "My team": everybody in the teams somebody leads, and in the one they are in. Themselves too. */
export function mineOf(here: Here, me: string): Set<string> {
  const own = here.one('person', me)?.team ?? '', teams = teamsOf(here).filter((one) => one.lead === me || (!!own.trim() && alike(one.name, own)))
  return new Set([me, ...teams.flatMap((one) => membersOf(here, one).map((each) => each.id))])
}
const heads = new WeakMap<Person[], { teams: Team[] | undefined; by: Map<string, ReadonlySet<string>> }>()
/** Everybody in the teams somebody leads, those who left too: what stood on them still wants looking after. */
export function ledBy(here: Here, me: string): ReadonlySet<string> {
  const people = here.all('person'), teams = here.one('house', 'house')?.teams; let had = heads.get(people)
  if (!had || had.teams !== teams) heads.set(people, (had = { teams, by: new Map() }))
  const known = had.by.get(me); if (known) return known
  const own = (teams ?? []).filter((one) => one.lead === me), all = new Set(own.length ? people.filter((one) => own.some((team) => alike(one.team, team.name))).map((one) => one.id) : [])
  had.by.set(me, all); return all
}
/** The team somebody is in, by its lasting name. */
export const teamOf = (here: Here, who: string | undefined): Team | undefined => teamNamed(here, here.one('person', who)?.team)
/** Worth asking for only where it is somebody more than oneself and less than everybody. */
export const hasTeam = (here: Here, me: string) => { const mine = mineOf(here, me).size; return mine > 1 && mine < here.all('person').filter(works).length }

/** Writes a team down as it now is. Everybody in it carries the new name in the same step. Nothing when that name is taken. */
export function setTeam(box: Box, team: Team, part: Partial<Omit<Team, 'id'>>): boolean {
  const next = { ...team, ...part, id: team.id.startsWith('name ') ? newId() : team.id, name: (part.name ?? team.name).trim() }
  if (!next.name || teamsOf(box).some((one) => one.id !== team.id && alike(one.name, next.name))) return false
  box.together(() => {
    const had = box.one('house', 'house')!.teams ?? []
    for (const one of box.all('person')) if (alike(one.team, team.name) && one.team !== next.name) box.patch('person', one.id, { team: next.name })
    box.patch('house', 'house', { teams: had.some((one) => one.id === team.id) ? had.map((one) => (one.id === team.id ? next : one)) : [...had, next] })
  })
  return true
}
export const addTeam = (box: Box, name: string): boolean => { const all = teamsOf(box); return setTeam(box, { id: newId(), name, tone: TONES[all.length % TONES.length]! }, {}) }
/** Nobody is in it any more; the people stay. */
export const dropTeam = (box: Box, team: Team) => box.together(() => { for (const one of box.all('person')) if (alike(one.team, team.name)) box.patch('person', one.id, { team: '' }); box.patch('house', 'house', { teams: (box.one('house', 'house')!.teams ?? []).filter((one) => one.id !== team.id) }) })
