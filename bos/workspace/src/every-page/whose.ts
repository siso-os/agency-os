// origin: siso build. Whose round it can be, and who of the team can open a page: read from their roles, as the menu reads them.
import type { Box } from '../base/box.ts'
import type { Person, Role } from '../base/model.ts'
import type { Module } from '../modules.tsx'
import type { Round } from './ask.ts'
import { hasStop } from './list.ts'
import { ALWAYS, closedTo, pagesOf } from '../roles/api.ts'

export const teamOf = (box: Box): Person[] => box.all('person').filter((one) => !one.agent && !one.left && one.access === 'member')
/** Whether a page opens for somebody. */
const opensFor = (box: Box, one: Person) => { const pages = pagesOf(box, one), closed = closedTo(box, one); return (page: string) => (!pages || ALWAYS.has(page) || pages.has(page)) && !closed.has(page) }
/** Who of the team can open it. */
export const whoOpens = (box: Box, page: string): string[] => teamOf(box).filter((one) => opensFor(box, one)(page)).map((one) => one.id)

export interface Hat { role: Role; people: Person[]; /** Through whose eyes: somebody who has this job and no other, else the job by itself. */ as: { person: string } | { role: string }; pages: number }
/** The jobs of the house, in its own order, with how many pages each has a stop at. */
export function hatsOf(box: Box, open: Module[], round: Round): Hat[] {
  const team = teamOf(box), stops = open.filter((one) => hasStop(one, round))
  return box.all('role').map((role): Hat => {
    const people = team.filter((one) => one.roles?.includes(role.id)), only = people.find((one) => one.roles!.length === 1), sees = opensFor(box, only ?? ({ id: '', name: '', access: 'member', roles: [role.id] } as unknown as Person))
    return { role, people, as: only ? { person: only.id } : { role: role.id }, pages: stops.filter((one) => sees(one.id)).length }
  }).sort((a, z) => a.role.order - z.role.order)
}
/** The pages an owner needs first, those that stand in front in this house before all others. */
const FIRST = ['home', 'day', 'orders', 'inbox', 'customers', 'shows', 'yes', 'money', 'stock', 'goods', 'debts', 'profit', 'people', 'studio', 'numbers', 'talent', 'cash', 'posts', 'files', 'agents']
export const mainOf = (stops: readonly string[], front: readonly string[] = [], most = 12): string[] => [...new Set(['home', ...front, ...FIRST])].filter((id) => stops.includes(id)).slice(0, most)
