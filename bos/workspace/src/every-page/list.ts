// origin: siso build. The pages of the round, in the order a day meets them.
import type { Lang } from '../base/kind.ts'
import { groupName, placeLine, WALL } from '../base/wall.ts'
import type { Module } from '../modules.tsx'
import type { Round } from './ask.ts'

export interface Stop { id: string; label: string; line: string; module: Module }
export interface Chapter { name: string; stops: Stop[] }

const CHAPTERS = ['day', 'sell', 'shelf', 'purse', 'push', 'team', 'keep', 'self'] as const
/** Which come first in their chapter; whatever is not named here follows in the order of the wall. */
const ORDER = ['home', 'day', 'calendar', 'flow', 'checks', 'briefingnews', 'inbox', 'customers', 'calls', 'reach', 'orders', 'till', 'deliver', 'after', 'shop', 'goods', 'words', 'stock', 'supply', 'xin', 'buying', 'making',
  'money', 'yes', 'debts', 'cash', 'bank', 'profit', 'repeats', 'marketing', 'posts', 'adverts', 'news', 'found', 'people', 'talk', 'company', 'dept', 'rota', 'time', 'pay', 'tables', 'docs', 'files', 'numbers', 'agents', 'rules']
const rank = (id: string) => { const at = ORDER.indexOf(id); return at < 0 ? ORDER.length : at }
/** What stands in no menu, and is worth a stop in everybody's own house. */
const ASIDE = new Set(['paper', 'settings'])

/** Whether a page has a stop in this round. */
export const hasStop = (one: Module, round: Pick<Round, 'all' | 'leave'>): boolean => (!one.aside || !!round.all || ASIDE.has(one.id)) && !round.leave?.includes(one.id)

/** `open`: what this person may open here. `every`: all there are, for an example that says itself what it shows. */
export function chaptersOf(open: Module[], every: Module[], round: Round, lang: Lang): Chapter[] {
  const only = round.only && new Set(round.only), all = only ? every.filter((one) => only.has(one.id)) : open.filter((one) => hasStop(one, round))
  const left = new Map(all.map((one) => [one.id, one])), stop = (module: Module): Stop => ({ id: module.id, label: module.label, line: module.line ?? placeLine(module.id, lang) ?? '', module })
  const take = (ids: string[]) => ids.flatMap((id) => { const one = left.get(id); left.delete(id); return one ? [stop(one)] : [] }).sort((a, z) => rank(a.id) - rank(z.id))
  const known = CHAPTERS.map((group): Chapter => ({ name: groupName(group, lang), stops: take([...WALL.find(([id]) => id === group)![1], ...(group === 'team' ? ['dept'] : [])]) }))
  return [...known, { name: groupName('more', lang), stops: [...left.values()].sort((a, z) => Number(!!a.aside) - Number(!!z.aside)).map(stop) }].filter((one) => one.stops.length)
}
/** The pages this house has no use for, which another example shows, in the order of the round. */
export function restOf(every: Module[], stops: Stop[]): string[] {
  const had = new Set(stops.map((one) => one.id)), only = every.filter((one) => !had.has(one.id)).map((one) => one.id)
  return chaptersOf([], every, { only }, 'en').flatMap((one) => one.stops.map(({ id }) => id))
}
