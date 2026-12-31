// origin: siso build. Whose screens they are: a few lines, because the bar at the top asks on every page.
import type { Person, Screen } from '../base/model.ts'

export const forThem = (one: Screen, who: string) => !one.draft && (!one.who?.length || one.who.includes(who))
/** Whoever made it or runs the place changes it. */
export const mayChange = (one: Screen, me: { id: string; access?: string }) => one.by === me.id || me.access === 'owner'
export const maySee = (one: Screen, me: Person) => forThem(one, me.id) || one.by === me.id || me.access === 'owner'
export const screensOf = (all: Screen[], me: Person) => all.filter((one) => maySee(one, me)).sort((a, z) => a.order - z.order || a.id.localeCompare(z.id))
/** Those that stand in the bar, for whoever looks. */
export const atTop = (all: Screen[], me: string) => all.filter((one) => one.top && forThem(one, me)).sort((a, z) => a.order - z.order || a.id.localeCompare(z.id))
