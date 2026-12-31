// origin: a partner's rules, taken over as code and set on the box. What waits in marketing: posts that failed or stand still, products without words or
// pictures, and what is out and could be passed on. A number that cannot be known is left out, never shown as none.
import type { Box } from '../base/box.ts'
import type { Pitch } from '../base/model.ts'
import type { Good } from '../till/goods.ts'
import { dayKey } from '../fields/values.ts'
import { QUIET, addDays, dayOfPitch, quietOn, spanOf, stamp, standOf } from './post.ts'

export const BACK = 14
export type WaitKind = 'failed' | 'words' | 'asks' | 'unplanned' | 'quiet' | 'facts' | 'photos' | 'again'
export interface Wait { is: WaitKind; n: number; bad?: true; to: string[] }
type Here = Pick<Box, 'one' | 'all'>
/** One line for each thing that waits, those with nothing left out. */
export function waitsOf(box: Here, now: string): Wait[] {
  const pitches = box.all('pitch'), stands = pitches.map((one) => standOf(one, now)), many = (stand: string) => stands.filter((one) => one === stand).length, week = spanOf(now.slice(0, 10), 'week')
  const planned = pitches.flatMap((one) => { const when = dayOfPitch(one, (at) => stamp(new Date(at))); return when ? [{ to: one.to.map((each) => each.outlet), day: when.slice(0, 10) }] : [] })
  const all: Wait[] = [{ is: 'failed', n: many('failed'), bad: true, to: ['posts', 'all', 'failed'] }, { is: 'words', n: box.all('copy').filter((one) => one.state === 'asks').length, to: ['words', 'check'] }, { is: 'asks', n: many('asks'), to: ['posts', 'all', 'asks'] }, { is: 'unplanned', n: many('yes') + many('due'), to: ['posts', 'all', many('due') ? 'due' : 'yes'] }, { is: 'quiet', n: quietOn(box.all('outlet'), planned, week).length, bad: true, to: ['posts'] }]
  return all.filter((one) => one.n > 0)
}
export { QUIET }
// Two weekly planning cycles let a post published late in one week appear in the next review.
export function toPassOn(box: Here, today: string): { waits: Pitch[]; out: number } {
  const cutoff = addDays(today, -BACK), shared = new Set<string>()
  for (const entry of box.all('stint')) if (entry.pitch && entry.did === 'again') shared.add(entry.pitch)
  const waits: Pitch[] = []
  let out = 0
  for (const post of box.all('pitch')) {
    if (post.hidden || !post.to.some(target => target.state === 'out' && target.at && dayKey(target.at) >= cutoff)) continue
    out++
    if (!shared.has(post.id)) waits.push(post)
  }
  waits.sort((a, b) => outAt(b) - outAt(a))
  return { waits, out }
}
export const outAt = (one: Pitch) => Math.min(...one.to.flatMap((to) => (to.state === 'out' && to.at ? [to.at] : [])))
const blank = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
/** So many products lack words or facts, or a picture, and the table of the first. No `n`: no table of what is sold has a place for it. */
export function lacking(box: Here, goods: readonly Good[], what: 'words' | 'picture'): { n?: number; table?: string } {
  const tables = new Map(box.all('table').map((one) => [one.id, one])), those = goods.flatMap((good) => { const row = box.one('row', good.id), sell = row && tables.get(row.table)?.sell, fields = what === 'words' ? [sell?.words, ...(sell?.facts ?? [])].filter((one): one is string => !!one) : sell?.picture ? [sell.picture] : []; return row && fields.length ? [{ table: row.table, lacks: fields.some((field) => blank(row.values[field])) }] : [] })
  const lacks = those.filter((one) => one.lacks); return those.length ? { n: lacks.length, table: lacks[0]?.table } : {}
}
/** All of it on one list, what is wrong first. */
export function todoOf(box: Here, goods: readonly Good[], now: string): Wait[] {
  const photos = lacking(box, goods, 'picture'), more: Wait[] = [{ is: 'facts', n: lacking(box, goods, 'words').n ?? 0, to: ['words'] }, { is: 'photos', n: photos.n ?? 0, to: ['tables', ...(photos.table ? [photos.table] : [])] }, { is: 'again', n: toPassOn(box, now.slice(0, 10)).waits.length, to: ['posts', 'all', 'out'] }]
  return [...waitsOf(box, now), ...more.filter((one) => one.n > 0)]
}
