// origin: siso build. A ready-made business opened: as it would stand here, to walk around in, and laid down for good under your own name.
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import { KINDS, newId, type Change, type Deed, type Held, type House, type Person } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { testsOf } from '../hands/names.ts'
import { setUp, type SaidShape } from '../hands/shape.ts'
import { trial } from '../hands/trial.ts'
import { dayKey, makeRow } from '../fields/values.ts'
import { HOUSE } from '../bare.ts'
import { horizon, READY } from './list.ts'
import { PRE } from './at.ts'

/** The day it was written on: its examples' days are moved from there, by whole weeks, so a Monday stays one. */
export type Kept = SaidShape & { made: string; /** Places it can do without at first: a law firm keeps no shelf. Each comes back with one press in the settings. */ without?: string[] }
const DAY = 86_400_000, IS_DAY = /^\d{4}-\d{2}-\d{2}/
/** Those that have been read. An agent's tool answers at once, so it finds its own here. */
export const KEPT = new Map<string, Kept>()
export async function openKept(id: string): Promise<Kept> { let kept = KEPT.get(id); if (!kept) KEPT.set(id, kept = ((await import(`./all/${id}.json`)) as { default: Kept }).default); return kept }
const moved = (said: string, by: number) => { const on = new Date(`${said.slice(0, 10)}T12:00:00Z`); return new Date(on.getTime() + by * DAY).toISOString().slice(0, 10) + said.slice(10) }

export interface How { /** What it is called here. */ name?: string; /** With its example rows. */ rows?: boolean; /** And what its owner does first, on their list. */ first?: boolean; /** The example rows are shared out among everybody here, and are not all yours. */ shared?: boolean; now?: number }
/** What is said to `set_up`, for this box: days near today, you wherever a person stands, and no name twice. */
export function saidFor(box: Box, kept: Kept, { name, rows = true, shared, now = Date.now() }: How = {}): SaidShape {
  const { made, without: _without, ...said } = structuredClone(kept), weeks = Math.round((now - Date.parse(`${made}T12:00:00Z`)) / DAY / 7) * 7, who = box.one('person', box.me), me = (who?.agent ? box.all('person').find((one) => one.access === 'owner') : who)?.name
  const had = new Set(box.all('table').map((one) => fold(one.name))), called = new Map<string, string>()
  for (const table of said.tables ?? []) if (table.name && had.has(fold(table.name))) called.set(fold(table.name), `${table.name} ${[2, 3, 4, 5, 6, 7, 8, 9].find((n) => !had.has(fold(`${table.name} ${n}`))) ?? 10}`)
  // Whoever stands there in the examples is somebody here, the same one each time.
  const team = shared ? box.all('person').filter((one) => !one.agent && !one.left && one.access !== 'guest') : [], parts = new Map<string, string>(), whose = (value: unknown, row: number) => { if (!team.length) return me; const key = typeof value === 'string' && !/^me$/i.test(value) ? value : `row ${row}`; if (!parts.has(key)) parts.set(key, team[parts.size % team.length]!.name); return parts.get(key) }
  const callIt = (one: string) => called.get(fold(one)) ?? one
  for (const table of said.tables ?? []) {
    if (table.name) table.name = callIt(table.name)
    for (const field of table.fields ?? []) if (field.to) field.to = callIt(field.to)
    for (const move of table.stock?.moves ?? []) move.with = callIt(move.with)
    if (table.stock?.counted) table.stock.counted = moved(table.stock.counted, weeks)
    if (table.stock && !rows) { delete table.stock.coming; delete table.stock.slips }
    for (const slip of table.stock?.slips ?? []) slip[2] = moved(slip[2], weeks)
    const people = new Set((table.fields ?? []).filter((one) => one.type === 'person').map((one) => one.name))
    table.rows = rows ? (table.rows ?? []).map((row, n) => Object.fromEntries(Object.entries(row).flatMap(([field, value]) => (people.has(field) ? (value && me ? [[field, whose(value, n)]] : []) : [[field, typeof value === 'string' && IS_DAY.test(value) ? moved(value, weeks) : value]])))) : []
  }
  const screens = new Set(box.all('screen').map((one) => fold(one.name)))
  said.screens = said.screens?.map((one) => { const [own = '', ...rest] = one.split(':'); return screens.has(fold(own)) ? `${own} 2:${rest.join(':')}` : one })
  for (const one of said.numbers ?? []) { if (one.about) one.about = callIt(one.about); if (one.goal?.until) one.goal.until = moved(one.goal.until, weeks) }
  const house = box.one('house', 'house')
  const preset = READY.find((one) => one.picture === said.business?.picture)
  if (preset && said.business) {
    if (house && (house.ground !== HOUSE.ground || house.groundChosen)) delete said.business.picture
    else said.business.picture = horizon[preset.id] ?? preset.picture
  }
  return { ...said, ...(said.business ? { business: { ...said.business, ...(name?.trim() ? { name: name.trim() } : {}) } } : {}) }
}
/** What only a person can do, on the list of whoever opened it. */
function firstSteps(box: Box, kept: Kept, rows: boolean): void {
  const table = box.one('table', 'tasks'), vi = box.one('house', 'house')!.lang === 'vi', who = table?.fields.find((one) => one.type === 'person'), due = table?.fields.find((one) => one.due), today = dayKey(Date.now()); if (!table || !who) return
  const steps = [...(kept.outside?.some((one) => one.page) ? [vi ? 'Xem trang chính rồi mở cho khách' : 'Look at the front page, then open it'] : []), ...(rows ? [vi ? 'Thay các ví dụ bằng dữ liệu của bạn' : 'Put your own in place of the examples'] : []), vi ? 'Mời những người làm cùng bạn' : 'Invite the people you work with']
  for (const name of steps) makeRow(box, table, { [table.fields[0]!.id]: name, [who.id]: [box.me], ...(due ? { [due.id]: today } : {}) })
}
/** What it changes here, before any of it is done. */
export function wouldLay(box: Box, kept: Kept, how: How = {}): Change[] { const { on, step } = trial(box, box.me); on.together(() => { setUp(on, saidFor(box, kept, how), (table, given) => testsOf(on, table, given)); if (how.first) firstSteps(on, kept, how.rows !== false); if (how.first && kept.without?.length && isEmpty(box)) on.patch('house', 'house', { places: kept.without.map((id) => `-${id}`) }) }); return step() }
/** Nothing was kept here before, and nobody has chosen their places yet. */
const isEmpty = (box: Box) => !box.one('house', 'house')?.places?.some((one) => !one.startsWith('+')) && !box.all('row').length && !box.all('order').length

const opened = new WeakMap<Box, Map<string, Promise<Deed>>>()
/** It stands as a deed that waits for a yes. A page outside keeps its own name: there is one front page. Its addresses stay the same each time, so a table of it can be opened again. */
export function standing(box: Box, id: string): Promise<Deed> {
  const all = opened.get(box) ?? new Map<string, Promise<Deed>>(); opened.set(box, all)
  let deed = all.get(id)
  if (!deed) all.set(id, deed = openKept(id).then((kept) => {
    const changes = wouldLay(box, kept), names = new Map(changes.filter((one) => !one.was && one.of !== 'site').map((one, n) => [one.item, `${PRE}${id}.${n}`]))
    return { id: `${PRE}${id}`, by: box.me, at: Date.now(), tool: 'ready', state: 'asks' as const, told: '', changes: JSON.parse(JSON.stringify(changes).replace(/"([\w-]+)"/g, (as, one: string) => (names.has(one) ? `"${names.get(one)}"` : as))) as Change[] }
  }).catch((error: unknown) => { all.delete(id); throw error }))
  return deed
}
/** It is yours: laid down for good, under your own name. What it did can be taken back. */
export async function begin(box: Box, id: string, how: How): Promise<Change[]> { return box.take(wouldLay(box, await openKept(id), { first: true, ...how }).map((one) => ({ ...one, id: newId() }))) }
/** A workspace's first contents as this business: `openWorkspace(source, () => withReady(bare(…), 'gym'))`. `house` is what stays as you say it. */
export async function withReady(first: Held, id: string, { house, team, ...how }: How & { house?: Partial<House>; /** People who work there already, made up. */ team?: Person[] } = {}): Promise<Held> {
  const box = new Box(memorySource(), team ? { ...first, person: [...(first.person ?? []), ...team] } : first); await begin(box, id, { shared: !!team, ...how })
  if (house) box.patch('house', 'house', house)
  return Object.fromEntries(KINDS.map((kind) => [kind, box.all(kind)])) as Held
}
