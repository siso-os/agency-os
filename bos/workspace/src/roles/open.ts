// origin: siso build. The workspace as somebody else or a role has it. When a server is behind the page, the server checks and hands back
// the filtered snapshot (`asBox`); without a server, the server's own judge (`server/sight.ts`) filters from what the owner sees already.
// Either way an owner finds nothing here that is not for owners: another's own messages stay theirs.
import { Box } from '../base/box.ts'
import { KINDS, type Held, type Person } from '../base/model.ts'
import { asSeen, sees } from '../server/sight.ts'

export const SOMEBODY = 'as-a-role'

/** Wrap a server-verified snapshot into a read-only Box. */
export function asBox(live: Box, held: Held, name: string, target: { person?: string; role?: string }): { box: Box; name: string; person?: string; role?: string } {
  // An owner looking through another person's eyes still cannot read their plan.
  if (target.person !== live.me && held.person) held = { ...held, person: held.person.map(({ dayPlan: _plan, sort: _order, ...rest }) => rest) }
  // Nothing of it is written anywhere.
  const box = new Box({ rules: true, read: async () => held, write: async () => {}, openFile: live.source.openFile?.bind(live.source) }, held)
  return { box, name, ...(target.person ? { person: target.person } : {}), ...(target.role ? { role: target.role } : {}) }
}

export function asThem(live: Box, whose: { role: string } | { person: string }): { box: Box; name: string; person?: string; role?: string } | null {
  const role = 'role' in whose ? live.one('role', whose.role) : undefined, person = 'person' in whose ? live.one('person', whose.person) : undefined
  const one: Person | undefined = role ? { id: SOMEBODY, name: role.name, role: '', team: '', email: '', access: 'member', roles: [role.id] } : person
  if (!one) return null
  const people = role ? [...live.all('person'), one] : live.all('person'), here = { one: ((of, id) => (of === 'person' && id === one.id ? one : live.one(of, id))) as Box['one'], all: ((of) => (of === 'person' ? people : live.all(of))) as Box['all'] }
  const held = Object.fromEntries(KINDS.map((of) => [of, here.all(of).filter((item) => sees(here, one.id, of, item)).map((item) => asSeen(here, one.id, of, item))])) as Held
  return asBox(live, held, one.name, { ...(person ? { person: person.id } : {}), ...(role ? { role: role.id } : {}) })
}
