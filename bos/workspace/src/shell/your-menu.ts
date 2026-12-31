// origin: siso build. One person's menu. How a business sorts its places comes in (`rows.ts`, `job-menu.ts`); what this person moved and put
// away is laid over it, once, and every frame draws from what comes out: the side bar, the row along the top, the bar at a phone's thumb and
// what stands behind More. It never adds a page: a place that is not in what comes in is not there, whatever was kept. And it never loses one:
// what is put away stands last behind More, and a page the kept order does not know yet stands where it usually stands.
import { getLocale } from '@siso-blocks/ui'
import type { NotchPlace } from '@siso-blocks/bos'
import type { MenuChoice } from '../yours/index.ts'
import { phoneTabsFor, splitDaily } from './job-menu.ts'
import { partName, type Part } from './rows.ts'

export type MenuEntry = MenuChoice[number]
/** The way back to everything: it can be moved and never put away. */
export const staysIn = (id: string) => id === 'home'
export const putAway = () => (getLocale() === 'vi' ? 'Đã ẩn' : 'Hidden')

/** Everything there is in this person's order. A page that order does not know, for it came with an update, stands beside the one it usually
 *  stands beside; of its two neighbours the later one says where, so it never pushes itself to the front with one that was moved there. */
export function inYourOrder(usual: readonly string[], kept: MenuChoice): MenuEntry[] {
  const out: MenuEntry[] = kept.map((one) => (one.off && staysIn(one.id) ? { ...one, off: undefined } : one)), at = (id: string) => out.findIndex((one) => one.id === id)
  usual.forEach((id, n) => {
    if (at(id) >= 0) return
    let before = -1, after = -1
    for (let k = n - 1; k >= 0 && before < 0; k--) before = at(usual[k]!)
    for (let k = n + 1; k < usual.length && after < 0; k++) after = at(usual[k]!)
    out.splice(after < 0 ? out.length : Math.max(before + 1, after), 0, { id })
  })
  return out
}
/** What is kept after a step. What is not there today (its module is out for a while) keeps its place beside the one before it. */
export function keepOrder(next: MenuEntry[], before: MenuChoice | undefined): MenuChoice {
  const out = next.map(({ id, off, in: part }): MenuEntry => ({ id, ...(off ? { off } : {}), ...(part ? { in: part } : {}) })), there = new Set(out.map((one) => one.id))
  before?.forEach((one, n) => { if (!there.has(one.id)) out.splice(out.findIndex((each) => each.id === before[n - 1]?.id) + 1, 0, one) })
  return out
}

export interface MenuGiven {
  /** In the order of the frame that draws them, each with its part. */
  places: NotchPlace[]
  /** What stands at a phone's thumb as it comes, the first ones first. */
  thumb: readonly string[]
  phone: boolean
  /** The places stand at the side. */
  side: boolean
  /** What their job opens first. */
  daily?: readonly string[] | null
  choice?: MenuChoice
  /** The department they are looking at: its pages stand first, for that is what was asked for. */
  held?: (one: NotchPlace) => boolean
}
export interface Menu {
  /** In order; what is put away last and marked so; then what is never in the menu. */
  places: NotchPlace[]
  /** At a phone's thumb. */
  first: string[]
  /** So many stand in sight in a side bar and the others under More; 0: each under the first of its part. */
  daily: number
  /** As it comes, for whoever arranges it. */
  usual: NotchPlace[]
}
export function yourMenu({ places, thumb, phone, side, daily, choice, held = () => false }: MenuGiven): Menu {
  const aside = places.filter((one) => one.aside), there = places.filter((one) => !one.aside)
  const split = side && daily?.length ? splitDaily(there, daily) : null, comes = split ? [...split.daily, ...split.more] : there, many = split?.daily.length ?? 0
  const tabs = side ? phoneTabsFor(there, daily, 3).tabs : [...new Set(thumb)].flatMap((id) => there.filter((one) => one.id === id)), first = tabs.map((one) => one.id)
  // On a phone the bar at the thumb is the beginning of the menu.
  const usual = phone ? [...tabs, ...comes.filter((one) => !tabs.includes(one))] : comes
  if (!choice) return { places: [...comes, ...aside], first, daily: many, usual }
  const free = new Map(usual.filter((one) => !held(one)).map((one) => [one.id, one])), shown = usual.filter(held), hidden: NotchPlace[] = []
  for (const { id, off, in: part } of inYourOrder([...free.keys()], choice)) {
    const one = free.get(id); if (!one) continue
    if (off) hidden.push({ ...one, hidden: true, part: putAway() })
    else { const name = part && partName(part as Part); shown.push(name ? { ...one, part: name } : one) }
  }
  return { places: [...shown, ...hidden, ...aside], first: shown.slice(0, 4).map((one) => one.id), daily: many, usual }
}
