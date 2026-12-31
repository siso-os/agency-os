// origin: siso build. Everything with somebody's name on it, out of every table, page and checklist, and what can be done with it. No
// page here, so an agent and a server ask the same.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Day, Field, Person, Row, Table } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { fold, to } from '../base/words.ts'
import { doneIn, isLate, roundsNow } from '../checks/rounds.ts'
import { HOUR, MINUTE, dayAfter, dayIn, fromWall, timesIn, wallOf, zoneOf, type Time } from '../calendar/times.ts'
import { isIn, offOn, workOf as hoursOfHouse } from '../calendar/free.ts'
import { textOf, type Block } from '../docs/write.ts'
import { live } from '../docs/pages.ts'
import { weekdayOf } from '@siso-blocks/bos'
import { dayAt, dayKey, doneOf, empty, isDone, list, makeRow, num, setValue, waitsUntil } from '../fields/api.ts'
import { hrefOn } from '../roles/pages.ts'
import { changePlan, pickOf, targetOf } from './plan.ts'
import type { Known, Read } from './read.ts'

export type Heap = 'late' | 'today' | 'week' | 'later' | 'none'
export const HEAPS: Heap[] = ['late', 'today', 'week', 'later', 'none']
export interface Work { key: string; of: 'row' | 'todo' | 'round' | 'make'; id: string; title: string; /** Where it comes from. */ where: string; icon?: string; href: string
  /** The day it is wanted by, and the hour that was set aside for it. */
  due?: string; /** It cannot be begun before this day, or it has no day of its own and can be begun since today. */ from?: string; hour?: Time; late?: boolean; row?: Row; table?: Table; block?: string
  /** Its parts: how many are done. */
  parts?: { done: number; of: number }; inside?: string; time?: string }

export const whoOf = (table: Table) => table.fields.find((one) => one.type === 'person'), dueOf = (table: Table) => table.fields.find((one) => one.type === 'date' && one.due) ?? table.fields.filter((one) => one.type === 'date').at(-1)
/** The field that says which other row of the same table this one is a part of. */
export const insideOf = (table: Table) => table.fields.find((one) => one.type === 'link' && one.to === table.id)
const isWork = (table: Table) => !!whoOf(table) && !!doneOf(table)
/** Where a task goes that somebody jots down: the table chosen for it, else the first that has a person, a day and an end. */
export const tasksTable = (tables: Table[]): Table | undefined => { const some = [...tables].sort((a, z) => a.order - z.order); return some.find((one) => one.use === 'tasks') ?? some.find((one) => isWork(one) && one.fields.some((field) => field.type === 'date' && field.due)) ?? some.find((one) => isWork(one) && dueOf(one)) }
const blocksOf = (body: unknown[]): Block[] => (body as Block[]).flatMap((one) => [one, ...blocksOf(one.children ?? [])])
const mentions = (block: Block, who: string) => Array.isArray(block.content) && block.content.some((bit) => bit.type === 'mention' && bit.props.of === 'person' && bit.props.id === who)

/** `who` null: what nobody has. */
export function workOf(box: Box, who: string | null, now = Date.now()): Work[] {
  const today = dayKey(now), tables = box.all('table').filter(isWork), rows = box.all('row').filter((one) => !one.bin), hours = new Map(who ? timesIn(box, dayAt(today), dayAt(today) + 60 * 24 * HOUR).filter((one) => one.row && isIn(one, who)).reverse().map((one) => [one.row!, one]) : []), out: Work[] = []
  for (const table of tables) {
    const own = rows.filter((one) => one.table === table.id), fields = table.fields.filter((one) => one.type === 'person'), due = dueOf(table), inside = insideOf(table)
    for (const row of own) {
      if (isDone(table, row) || !(who ? fields.some((field) => list(row.values[field.id]).includes(who)) : fields.every((field) => empty(row.values[field.id])))) continue
      const parts = inside ? own.filter((one) => list(one.values[inside.id]).includes(row.id)) : [], up = inside ? list(row.values[inside.id])[0] : undefined, day = due && String(row.values[due.id] ?? '').slice(0, 10), wait = waitsUntil(row, today), from = wait ?? (row.notBefore && !day ? today : undefined)
      out.push({ key: row.id, of: 'row', id: row.id, title: rowName(box, row.id), where: table.name, icon: table.icon, href: hrefOf(box, { of: 'row', id: row.id }), due: day || undefined, ...(from ? { from } : {}), late: !wait && !!day && day < today, hour: hours.get(row.id), row, table, ...(parts.length ? { parts: { done: parts.filter((one) => isDone(table, one)).length, of: parts.length } } : {}), ...(up && box.one('row', up) ? { inside: rowName(box, up) } : {}) })
    }
  }
  if (who) {
    // A line a task was made of stands here once: as that task, done or not.
    const isTask = (block: Block, who: string) => Array.isArray(block.content) && block.content.some((bit) => { const row = bit.type === 'mention' && bit.props.of === 'row' ? box.one('row', bit.props.id) : undefined; return !!row && !row.bin && tables.find((one) => one.id === row.table)?.fields.some((field) => field.type === 'person' && list(row.values[field.id]).includes(who)) })
    for (const doc of live(box.all('doc'))) for (const block of blocksOf(doc.body)) if (block.type === 'checkListItem' && !block.props?.checked && mentions(block, who) && !isTask(block, who)) { const title = textOf([{ ...block, children: [] }], (of, id) => (of === 'person' && id === who ? '\u0000' : of === 'person' ? (box.one('person', id)?.name ?? '') : of === 'row' ? rowName(box, id) : (box.one('doc', id)?.title ?? ''))).replace(/\s+/g, ' ').replace(/^[\s,:;\u0000-]+/, '').replaceAll('\u0000', called(box.one('person', who))).trim(); if (title) out.push({ key: `${doc.id}.${block.id}`, of: 'todo', id: doc.id, block: block.id, title, where: doc.title, icon: doc.icon ?? 'FileText', href: to('docs', doc.id) }) }
    for (const { list: one, round } of roundsNow(box, now, who)) if (!round.done && (round.who === who || one.who.includes(who))) { const href = one.page ? to('docs', one.page) : hrefOf(box, { of: 'round', id: round.id }); if (hrefOn(box, href)) out.push({ key: round.id, of: 'round', id: round.id, title: one.name, where: '', icon: one.icon, href, due: round.day, late: isLate(one, round, now), time: one.time, parts: { done: doneIn(round), of: round.steps.length } }) }
    const lang = box.one('house', 'house')?.lang === 'vi' ? 'vi' : 'en'
    for (const run of box.all('make')) if (run.who === who && (run.state === 'wait' || run.state === 'on')) { const href = hrefOf(box, { of: 'make', id: run.id }); if (hrefOn(box, href)) out.push({ key: run.id, of: 'make', id: run.id, title: `${lang === 'vi' ? 'Làm' : 'Make'} ${run.n.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB')} × ${rowName(box, run.row)}`, where: run.number, icon: 'Hammer:action', href, ...(run.due ? { due: run.due } : {}) }) }
  }
  return out
}
/** The day it stands on: the hour set aside for it, else the day it can be begun when that is still to come, else the day it is wanted by. */
export const dayOf = (one: Work) => (one.hour ? dayKey(one.hour.start) : one.from ?? one.due)
export function heapOf(one: Work, today: string): Heap { const day = dayOf(one); return !day ? 'none' : day < today ? 'late' : day === today ? 'today' : day <= dayAfter(today, 7 - weekdayOf(today)) ? 'week' : 'later' }
/** In heaps, by hand where somebody put them in order, else by day and hour. */
export function heapsOf(work: Work[], today: string, sort: Person['sort'] = {}, plan: Person['dayPlan'] = []): Map<Heap, Work[]> {
  const out = new Map<Heap, Work[]>(HEAPS.map((one) => [one, []])), when = (one: Work) => `${dayOf(one) ?? '9'} ${one.hour ? String(one.hour.start).padStart(15, '0') : (one.time ?? '~')}`
  const picks = new Set(plan.map(pick => pick.id)), seen = new Set<string>()
  for (const one of work) {
    if (seen.has(one.key)) continue
    seen.add(one.key)
    const picked = picks.has(one.key) && !waitsUntil(one.row, today)
    out.get(picked ? 'today' : heapOf(one, today))!.push(one)
  }
  for (const heap of out.values()) heap.sort((a, z) => { const x = sort[a.key], y = sort[z.key]; return x !== undefined && y !== undefined ? x - y : when(a) === when(z) ? (x ?? 0) - (y ?? 0) : when(a) < when(z) ? -1 : 1 })
  return out
}
/** Puts it before another in the same heap, or at the end. What is no longer there is forgotten on the way. */
export function putBefore(box: Box, heap: Work[], key: string, before: string | null) {
  const left = heap.map((one) => one.key).filter((one) => one !== key), at = before ? left.indexOf(before) : left.length
  left.splice(at < 0 ? left.length : at, 0, key)
  const open = new Set([...workOf(box, box.me).map((one) => one.key)]), was = box.one('person', box.me)?.sort ?? {}
  box.patch('person', box.me, { sort: { ...Object.fromEntries(Object.entries(was).filter(([one]) => open.has(one))), ...Object.fromEntries(left.map((one, n) => [one, n])) } })
}
/** Whether somebody can give it another day. A round has its own; a line of a page has none. */
export const canMove = (one: Work) => one.of === 'row' && !!one.table && !!dueOf(one.table)
export function moveTo(box: Box, one: Work, day: string | null) {
  const due = one.table && dueOf(one.table)
  if (!one.row || !due) return
  // One that waits for its day is moved by that day. It is never wanted before it can be begun.
  const now = dayIn(Date.now(), zoneOf(box)), waits = waitsUntil(one.row, now), ahead = !!waits && !!day && day > now, until = ahead && one.due && one.due > day ? one.due : ahead && !one.due ? undefined : day ?? undefined
  box.together(() => { if (one.row!.notBefore && (waits || (day && day < one.row!.notBefore))) box.patch('row', one.row!.id, { notBefore: ahead ? day : undefined }); setValue(box, box.one('row', one.row!.id)!, due.id, until); if (one.hour && !one.hour.on && dayKey(one.hour.start) !== day) box.drop('day', one.hour.root) })
}
/** The day a heap means, when something is dropped on it. */
export const dayFor = (heap: Heap, today: string): string | null => (heap === 'none' ? null : heap === 'today' || heap === 'late' ? today : heap === 'week' ? (weekdayOf(today) < 5 ? dayAfter(today) : dayAfter(today, Math.min(1, 7 - weekdayOf(today)))) : dayAfter(today, 8 - weekdayOf(today)))
/** A round and a run of the workshop are done on their own page: the steps and what was used are said there. */
export const canTick = (one: Work) => one.of === 'row' || one.of === 'todo'
function unpick(box: Box, one: Work) {
  const pick = pickOf(box.one('person', box.me), one.key)
  if (pick) changePlan(box, targetOf(one), false, pick)
}
export function finish(box: Box, one: Work) {
  box.together(() => { unpick(box, one); markDone(box, one) })
}
function markDone(box: Box, one: Work) {
  if (one.of === 'row' && one.row && one.table) { const done = doneOf(one.table)!; return setValue(box, one.row, done.field.id, done.done.id) }
  const doc = one.of === 'todo' ? box.one('doc', one.id) : undefined, tick = (blocks: Block[]): Block[] => blocks.map((block) => (block.id === one.block ? { ...block, props: { ...block.props, checked: true } } : block.children?.length ? { ...block, children: tick(block.children) } : block))
  if (doc) box.patch('doc', doc.id, { body: tick(doc.body as Block[]), by: box.me, at: Date.now() })
}
/** An hour of the day for a task: its own event, moved when it has one. */
export function giveHour(box: Box, one: Work, start: number, minutes = Math.min(8 * 60, lengthOf(one)) || 60): Day {
  const end = start + minutes * MINUTE
  if (one.hour && !one.hour.on) { box.patch('day', one.hour.root, { start, end: start + (one.hour.end - one.hour.start) }); return box.one('day', one.hour.root)! }
  return box.put('day', { id: newId(), title: one.title, start, end, people: [box.me], tone: 'action', by: box.me, ...(one.row ? { row: one.row.id } : {}) })
}
const HOURS = new Set(['hours', 'hour', 'estimate', 'effort', 'gio', 'so gio', 'uoc tinh', 'uoc luong'])
const hoursField = (table: Table): Field | undefined => table.fields.find((one) => one.type === 'number' && HOURS.has(fold(one.name)))
/** Minutes somebody thinks it takes, nought when nobody said. */
export const lengthOf = (one: Work) => { const field = one.table && hoursField(one.table); return field && one.row ? Math.round(num(one.row.values[field.id]) * 60) : 0 }
export interface Load { minutes: number; of: number; meetings: number; tasks: number }
/** How full somebody's week is: what is in the calendar, and what is due by its end. A task without a length counts as an hour. */
export function loadOf(box: Box, one: Person, now = Date.now()): Load {
  const today = dayKey(now), monday = dayAfter(today, 1 - weekdayOf(today)), sunday = dayAfter(monday, 6), work = hoursOfHouse(box.one('house', 'house')), full = (one.hours ?? work.days.length * (work.until - work.from - 1)) * 60, off = work.days.filter((day) => offOn(box, one, dayAfter(monday, day - 1))).length
  const meetings = timesIn(box, dayAt(monday), dayAt(dayAfter(sunday))).filter((time) => !time.all && isIn(time, one.id)).reduce((n, time) => n + (time.end - time.start) / MINUTE, 0)
  const tasks = workOf(box, one.id, now).filter((each) => each.of === 'row' && !each.hour && !!each.due && each.due <= sunday && (each.from ?? '') <= sunday).reduce((n, each) => n + (lengthOf(each) || 60), 0)
  return { minutes: meetings + tasks, meetings, tasks, of: Math.max(0, full - (full / Math.max(1, work.days.length)) * off) }
}
/** From one to another. Whoever else is on it stays. */
export function handTo(box: Box, one: Work, from: string | null, who: string | null) {
  const field = one.table && whoOf(one.table)
  if (!one.row || !field || from === who) return
  const now = list(one.row.values[field.id]).filter((id) => id !== from)
  box.together(() => { if (from === box.me) unpick(box, one); setValue(box, one.row!, field.id, who ? [...new Set([...now, who])] : now); if (who && who !== box.me && !box.one('person', who)?.agent) box.put('notice', { id: newId(), to: who, by: box.me, at: Date.now(), words: box.one('house', 'house')?.lang === 'vi' ? `giao cho bạn: ${one.title}` : `gave you ${one.title}`, on: { of: 'row', id: one.row!.id } }) })
}

/** What the words after #, ! and @ can mean for a table. The state it starts in is not one of them. */
export function knownIn(box: Box, table: Table | undefined): Known[] {
  const state = table && doneOf(table)?.field.id, fields = table?.fields ?? []
  return [
    ...box.all('person').filter((one) => !one.left && one.access !== 'guest').map((one): Known => ({ words: one.name, is: 'who', value: one.id })),
    ...fields.filter((one) => (one.type === 'choice' || one.type === 'choices') && one.id !== state).flatMap((field) => (field.options ?? []).map((one): Known => ({ words: one.label, is: 'choice', field: field.id, value: one.id, many: field.type === 'choices' }))),
    ...fields.filter((one) => one.type === 'link' && one.to !== table!.id).flatMap((field) => box.all('row').filter((row) => row.table === field.to && !row.bin).map((row): Known => ({ words: rowName(box, row.id), is: 'link', field: field.id, value: row.id, many: true }))),
    ...box.all('table').filter((one) => one.id !== table?.id && isWork(one)).map((one): Known => ({ words: one.name, is: 'table', value: one.id })),
  ]
}
/** Writes down what was read: a row, and an hour in the calendar when one was said. */
export function jot(box: Box, said: Read, { inside, from, start }: { inside?: Row; from?: string; /** What the list it is written in asks of its rows, when the line says nothing about it. */ start?: Row['values'] } = {}): Row | undefined {
  const table = box.one('table', inside?.table ?? said.table) ?? tasksTable(box.all('table')), who = table && whoOf(table), due = table && dueOf(table), up = table && insideOf(table), zone = zoneOf(box)
  if (!table || !said.title) return
  return box.together(() => {
    const asked = said.table ? {} : start ?? {}, people = said.who.length ? said.who : who && list(asked[who.id]).length ? list(asked[who.id]) : [box.me], row = makeRow(box, table, { ...asked, [table.fields[0]!.id]: said.title, ...(who ? { [who.id]: people } : {}), ...(due && said.day ? { [due.id]: said.day } : {}), ...(up && inside ? { [up.id]: [inside.id] } : {}), ...said.values })
    if ((said.again && said.day) || from || said.notBefore) box.patch('row', row.id, { ...(said.notBefore ? { notBefore: said.notBefore } : {}), ...(said.again && said.day ? { again: { repeat: said.again, start: said.day, ...(said.after ? { after: true as const } : {}) } } : {}), ...(from ? { from } : {}) })
    if (said.day && said.time !== undefined) { const start = fromWall(wallOf(said.day) + said.time * MINUTE, zone); box.put('day', { id: newId(), title: said.title, start, end: said.until !== undefined ? fromWall(wallOf(said.day) + said.until * MINUTE, zone) : start + HOUR, people, tone: 'action', by: box.me, row: row.id }) }
    for (const id of people) if (id !== box.me && !box.one('person', id)?.agent) box.put('notice', { id: newId(), to: id, by: box.me, at: Date.now(), words: box.one('house', 'house')?.lang === 'vi' ? `giao cho bạn: ${said.title}` : `gave you ${said.title}`, on: { of: 'row', id: row.id } })
    return row
  })
}
/** This minute, on the clock of the house. */
export const nowIn = (box: Box, now = Date.now()) => { const day = dayIn(now, zoneOf(box)); return { day, minute: Math.floor((now - fromWall(wallOf(day), zoneOf(box))) / MINUTE), vi: box.one('house', 'house')?.lang === 'vi' } }

/** The next three when the day is busy. Keep a day of four intact, including past times. */
export function agendaOf<T extends { start: number; end: number; all?: boolean }>(entries: T[], now: number, expanded: boolean) {
  const times = [...entries].sort((a, b) => a.start - b.start || a.end - b.end)
  const next = times.find(item => !item.all && item.start >= now) ?? times.find(item => !item.all && item.end > now)
  const first = Math.max(0, Math.min(next ? times.indexOf(next) : times.length, times.length - 3))
  return { items: expanded || times.length <= 4 ? times : times.slice(first, first + 3), next, more: times.length > 4 ? times.length - 3 : 0 }
}

/** Suggestions are work the person can actually pick, never a change to the plan. */
export function suggestions(heaps: Map<Heap, Work[]>, today: string) {
  return HEAPS.flatMap(heap => heap === 'today' ? [] : heaps.get(heap) ?? [])
    .filter(one => one.row && !waitsUntil(one.row, today))
    .sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || a.row!.made - b.row!.made)
    .slice(0, 3)
}
