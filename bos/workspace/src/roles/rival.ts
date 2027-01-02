// origin: siso build. Who does what with the prices of other shops. Asked the same by the server (what is told and what is written), the page and the assistant.
import type { Person, Role } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { principals } from './exceptions.ts'
import { limitsOf } from './limits.ts'

/** `none`: not shown. `see`: to look at. `edit`: says a match is right or wrong, adds a shop's link and changes it. `keep`: takes a shop away and changes how they are read. */
export type RivalLevel = 'none' | 'see' | 'edit' | 'keep'
const RANK: Record<RivalLevel, number> = { none: 0, see: 1, edit: 2, keep: 3 }
const ofRole = (role: Role): RivalLevel => (role.deputy ? 'keep' : role.rivals ?? 'none')
/** What this person may do with them. An owner may all of it, and so may everybody while the house has not closed them. Somebody held to several roles has the most one gives,
 *  and an assistant has what the person it works for has. */
export function rivalLevel(here: World, me: Person | undefined): RivalLevel {
  if (!me) return 'none'
  if (!here.one('house', 'house')?.rivalsClosed) return 'keep'
  const last = principals(here, me).at(-1)
  if (last && isOwner(last)) return 'keep'
  const limits = limitsOf(here, me)
  if (!limits.length) return 'none'
  return limits.reduce<RivalLevel>((least, { roles }) => { const got = roles.reduce<RivalLevel>((most, role) => (RANK[ofRole(role)] > RANK[most] ? ofRole(role) : most), 'none'); return RANK[got] < RANK[least] ? got : least }, 'keep')
}
export const mayRival = (here: World, me: Person | undefined, least: Exclude<RivalLevel, 'none'>): boolean => RANK[rivalLevel(here, me)] >= RANK[least]
