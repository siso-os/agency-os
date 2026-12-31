// origin: siso build. Somebody leaves: what they hold, in heaps, and all of it handed on in one step that one undo takes back. What is
// finished stays theirs, and so does every word they wrote.
import type { Box } from '../base/box.ts'
import type { Person, Table } from '../base/model.ts'
import { dayAfter, dayIn, fromWall, timesOf, wallOf, zoneOf } from '../calendar/times.ts'
import { isDone, list } from '../fields/api.ts'
import { isLast, isOwner, lineOf, under, works } from '../base/line.ts'
import { teamNamed } from '../base/teams.ts'
import { heldBy } from '../logins/logins.ts'
import { cancelPendingCloseouts, queueOutsideCloseouts } from './outside.ts'

export type HeapKind = 'people' | 'agents' | 'rows' | 'lists' | 'pages' | 'rooms' | 'days' | 'customers' | 'orders' | 'yes' | 'shifts' | 'teams' | 'logins'
export interface Heap { /** `rows` has one for each table: "rows tasks". */ id: string; kind: HeapKind; table?: Table; items: string[] }

const whoFields = (table: Table) => table.fields.filter((one) => one.type === 'person')
export function heapsOf(box: Box, who: string, now = Date.now()): Heap[] {
  const mine = under(box, who), rows = box.all('row'), heaps: Heap[] = [
    { id: 'people', kind: 'people', items: mine.filter((one) => !one.agent).map((one) => one.id) }, { id: 'agents', kind: 'agents', items: mine.filter((one) => one.agent).map((one) => one.id) },
    ...[...box.all('table')].sort((a, z) => a.order - z.order).map((table): Heap => { const fields = whoFields(table); return { id: `rows ${table.id}`, kind: 'rows', table, items: fields.length ? rows.filter((row) => row.table === table.id && !row.bin && !isDone(table, row) && fields.some((field) => list(row.values[field.id]).includes(who))).map((row) => row.id) : [] } }),
    { id: 'lists', kind: 'lists', items: box.all('list').filter((one) => !one.bin && !one.only && one.who.includes(who)).map((one) => one.id) },
    { id: 'pages', kind: 'pages', items: box.all('doc').filter((one) => !one.bin && !one.only && (one.keeper ?? one.by) === who).map((one) => one.id) },
    { id: 'rooms', kind: 'rooms', items: box.all('room').filter((one) => one.kind === 'room' && one.people.includes(who)).map((one) => one.id) },
    { id: 'customers', kind: 'customers', items: box.all('thread').filter((one) => one.whose === who && one.state !== 'done').map((one) => one.id) },
    { id: 'orders', kind: 'orders', items: box.all('order').filter((one) => one.whose === who && one.state !== 'over' && one.state !== 'cancelled').map((one) => one.id) },
    { id: 'yes', kind: 'yes', items: box.all('gate').filter((one) => !one.off && Array.isArray(one.who) && one.who.includes(who)).map((one) => one.id) },
    { id: 'teams', kind: 'teams', items: (box.one('house', 'house')?.teams ?? []).filter((one) => one.lead === who).map((one) => one.id) },
    // What they keep or know the password of. Whoever gets it changes the password.
    { id: 'logins', kind: 'logins', items: heldBy(box, who).map((one) => one.id) },
    { id: 'shifts', kind: 'shifts', items: box.all('duty').filter((one) => !one.off && one.start > now && (one.who === who || one.told?.who === who)).map((one) => one.id) },
    { id: 'days', kind: 'days', items: box.all('day').filter((one) => one.people.includes(who) && (one.start > now || (!!one.repeat && timesOf([one], now, now + 400 * 86_400_000, zoneOf(box)).length > 0))).map((one) => one.id) },
  ]
  return heaps.filter((one) => one.items.length)
}
const swap = (ids: string[], who: string, to: string | undefined) => [...new Set(ids.flatMap((one) => (one === who ? (to ? [to] : []) : [one])))]
/** Who gets a heap, before anybody says: work goes to whoever does the same and has the least of it, the rest to whoever is above. A shift is open again. */
export function suggest(box: Box, who: string, heap: Heap): { to?: string; same?: true } {
  const all = box.all('person'), one = box.one('person', who), above = lineOf(all).boss.get(who), boss = above ?? all.find((each) => each.id !== who && works(each) && each.access === 'owner')?.id
  if (heap.kind === 'shifts') return {}
  if (heap.kind === 'teams') { const teams = box.one('house', 'house')?.teams ?? [], team = teams.find((each) => each.id === heap.items[0]); return { to: all.find((each) => each.id !== who && works(each) && each.id === boss && team && teamNamed(box, each.team)?.id === team.id)?.id ?? boss } }
  if (heap.kind !== 'rows' && heap.kind !== 'customers' && heap.kind !== 'orders') return { to: boss }
  const same = all.filter((each) => each.id !== who && works(each) && !!one?.role && each.role === one.role && each.team === one.team && !box.one('stay', each.id)?.leaves)
  if (!same.length) return { to: boss }
  const load = (each: Person) => heapsOf(box, each.id).find((other) => other.id === heap.id)?.items.length ?? 0
  return { to: same.map((each) => ({ id: each.id, n: load(each) })).sort((a, z) => a.n - z.n || (a.id < z.id ? -1 : 1))[0]!.id, same: true }
}
/** `to` says who gets each heap, by its id; a heap left out goes to nobody. `left` is when they left: pay counts up to and with that day. */
export function handOver(box: Box, who: string, to: Record<string, string | undefined>, now = Date.now(), left = now) {
  const heaps = heapsOf(box, who, now)
  box.together(() => {
    for (const { id, kind, table, items } of heaps) {
      const next = to[id]
      if (kind === 'teams') { box.patch('house', 'house', { teams: box.one('house', 'house')!.teams!.map((one) => (items.includes(one.id) ? { ...one, lead: next } : one)) }); continue }
      for (const item of items) {
        if (kind === 'people' || kind === 'agents') box.patch('person', item, { boss: next })
        else if (kind === 'rows') { const row = box.one('row', item)!; box.patch('row', item, { values: { ...row.values, ...Object.fromEntries(whoFields(table!).filter((field) => list(row.values[field.id]).includes(who)).map((field) => [field.id, swap(list(row.values[field.id]), who, next)])) } }) }
        else if (kind === 'pages') { if (next) box.patch('doc', item, { keeper: next }) }
        else if (kind === 'lists') box.patch('list', item, { who: swap(box.one('list', item)!.who, who, next) })
        else if (kind === 'customers') box.patch('thread', item, { whose: next })
        else if (kind === 'orders') box.patch('order', item, { whose: next })
        // A yes that nobody may give any more is for an owner.
        else if (kind === 'yes') { const all = swap(box.one('gate', item)!.who as string[], who, next); box.patch('gate', item, { who: all.length ? all : 'owner', by: box.me }) }
        else if (kind === 'shifts') free(box, item, next)
        else if (kind === 'logins') { const one = box.one('login', item)!, me = box.one('person', box.me); if (!me || isOwner(me)) box.patch('login', item, { who: one.who.filter((each) => each !== who), ...(one.by === who ? { by: next ?? box.all('person').find((each) => each.id !== who && works(each) && isOwner(each))?.id ?? one.by } : {}) }) }
        else if (kind === 'rooms') box.patch('room', item, { people: swap(box.one('room', item)!.people, who, next) })
        else box.patch('day', item, { people: swap(box.one('day', item)!.people, who, next) })
      }
    }
    for (const one of box.all('person')) if (one.away?.cover === who) box.patch('person', one.id, { away: { until: one.away.until } })
    for (const one of box.all('leave')) if (one.who === who && one.state === 'asked') box.drop('leave', one.id)
    // Record owed outside-account closeouts in the same step as leaving; closed only when the other side confirms.
    const loginHeap = heaps.find((one) => one.kind === 'logins')
    if (loginHeap?.items.length) {
      const stay = box.one('stay', who)
      const items = loginHeap.items.map((loginId) => { const login = box.one('login', loginId); return { id: `${who}:${loginId}:${now}`, service: login?.url || login?.name || loginId } })
      const outside = queueOutsideCloseouts(stay?.outside, items, now)
      if (stay) box.patch('stay', who, { outside, at: now })
      else box.put('stay', { id: who, steps: [], trail: [], outside, by: box.me, at: now })
    }
    box.patch('person', who, { left, presence: 'away', away: undefined })
    // After they have left: only then does the server let somebody else stop their clock without a word.
    for (const one of box.all('shift')) if (one.who === who && one.end === undefined) box.patch('shift', one.id, { end: Math.max(one.start, Math.min(now, left)) })
  })
}
/** A shift ahead goes to somebody, or stands open. Everybody hears it as it now is: whoever left cannot come. */
function free(box: Box, id: string, next: string | undefined) {
  const one = box.one('duty', id)!
  if (!one.told && !next) { box.patch('duty', id, { who: undefined }); return }
  box.patch('duty', id, { who: next, give: undefined, for: undefined, ...(one.told ? { told: { ...one.told, who: next, at: Date.now() } } : {}) })
}

// ---- a last day that is still to come

/** The last moment of a day here. */
export const endOf = (box: Pick<Box, 'one'>, day: string) => fromWall(wallOf(dayAfter(day)), zoneOf(box)) - 1_000
/** Says when it is, and who gets what. Until then they work as before. */
export function planLeave(box: Box, who: string, on: string, to: Record<string, string | undefined>, now = Date.now()) {
  const leaves = { on, to: Object.fromEntries(Object.entries(to).map(([id, one]) => [id, one ?? null])), by: box.me, at: now }
  if (box.one('stay', who)) box.patch('stay', who, { leaves, at: now }); else box.put('stay', { id: who, steps: [], trail: [], leaves, by: box.me, at: now })
}
export const callOff = (box: Box, who: string) => box.patch('stay', who, { leaves: undefined, at: Date.now() })
/** Whoever's last day is over leaves now, as of the end of that day. What came to them since it was planned is suggested as it would have been. */
export function leaveDue(box: Box, now = Date.now()): number {
  let many = 0
  for (const { id, leaves } of box.all('stay')) {
    if (!leaves || endOf(box, leaves.on) > now) continue
    const person = box.one('person', id)
    if (person && !person.left) {
      // The only owner stays: somebody has to be left who can put things right.
      if (isLast(box, id)) continue
      const there = (one: string | null | undefined) => { const to = one ? box.one('person', one) : undefined; return to && works(to) ? to.id : undefined }
      box.quietly(() => { handOver(box, id, Object.fromEntries(heapsOf(box, id, now).map((heap) => [heap.id, leaves.to[heap.id] === null ? undefined : there(leaves.to[heap.id]) ?? suggest(box, id, heap).to])), now, endOf(box, leaves.on)); box.patch('stay', id, { leaves: undefined, at: now }) })
      many += 1
    } else box.quietly(() => box.patch('stay', id, { leaves: undefined, at: now }))
  }
  return many
}

// ---- and back again

/** Somebody comes back, to their own old record. The days between are written down, so nothing is paid for them; what has to be done for somebody new
 *  is opened again, with all that was done the first time still in it. */
export function comeBack(box: Box, who: string, on: string, words: string, now = Date.now()) {
  const person = box.one('person', who)
  if (!person?.left) return
  const from = dayAfter(dayIn(person.left, zoneOf(box))), until = dayAfter(on, -1), stay = box.one('stay', who)
  box.together(() => {
    box.patch('person', who, { left: undefined, ...(from <= until ? { gaps: [...(person.gaps ?? []), { id: `${from} ${until}`, from, until }] } : {}) })
    if (stay?.outside?.some((one) => one.state === 'pending')) box.patch('stay', who, { outside: cancelPendingCloseouts(stay.outside, now), at: now })
    if (!stay?.steps.length) return
    const last = new Map(stay.trail.map((one) => [one.step, one.did]))
    box.patch('stay', who, { first: on, leaves: undefined, trail: [...stay.trail, ...stay.steps.filter((one) => last.get(one.id) && last.get(one.id) !== 'again').map((one, n) => ({ id: `back ${now} ${n}`, step: one.id, did: 'again' as const, by: box.me, at: now, why: words }))], at: now })
  })
}
