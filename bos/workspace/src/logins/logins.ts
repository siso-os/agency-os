// origin: siso build. The logins a team shares: who may use one, who keeps it, and when its password has to be changed. Pure rules; the password itself is
// never here (`server/vault-logins.ts`).
import { newId, type Login, type LoginDeed, type Person } from '../base/model.ts'
import { isOwner, works, type World } from '../base/line.ts'
import { membersOf, teamsOf } from '../base/teams.ts'

type Here = Pick<World, 'all' | 'one'>
/** So many lines of who looked stay on it. Those before are in the log of the house. */
export const MOST_TRAIL = 200, LONGEST_WORD = 2_000

export const keeps = (one: Login, me: Person | undefined) => !!me && !me.agent && !me.left && (isOwner(me) || (one.by === me.id && me.access !== 'guest'))
/** Named in it: by themselves, by a role or by a team. Never an agent, and never a guest. */
export function named(here: Here, one: Login, me: Person | undefined): boolean {
  if (!me || !works(me) || me.agent || me.access === 'guest') return false
  return one.who.some((who) => who === me.id || (who[0] === '@' && !!me.roles?.includes(who.slice(1))) || (who[0] === '#' && inTeam(here, who.slice(1), me)))
}
const inTeam = (here: Here, id: string, me: Person) => { const team = teamsOf(here).find((each) => each.id === id); return !!team && membersOf(here, team).some((each) => each.id === me.id) }
export const mayUse = (here: Here, one: Login, me: Person | undefined) => keeps(one, me) || named(here, one, me)
export const mayReveal = (here: Here, one: Login, me: Person | undefined) =>
  keeps(one, me) || (one.allowReveal === true && named(here, one, me))

/** Everybody it is shared with, whoever keeps it first. */
export const usersOf = (here: Here, one: Login): Person[] => here.all('person').filter((each) => each.id === one.by ? works(each) : named(here, one, each)).sort((a, z) => Number(z.id === one.by) - Number(a.id === one.by) || a.name.localeCompare(z.name))

/** Who knows the password that is there now: they looked at it, copied it or put it in since it was set. */
export const knows = (one: Login): string[] => (one.set ? [...new Set([one.set.by, ...(one.trail ?? []).filter((deed) => deed.at >= one.set!.at).map((deed) => deed.by)])] : [])
/** Those who know it and may not use it any more: they have left, or it was taken from them. As long as there is one, it asks to be changed. */
export const strangers = (here: Here, one: Login): Person[] => knows(one).map((id) => here.one('person', id)).filter((each): each is Person => !!each && !mayUse(here, one, each))
/** Who used the one before and needs the new one now. Whoever changed it knows. */
export function needsNew(here: Here, one: Login): Person[] {
  const last = one.trail?.findLast((deed) => deed.did === 'set'), known = new Set(knows(one)), used = new Set((one.trail ?? []).filter((deed) => !last || deed.at < last.at).map((deed) => deed.by))
  return usersOf(here, one).filter((each) => used.has(each.id) && !known.has(each.id))
}
/** Those that wait for somebody first, then by name. */
export const inOrder = (here: Here, all: Login[]) => all.map((one) => ({ one, late: strangers(here, one).length > 0 })).sort((a, z) => Number(z.late) - Number(a.late) || a.one.name.localeCompare(z.one.name)).map(({ one }) => one)

/** What the server writes when somebody looked or put a new one in. */
export function noted(one: Login, did: LoginDeed['did'], by: string, at: number): Pick<Login, 'trail'> & Partial<Pick<Login, 'set'>> {
  return { trail: [...(one.trail ?? []), { id: newId(), did, by, at }].slice(-MOST_TRAIL), ...(did === 'set' ? { set: { by, at } } : {}) }
}
/** What somebody finds of the trail who does not keep it: their own lines. */
export const trailFor = (one: Login, me: Person | undefined, trail: LoginDeed[]) => (keeps(one, me) ? trail : trail.filter((deed) => deed.by === me?.id))
export const wrongWho = (here: Here, who: string[]) => who.some((id) => (id[0] === '@' ? !here.one('role', id.slice(1)) : id[0] === '#' ? !teamsOf(here).some((team) => team.id === id.slice(1)) : !here.one('person', id) || !!here.one('person', id)!.agent))
/** An address somebody can press: nothing but a website. */
export const siteOf = (url: string | undefined) => { const typed = url?.trim(); if (!typed) return undefined; try { const at = new URL(/^[a-z][\w+.-]*:/i.test(typed) ? typed : `https://${typed}`); return at.protocol === 'https:' || at.protocol === 'http:' ? at.href : undefined } catch { return undefined } }
/** Logins somebody holds or knows: what is still to be done about them when they leave. */
export const heldBy = (here: Here, who: string) => here.all('login').filter((one) => one.by === who || one.who.includes(who) || (knows(one).includes(who) && mayUse(here, one, here.one('person', who))))
/** Somebody has left who knew passwords: whoever keeps each is asked to change it. */
export function tellLeft(here: Here, who: string): { to: string; login: Login }[] {
  const owners = here.all('person').filter((each) => isOwner(each) && works(each))
  return here.all('login').filter((one) => knows(one).includes(who)).flatMap((login) => { const keeper = here.one('person', login.by); return keeper && keeper.id !== who && works(keeper) ? [{ to: keeper.id, login }] : owners.map((each) => ({ to: each.id, login })) })
}
