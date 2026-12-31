// origin: siso build. How somebody's people are doing: what each is on now, what is late with them, and their hours this week. Worked
// out for everybody in one go, so a company of three hundred costs one walk through its rows.
import type { Leave, Person, Row, Shift, Table } from '../base/model.ts'
import { dayAt, dayKey, doneOf, empty, isDone, list } from '../fields/api.ts'
import { daysOn, minutesIn, mondayOf } from '../time/hours.ts'

/** Rows past their day, by who is on them. */
export function lateBy(tables: Table[], rows: Row[], now: number): Map<string, Row[]> {
  const out = new Map<string, Row[]>(), today = dayKey(now), ways = new Map(tables.flatMap((table) => { const who = table.fields.filter((one) => one.type === 'person'), due = table.fields.find((one) => one.type === 'date' && one.due); return who.length && due && doneOf(table) ? [[table.id, { table, who, due }] as const] : [] }))
  for (const row of rows) {
    const way = row.bin ? undefined : ways.get(row.table), at = way && row.values[way.due.id]
    if (!way || empty(at) || dayKey(dayAt(at)) >= today || isDone(way.table, row)) continue
    for (const id of new Set(way.who.flatMap((field) => list(row.values[field.id])))) { const heap = out.get(id); if (heap) heap.push(row); else out.set(id, [row]) }
  }
  return out
}
export interface Pulse { is: 'on' | 'away' | 'free'; /** The running clock, and the row it runs on. */ since?: number; on?: string; kind?: Leave['kind']; late: Row[]; minutes: number; of: number }
export function pulseOf(people: Person[], held: { tables: Table[]; rows: Row[]; shifts: Shift[]; leaves: Leave[] }, now: number): Map<string, Pulse> {
  const late = lateBy(held.tables, held.rows, now), monday = mondayOf(now), end = daysOn(monday, 7), today = dayKey(now), mine = new Map<string, Shift[]>(), off = new Map(held.leaves.filter((one) => one.state === 'yes' && one.from <= today && one.until >= today).map((one) => [one.who, one]))
  for (const one of held.shifts) if ((one.end ?? now) > monday) { const heap = mine.get(one.who); if (heap) heap.push(one); else mine.set(one.who, [one]) }
  return new Map(people.map((one) => {
    const shifts = mine.get(one.id) ?? [], run = shifts.find((shift) => shift.end === undefined), leave = off.get(one.id), away = !!leave || (!!one.away && one.away.until >= today)
    return [one.id, { is: run ? 'on' : away ? 'away' : 'free', since: run?.start, on: run?.on, kind: leave?.kind, late: late.get(one.id) ?? [], minutes: shifts.reduce((n, shift) => n + minutesIn(shift, monday, end, now), 0), of: (one.hours ?? 40) * 60 }]
  }))
}
/** Several people as one. */
export const sumOf = (all: Pulse[]): { on: number; away: number; late: number; minutes: number; of: number } => all.reduce((sum, one) => ({ on: sum.on + Number(one.is === 'on'), away: sum.away + Number(one.is === 'away'), late: sum.late + one.late.length, minutes: sum.minutes + one.minutes, of: sum.of + one.of }), { on: 0, away: 0, late: 0, minutes: 0, of: 0 })
