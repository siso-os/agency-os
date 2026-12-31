// origin: a partner's rules, taken over and set on the box. Until when the books are closed. Small, for every door that writes money asks it.
import type { Lang } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { monthOn, periodOf } from './period.ts'

/** The last closed month. Closing one closes all that came before it, and they are closed in turn. */
export const lastClosed = (world: Pick<World, 'all'>): string | undefined => world.all('closing').reduce<string | undefined>((last, one) => (one.state === 'closed' && (!last || one.id > last) ? one.id : last), undefined)
export const closedUntil = (world: Pick<World, 'all'>): string | undefined => { const last = lastClosed(world); return last && periodOf(last)?.until }
/** Where a paper that came late is written: its own day, or the first day of the first open month, with the month it belongs to. */
export function openDay(world: Pick<World, 'all'>, day: string): { day: string; of?: string } { const last = lastClosed(world); return last && day <= periodOf(last)!.until ? { day: `${monthOn(last, 1)}-01`, of: day.slice(0, 7) } : { day } }
/** "November 2026", "tháng 11/2026". */
export const monthSays = (month: string, lang: Lang): string => (lang === 'vi' ? `tháng ${Number(month.slice(5))}/${month.slice(0, 4)}` : new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00`)))
