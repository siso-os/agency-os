// origin: siso build. What was done for a customer, read off where it is written down already: hours on the clock, tasks that are done, visits, pieces made to order,
// jobs at their place. Nothing of it is kept a second time. Hours count once somebody agreed to the week they are in; until then they wait. Pure.
import { rowName } from '../base/links.ts'
import type { Box } from '../base/box.ts'
import type { Row } from '../base/model.ts'
import type { Monthly, MonthlyUnit } from './kinds.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { mondayOn } from '../rota/plan.ts'
import { doneOf, isDone } from '../fields/values.ts'
import { reach } from '../fields/live.ts'
import { MINUTE } from '../time/hours.ts'
import type { Here } from './deal.ts'

export type WorkOf = 'shift' | 'row' | 'commission' | 'errand' | 'visit' | 'day'
/** `id` is "shift/<id>": what a month and a "does not count" name it by. `many` is in the unit asked for, and 0 for what is only there to be read. */
export interface Work { id: string; of: WorkOf; item: string; day: string; words: string; many: number; is: 'ok' | 'waits'; who?: string; at: number; /** Somebody said that it does not count. */ aside?: string }

export const rowsOf = (here: Here, one: Pick<Monthly, 'row'>): Set<string> => (one.row ? reach(here, one.row) : new Set())
/** All of it, the oldest first. `unit` says what is counted; the rest is there with 0. */
export function workFor(here: Here, one: Monthly, unit: MonthlyUnit, now: number): Work[] {
  if (!one.row) return []
  const rows = rowsOf(here, one), zone = zoneOf(here), out: Work[] = [], tables = new Map(here.all('table').map((each) => [each.id, each])), aside = new Map(one.aside.filter((each) => !each.back).map((each) => [each.item, each.why])), from = one.terms[0]!.from
  const add = (of: WorkOf, item: string, at: number, words: string, many: number, is: Work['is'], who?: string) => { const day = dayIn(at, zone), id = `${of}/${item}`, why = aside.get(id); if (day >= from) out.push({ id, of, item, day, words, many, is, at, ...(who ? { who } : {}), ...(why ? { aside: why } : {}) }) }
  const named = (id: string | undefined) => (id && id !== one.row ? rowName(here as Box, id) : '')
  for (const each of here.all('shift')) {
    if (!each.on || !rows.has(each.on)) continue
    const minutes = Math.max(0, Math.floor(((each.end ?? now) - each.start) / MINUTE) - (each.rest ?? 0)), week = here.one('week', `${each.who} ${mondayOn(dayIn(each.start, zone))}`)
    if (minutes) add('shift', each.id, each.start, named(each.on) || each.note || '', unit === 'hours' ? minutes : 0, each.end !== undefined && week?.state === 'yes' ? 'ok' : 'waits', each.who)
  }
  for (const id of rows) {
    const row = id === one.row ? undefined : here.one('row', id), table = row && tables.get(row.table); if (!row || !table || row.bin || !doneOf(table) || !isDone(table, row)) continue
    add('row', id, row.done ?? row.at, rowName(here as Box, id), unit === 'pieces' ? 1 : 0, 'ok', whoOn(here, row))
  }
  for (const each of here.all('commission')) {
    if (!each.row || !rows.has(each.row) || !['check', 'ready', 'over'].includes(each.state)) continue
    // A piece is done on the day they said yes to it; until then it waits for that.
    const step = each.steps.findLast((some) => some.to === (each.state === 'check' ? 'check' : 'ready')); add('commission', each.id, step?.at ?? each.at, each.title, unit === 'pieces' ? 1 : 0, each.state === 'check' ? 'waits' : 'ok', each.maker)
  }
  for (const each of here.all('errand')) if (each.row && rows.has(each.row) && each.state === 'done') add('errand', each.id, each.trail.findLast((some) => some.to === 'done')?.at ?? each.at, each.about || each.number, unit === 'visits' ? 1 : 0, 'ok')
  const booked = new Set<string>()
  for (const each of here.all('visit')) { const row = here.one('thread', each.thread)?.row; if (!row || !rows.has(row) || each.state !== 'yes') continue; booked.add(each.day); if (each.end <= now) add('visit', each.id, each.start, here.one('offer', each.offer)?.name ?? each.name, unit === 'visits' ? 1 : 0, 'ok', each.who) }
  for (const each of here.all('day')) if (each.row && rows.has(each.row) && !booked.has(each.id) && !each.repeat && each.end <= now) add('day', each.id, each.start, each.title, unit === 'visits' ? 1 : 0, 'ok', each.people[0])
  return out.sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1))
}
function whoOn(here: Here, row: Row): string | undefined { const field = here.one('table', row.table)?.fields.find((one) => one.type === 'person'), value = field && row.values[field.id], id = Array.isArray(value) ? value[0] : value; return id ? String(id) : undefined }

export interface Line { words: string; day: string; many: number; waits: number; who: string[]; items: Work[] }
/** The same work as somebody would read it: all hours on one task are one line, and a task that is done and has hours is not said twice. */
export function linesOf(work: readonly Work[]): Line[] {
  const heaps = new Map<string, Line>()
  for (const one of work) {
    if (one.aside) continue
    const key = one.words || '-', at = heaps.get(key) ?? { words: one.words, day: one.day, many: 0, waits: 0, who: [], items: [] }
    at.many += one.many; if (one.is === 'waits') at.waits += one.many; if (one.day > at.day) at.day = one.day; if (one.who && !at.who.includes(one.who)) at.who.push(one.who); at.items.push(one); heaps.set(key, at)
  }
  return [...heaps.values()].sort((a, z) => (a.day < z.day ? 1 : a.day > z.day ? -1 : z.many - a.many))
}
/** What somebody has begun for them and not finished: tasks that are open, and pieces on their way. */
export function underWay(here: Here, one: Monthly): { id: string; of: 'row' | 'commission'; words: string; who?: string; due?: string; /** It waits for their yes, at this address of theirs. */ key?: string }[] {
  if (!one.row) return []
  const rows = rowsOf(here, one), tables = new Map(here.all('table').map((each) => [each.id, each]))
  const tasks = [...rows].flatMap((id) => { const row = id === one.row ? undefined : here.one('row', id), table = row && tables.get(row.table); if (!row || !table || row.bin || !doneOf(table) || isDone(table, row)) return []; const due = table.fields.find((each) => each.type === 'date' && each.due), who = whoOn(here, row), day = due && row.values[due.id]; return [{ id, of: 'row' as const, words: rowName(here as Box, id), ...(who ? { who } : {}), ...(day ? { due: String(day).slice(0, 10) } : {}) }] })
  const pieces = here.all('commission').filter((each) => each.row && rows.has(each.row) && ['asked', 'agreed', 'making', 'check'].includes(each.state)).map((each) => ({ id: each.id, of: 'commission' as const, words: each.title, ...(each.maker ? { who: each.maker } : {}), ...(each.day ? { due: each.day } : {}), ...(each.state === 'check' && !each.tries.at(-1)?.said ? { key: each.key } : {}) }))
  return [...pieces, ...tasks].sort((a, z) => Number('key' in z) - Number('key' in a) || (a.due ?? '9').localeCompare(z.due ?? '9'))
}
