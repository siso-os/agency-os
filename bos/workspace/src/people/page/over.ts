// Whose page says how somebody is doing (late, shifts, open work): whoever leads them, at any height, and the owner. Never a colleague.
// Their own page says it in its own words, and somebody who has left or an agent has none of it.
import type { Box } from '../../base/box.ts'
import { isAbove, isOwner } from '../../base/line.ts'
import type { Person } from '../../base/model.ts'

export const seesHow = (box: Box, person: Person) => person.id !== box.me && !person.left && !person.agent && (isAbove(box, box.me, person.id) || isOwner(box.one('person', box.me)))
