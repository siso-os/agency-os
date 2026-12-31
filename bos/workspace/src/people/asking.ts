// origin: siso build. Somebody asks to come in, at the address the house gave out. Nobody is let in by that: an owner says yes, unless the house said
// that whoever has the address may come in by themselves, and then only with a role that says what they see. And what became of an invitation.
import type { Box } from '../base/box.ts'
import { newId, type StayLink } from '../base/model.ts'
import { works, type World } from '../base/line.ts'
import { bringIn, rolesFor } from './ways-in.ts'

export interface Asking { name: string; email: string }
const DAY = 86_400_000, /** So many wait at once, and so long. */ MOST = 50, LASTS = 30 * DAY
export function readAsk({ name, email }: { name?: unknown; email?: unknown }): Asking | null {
  const called = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, 80) : '', mail = typeof email === 'string' ? email.trim().slice(0, 160) : ''
  return called && /^\S+@\S+\.\S+$/.test(mail) ? { name: called, email: mail } : null
}
export const asksOf = (here: Pick<World, 'all'>) => here.all('stay').filter((one) => one.asks).sort((a, z) => a.asks!.at - z.asks!.at)
/** May somebody come in by themselves? Without a role they would see all of it, so then an owner has to say yes. */
export const isFree = (here: Pick<World, 'all' | 'one'>) => { const joins = here.one('house', 'house')?.joins; return !!joins?.open?.free && rolesFor(here, joins.team).length > 0 }
/** Writes it down and tells the owners. Gives its id, or nothing when too many wait already. */
export function askIn(box: Box, { name, email }: Asking, say: (en: string, vi: string) => string, now = Date.now()): string | undefined {
  if (asksOf(box).length >= MOST) return undefined
  const id = newId(), free = isFree(box), team = box.one('house', 'house')?.joins?.team
  box.quietly(() => {
    if (free) bringIn(box, { name, email, team }, id)
    else box.put('stay', { id, steps: [], trail: [], asks: { name, email, at: now }, by: id, at: now })
    for (const to of box.all('person')) if (works(to) && !to.agent && to.access === 'owner') box.put('notice', { id: newId(), to: to.id, by: to.id, at: now, words: free ? say(`${name} came in by the address of the house.`, `${name} đã vào bằng địa chỉ chung.`) : say(`${name} asks to come in.`, `${name} xin vào làm việc ở đây.`), on: { of: 'stay', id } })
  })
  return id
}
/** What nobody answered in a month is over. */
export const forgetAsks = (box: Box, now = Date.now()) => box.quietly(() => { for (const one of asksOf(box)) if (now - one.asks!.at > LASTS) box.drop('stay', one.id) })

/** An invitation went out: it stands on the thread of whoever it is for, and the one before it is over. */
export function invited(box: Box, id: string, link: StayLink) {
  box.quietly(() => { if (box.one('stay', id)) box.patch('stay', id, { link }); else box.put('stay', { id, steps: [], trail: [], link, by: link.by, at: link.at }) })
}
export type LinkState = 'none' | 'sent' | 'opened' | 'used' | 'over' | 'off'
export const linkState = (link: StayLink | undefined, now = Date.now()): LinkState => (!link ? 'none' : link.used ? 'used' : link.off ? 'off' : link.until < now ? 'over' : link.opened ? 'opened' : 'sent')
export const stillOpens = (is: LinkState) => is === 'sent' || is === 'opened'
/** Everybody who was invited and is here: what still opens something first, then what is over, then whoever came in; the newest first in each. Whoever
 *  asked by themselves was not invited: they stand under who asks. */
export function invitesOf(box: Pick<Box, 'all' | 'one'>, now = Date.now()) {
  const rank = { sent: 0, opened: 0, over: 1, off: 1, used: 2, none: 3 }
  return box.all('stay').flatMap(({ id, link }) => { const person = box.one('person', id); return link && link.by !== id && person && works(person) ? [{ person, link, is: linkState(link, now) as Exclude<LinkState, 'none'> }] : [] })
    .sort((a, z) => rank[a.is] - rank[z.is] || z.link.at - a.link.at)
}
/** An invitation that opens nothing any more goes out of the list for good. The person and what they did stay. */
export function clearInvite(box: Box, id: string) {
  const stay = box.one('stay', id), is = linkState(stay?.link)
  if (stay && (is === 'over' || is === 'off')) box.patch('stay', id, { link: undefined, at: Date.now() })
}
