// origin: siso build. Which pages somebody's roles open, and which are shown to a few at first. The page asks this from the start, so it is
// little; what is on them the server decides.
import type { Person } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { GROUND, isOn } from '../own/block.ts'
import { exceptions, principals, restricted } from './exceptions.ts'
import { ALWAYS, lotOf, tableLot } from './things.ts'

/** Pages reached from elsewhere (not toggled on Settings -> Blocks). */
export const ASIDE: ReadonlySet<string> = new Set(['paper', 'dept', 'problems', 'begin', 'print', 'settings'])

function withheld(here: World, me: Person | undefined) {
  if (!me || isOwner(me)) return []
  const access = exceptions(here.all('person'))
  return principals(here, me).flatMap(p => access.get(p.id)?.screens ?? [])
}

/** The modules their roles open; nothing said: all of them. */
export function pagesOf(here: World, me: Person | undefined): Set<string> | null {
  if (!me || isOwner(me)) return null
  const blocked = withheld(here, me)
  const chain = principals(here, me), last = chain.at(-1)!
  if ((last.agent && last.boss) || (me.agent && chain.some(p => p.left))) return new Set()
  const granted = (ids: string[]) => new Set(ids.flatMap(id => {
    const role = here.one('role', id)
    return role?.parts.customers?.sees === 'all' ? [...role.opens, 'stores'] : role?.opens ?? []
  }))
  const grants = chain.flatMap(p => !isOwner(p) && p.roles?.length ? [granted(p.roles)] : [])
  if (!grants.length && !blocked.length) return null
  const pages = grants.shift() ?? granted(here.all('role').map(r => r.id))
  for (const grant of grants) for (const page of pages) if (!grant.has(page)) pages.delete(page)
  for (const page of blocked) pages.delete(page)
  return pages
}
/** The modules that are shown to others first (`house.trial`). An owner sees them all; an agent what whoever it works for sees. */
export function closedTo(here: World, me: Person | undefined): Set<string> {
  const mine = me ? principals(here, me).flatMap(p => [p.id, ...(p.roles ?? [])]) : []
  const closed = new Set(me && isOwner(me) ? [] : Object.entries(here.one('house', 'house')?.trial ?? {}).filter(([id, who]) => !ALWAYS.has(id) && !who.some((one) => mine.includes(one))).map(([id]) => id))
  for (const page of withheld(here, me)) closed.add(page)
  return closed
}
export const openTo = <T extends { id: string }>(pages: Set<string> | null, all: T[], closed?: ReadonlySet<string>): T[] => (pages || closed?.size ? all.filter((one) => (!pages || ALWAYS.has(one.id) || pages.has(one.id)) && !closed?.has(one.id)) : all)

/** Whether they see every bill and what all the goods cost, so the whole of the profit. What a page is called is asked before the rights themselves are here
 *  (`limitsOf`, `raises` and `noSupplierPrices` in `rights.ts`), so this goes by the roles alone, and says no where they do not say it. */
export function seesBooks(here: World, me: Person | undefined): boolean {
  if (!me || isOwner(me)) return !!me
  const rule = exceptions(here.all('person')).get(me.id), had = me.agent || me.access === 'guest' ? [] : (me.roles ?? []).flatMap((id) => here.one('role', id) ?? []), roles = rule ? had.map((one) => restricted(one, rule)) : had
  return roles.some((one) => lotOf(one, 'bills').sees === 'all') && here.all('table').filter((one) => !!one.stock || !!one.sell).every((table) => roles.some((one) => { const lot = tableLot(one, table.id); return lot.sees !== 'none' && lot.money !== 'hidden' && !Object.values(lot.columns ?? {}).includes('hidden') }))
}

/** The workspace page id an internal hash link points to (`#/calendar/123` -> `'calendar'`), or undefined. */
export function pageOfHref(href: string | undefined): string | undefined {
  if (!href?.startsWith('#/')) return undefined
  return href.slice(2).split(/[/?#]/)[0] || undefined
}

/** One shared check: is this page on and open for this person? */
export function pageOn(
  here: World & { me?: string },
  id: string,
  me: Person | undefined = here.me ? here.one('person', here.me) : undefined,
  own: ReadonlySet<string> = new Set(),
): boolean {
  const house = here.one('house', 'house')
  const roles = here.all('role')
  const pages = roles.length ? pagesOf(here, me) : null
  if (pages && !ALWAYS.has(id) && !pages.has(id)) return false
  if (closedTo(here, me).has(id)) return false
  if (house && !isOn(house, id) && (own.has(id) || (!ASIDE.has(id) && !GROUND.has(id)))) return false
  return true
}

/** Whether an internal hash link leads to a page that is on for this person (non-hash links pass). */
export const hrefOn = (
  here: World & { me?: string },
  href: string | undefined,
  me?: Person,
  own?: ReadonlySet<string>,
): boolean => {
  const id = pageOfHref(href)
  return !id || pageOn(here, id, me, own)
}
