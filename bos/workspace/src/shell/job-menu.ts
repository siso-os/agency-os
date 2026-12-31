// origin: siso build. Role-adaptive daily menu curation: each job opens to its 5-7 daily pages, with every other permitted page
// folded cleanly under "More". Curation never grants access and never hides a page a person can open today.
import type { NotchPlace } from '@siso-blocks/bos'
import { isOwner, type World } from '../base/line.ts'
import type { Person } from '../base/model.ts'
import { thumbRows } from './rows.ts'

export const DAILY_MIN = 5
export const DAILY_MAX = 7

/** The daily page ids configured across this person's roles (ordered by role.order, deduplicated).
 *  Returns null for owners, roleless members, or when no role has configured a daily list (leaving the default menu untouched). */
export function dailyFor(here: World, me: Person | undefined): string[] | null {
  if (!me || isOwner(me) || !me.roles?.length) return null
  const held = me.roles
    .map((id) => here.one('role', id))
    .filter((one): one is NonNullable<typeof one> => !!one)
    .sort((a, z) => a.order - z.order || a.name.localeCompare(z.name))
  const out: string[] = []
  for (const role of held) {
    for (const id of role.daily ?? []) {
      if (id && !out.includes(id)) out.push(id)
    }
  }
  return out.length ? out : null
}

/** Split permitted non-aside places into daily rows (min 5 when available, max 7) and the remaining rows under "More".
 *  Never grants access: ids not present in `places` are ignored. Never drops a permitted page: `daily.length + more.length === there.length`. */
export function splitDaily(
  places: readonly NotchPlace[],
  dailyIds: readonly string[],
  opts?: { min?: number; max?: number },
): { daily: NotchPlace[]; more: NotchPlace[]; unreadMore: number } {
  const min = opts?.min ?? DAILY_MIN, max = opts?.max ?? DAILY_MAX
  const there = places.filter((one) => !one.aside)
  const byId = new Map(there.map((one) => [one.id, one]))
  const picked: NotchPlace[] = []
  const seen = new Set<string>()
  const take = (id: string) => {
    if (seen.has(id) || picked.length >= max) return
    const item = byId.get(id)
    if (!item) return
    seen.add(id)
    picked.push(item)
  }
  // Keep Home at the top if present in the permitted places unless already placed explicitly.
  if (byId.has('home') && !dailyIds.includes('home')) take('home')
  for (const id of dailyIds) take(id)
  // Top up to DAILY_MIN from remaining permitted places so the daily list has no sparse gap.
  const floor = Math.min(min, there.length)
  for (const one of there) {
    if (picked.length >= floor) break
    if (!seen.has(one.id)) {
      seen.add(one.id)
      picked.push(one)
    }
  }
  const more = there.filter((one) => !seen.has(one.id))
  const unreadMore = more.reduce((sum, one) => sum + (one.badge ?? 0), 0)
  return { daily: picked, more, unreadMore }
}

/** Pick phone thumb-bar tabs (respecting a job's daily list when configured) and spill hidden badges onto "More". */
export function phoneTabsFor(
  places: readonly NotchPlace[],
  dailyIds?: readonly string[] | null,
  limit = 3,
): { tabs: NotchPlace[]; moreBadge: number } {
  const tabs = dailyIds?.length
    ? splitDaily(places, dailyIds).daily.slice(0, limit)
    : thumbRows([...places]).slice(0, limit)
  const shown = new Set(tabs.map((one) => one.id))
  const moreBadge = places
    .filter((one) => !one.aside && !shown.has(one.id))
    .reduce((sum, one) => sum + (one.badge ?? 0), 0)
  return { tabs, moreBadge }
}
