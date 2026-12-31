// origin: a partner's rule, taken over as code and set on the box. What the customers of a price group owe can be for the owners and a few roles only. For
// everybody else such a customer is not there: not in a list, a search, a file, a sum, nor in what an agent reads, for a gap in one of them would say it.
// `server/sight.ts` asks here for everything it sends. Pure.
import { fold } from '../base/fold.ts'
import { GATHERED_WALL } from '../base/gather-said.ts'
import type { WallLook } from '../base/said-kind.ts'
import { same } from '../base/merge.ts'
import type { Change, House, Kind, Kinds, Person, Row } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { groupIds } from './price.ts'
import { principals } from '../roles/api.ts'

type Here = Pick<World, 'all' | 'one'>
/** The groups that are kept from this person. Nothing at all in most houses, so nobody pays for asking. */
export function hushed(here: Here, me: Person | undefined): Set<string> | undefined {
  const walled = here.one('house', 'house')?.groups?.filter((one) => one.hush); if (!walled?.length || isOwner(me)) return
  // An agent knows what both it and whoever it works for know: a role of its own opens nothing that is shut to them.
  const chain = me ? principals(here, me) : [undefined]
  const eyes = chain.filter((p,i) => i === chain.length - 1 || p?.roles?.length)
  const some = walled.filter((one) => eyes.some((each) => !isOwner(each) && !one.hush!.some((role) => each?.roles?.includes(role)))); return some.length ? new Set(some.map((one) => one.id)) : undefined
}
/** Everything that is kept from anybody: what is left may be said to all of them (`daily/morning.ts`). Of some people: what at least one of them is not to know. */
export const keptFrom = (here: Here, people?: readonly Person[]): Set<string> => new Set(people ? people.flatMap((one) => [...(hushed(here, one) ?? [])]) : here.one('house', 'house')?.groups?.flatMap((one) => (one.hush ? [one.id] : [])))
/** The business as it is without those customers. */
export function without(here: Here, groups: ReadonlySet<string>): Here { return groups.size ? { one: (of, id) => here.one(of, id), all: ((of: Kind) => here.all(of).filter((one) => !isHushed(here, undefined, of, one as never, groups))) as Here['all'] } : here }
const under = (here: Here, id: string | undefined, groups: ReadonlySet<string>, deep = 9): boolean => {
  if (!id) return false; if (groupIds(here, id).some((one) => groups.has(one))) return true
  const joined = (here.one('row', id) as Row | undefined)?.joined; return !!joined && deep > 0 && under(here, joined.to, groups, deep - 1)
}
/** What gives them away where nothing points at them: how they are called and what hangs on them. Worked out once for as long as nothing of it changed. */
interface Traces { names: Set<string>; said: string[]; files: Set<string>; cells: Set<string>; shown: Set<string> }
const FROM = ['row', 'buyer', 'accord', 'table', 'turn', 'claim', 'commission', 'errand', 'order', 'hatch', 'file'] as const, ALWAYS: ReadonlySet<Kind> = new Set(FROM)
/** What else was looked at along the way: the talk of a message, the case a file was handed in for. Asked for again at every use, so that whoever writes down
 *  what is read (`server/small-kept.ts`) hears of it also when the answer is ready-made. By the whole list, which is one look for thousands of files; of the
 *  two kinds that can be too long for that, the one thing itself. */
interface Also { lists: Map<Kind, { all: readonly unknown[]; ones: Map<string, unknown>; whole?: true }>; long: Map<string, { of: Kind; id: string; got: unknown }> }
const LONG: ReadonlySet<Kind> = new Set<Kind>(['bill', 'payment'])
const KNOWN = new WeakMap<object, { of: readonly unknown[]; key: string; traces: Traces; also: Also }>()
const asIs = (a: unknown, z: unknown) => a === z || same(a, z)
/** Does all of that still stand? A list in which something else changed is taken over as it is now. */
function stands(here: Here, { lists, long }: Also): boolean {
  for (const [of, had] of lists) { const all = here.all(of); if (all === had.all) continue; if (had.whole) return false; for (const [id, got] of had.ones) if (!asIs(here.one(of, id), got)) return false; had.all = all }
  for (const { of, id, got } of long.values()) if (!asIs(here.one(of, id), got)) return false
  return true
}
/** The same business, that writes down in `also` what is asked of it. */
const noting = (here: Here, { lists, long }: Also): Here => {
  const list = (of: Kind) => { let had = lists.get(of); if (!had) lists.set(of, (had = { all: here.all(of), ones: new Map() })); return had }
  return {
    all: ((of: Kind) => { if (ALWAYS.has(of)) return here.all(of); const had = list(of); had.whole = true; return had.all }) as Here['all'],
    one: ((of: Kind, id: string) => { const got = here.one(of, id); if (id && !ALWAYS.has(of)) { if (LONG.has(of)) long.set(`${of}/${id}`, { of, id, got }); else list(of).ones.set(id, got) } return got }) as Here['one'],
  }
}
const plain = (words: unknown) => (typeof words === 'string' ? fold(words).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() : ''), idsIn = (value: unknown) => JSON.stringify(value ?? null).match(/[\w-]+/g) ?? []
function tracesOf(world: Here, groups: ReadonlySet<string>): Traces {
  const of = FROM.map((kind) => world.all(kind)), key = [...groups].sort().join(' '), had = KNOWN.get(of[0]!); if (had && had.key === key && had.of.every((one, n) => one === of[n]) && stands(world, had.also)) return had.traces
  const also: Also = { lists: new Map(), long: new Map() }, here = noting(world, also)
  const names = new Set<string>(), hangs = new Set<string>(), shown = new Set<string>(), cells = new Set<string>(), files = new Map(here.all('table').map((table) => [table.id, table.fields.filter((one) => one.type === 'file' || one.type === 'picture').map((one) => one.id)]))
  for (const row of here.all('row')) {
    const hid = under(here, row.id, groups), held = files.get(row.table) ?? []
    if (hid) { const head = here.one('table', row.table)?.fields[0]?.id; for (const one of [head && row.values[head], here.one('buyer', row.id)?.firm?.name]) if (plain(one).length > 2) names.add(plain(one)); for (const id of [...idsIn(row.values), ...idsIn(row.body)]) hangs.add(id); for (const field of held) cells.add(`${row.table}/${field}`) }
    else for (const field of held) if (row.values[field]) for (const id of idsIn(row.values[field])) shown.add(id)
  }
  for (const kind of ['turn', 'claim', 'commission', 'errand', 'order', 'hatch'] as const) for (const one of here.all(kind)) { const some = one as { files?: unknown; photos?: unknown; pics?: unknown; tries?: unknown; shots?: unknown; asked?: unknown; came?: unknown }, on = [some.files, some.photos, some.pics, some.tries, some.shots, some.asked, kind === 'hatch' ? some.came : undefined].filter(Boolean); if (on.length) for (const id of idsIn(on)) (isHushed(here, undefined, kind, one, groups) ? hangs : shown).add(id) }
  const traces: Traces = { names, said: [...names].map((one) => ` ${one} `), files: hangs, cells, shown }; KNOWN.set(of[0]!, { of, key, traces, also }); return traces
}
type On = { of?: string; id?: string } | undefined
/** What is asked of one thing: is it of a row, of another thing, of a customer by name, that is behind the wall? */
interface Look extends WallLook { traces(): Traces; here: Here }
type Wall<K extends Kind> = 'open' | ((one: Kinds[K], look: Look) => boolean)
/** Of a customer, or of something of theirs. */
const ofThem = (one: { row?: string; order?: string; bill?: string; thread?: string }, { row, thing }: Look) => row(one.row) || thing('order', one.order) || thing('bill', one.bill) || thing('thread', one.thread)
const onIt = (one: { on?: unknown }, { on }: Look) => on(one.on as On), fromThem = (one: { from?: string; who?: string }, { row, name }: Look) => row(one.from) || name(one.who)
/** Every kind there is, and when a thing of it is behind the wall. `open`: it never says who a customer is, or only in words somebody typed. A new kind does not compile until it stands here,
 *  and `bos/test` asks for it as well. */
export const WALL: { [K in Kind]: Wall<K> } = {
  row: (one, { row, here }) => row(one.id) || Object.values(one.values).some((value) => Array.isArray(value) && value.length > 0 && value.every((id) => typeof id === 'string' && row(id)) && !!here.one('row', value[0] as string)),
  remark: onIt, notice: onIt, hatch: onIt, job: onIt, letter: (one, look) => onIt(one, look) || look.row(one.row) || look.thing('thread', one.thread),
  message: (one, { on }) => on(one.carries),
  route: (one, { row }) => row(one.partner),
  deed: (one, { thing, here, row }) => one.changes.some((each) => { const there = here.one(each.of, each.item) ?? each.now ?? each.was; return !!there && (here.one(each.of, each.item) ? thing(each.of, each.item) : row((there as { row?: string }).row) || row(each.item)) }),
  department: 'open',
  // The house and who works in it.
  house: 'open', person: 'open', role: 'open', gate: 'open', stay: 'open', login: 'open', later: 'open', snag: 'open',
  // What we write, plan and put up. What a rule filled in is taken out by `roles/hides.ts`.
  room: 'open', table: 'open',
  // What we sell and say to the world.
  outlet: 'open', pitch: 'open', advert: 'open', copy: 'open',
  ...GATHERED_WALL,
}
const saysOne = (words: string, { said }: Traces) => said.some((one) => words.includes(one))
/** Is this a thing of a customer they do not know of? */
export function isHushed(here: Here, me: Person | undefined, of: Kind, item: Kinds[Kind], groups: ReadonlySet<string> | undefined = hushed(here, me), deep = 6): boolean {
  if (!groups?.size || !deep) return false
  const wall = WALL[of] as Wall<Kind>; return typeof wall === 'function' && wall(item as never, lookOf(here, groups, deep))
}
function lookOf(here: Here, groups: ReadonlySet<string>, deep: number): Look {
  const row = (id: string | undefined) => under(here, id, groups), thing = (of: string | undefined, id: string | undefined): boolean => { const there = of && id && of in WALL ? here.one(of as Kind, id) : undefined; return !!there && isHushed(here, undefined, of as Kind, there as never, groups, deep - 1) }, traces = () => tracesOf(here, groups)
  const look: Look = {
    here, row, thing,
    on: (at) => thing(at?.of, at?.id),
    name: (words) => !!words && traces().names.has(plain(words)),
    says: (words) => !!words && saysOne(` ${plain(words)} `, traces()),
    ofThem: (one) => ofThem(one, look),
    fileHushed: (id, cell) => { const { files, shown, cells } = traces(); return !shown.has(id) && (files.has(id) || !!cell?.some((one) => cells.has(one))) },
    traces,
  }
  return look
}
/** A thing they may see, without the lines and names in it that are of somebody they do not know of. The same thing back where there is none. */
export function cutHushed<T>(here: Here, me: Person | undefined, of: Kind, some: T): T {
  const groups = CUTS.has(of) ? hushed(here, me) : undefined; if (!groups) return some
  const look = lookOf(here, groups, 6), left = <X>(all: readonly X[], hid: (one: X) => boolean) => { const rest = all.filter((one) => !hid(one)); return rest.length < all.length ? rest : all }, order = (id: string | undefined) => look.thing('order', id)
  const put = (part: object): T => (Object.entries(part).every(([key, one]) => one === undefined || one === (some as Record<string, unknown>)[key]) ? some : { ...some, ...Object.fromEntries(Object.entries(part).filter(([, one]) => one !== undefined)) })
  if (of === 'journal') { const { entries } = some as Partial<Kinds['journal']>; return put({ entries: entries && left(entries, (one) => one.paper.split('/').slice(1).some((id) => ['order', 'bill', 'payment', 'buy'].some((kind) => look.thing(kind, id)))) }) }
  if (of === 'report') { const { lines } = some as Partial<Kinds['report']>; return put({ lines: lines && left(lines, (one) => order(one.order) || look.thing('parcel', one.parcel)) }) }
  if (of === 'evening') { const { said } = some as Partial<Kinds['evening']>; return put({ said: said && left(said, (one) => !!one.got?.some((each) => order(each.order))) }) }
  if (of === 'haul') { const { lines } = some as Partial<Kinds['haul']>; return put({ lines: lines && left(lines, (one) => look.row(one.row)) }) }
  if (of === 'buyer') { const one = some as Partial<Kinds['buyer']>; if (one.seller && look.row(one.seller)) { const { seller: _seller, ...rest } = one; some = rest as T } return put({ sent: one.sent && left(one.sent, (each) => look.row(each.row)) }) }
  if (of === 'shift' || of === 'batch') { const one = some as { on?: string; from?: string }; if (look.row(one.on) || (of === 'batch' && look.name(one.from))) { const { on: _on, from: _from, ...rest } = one; return rest as T } return some }
  if (of === 'trip') { const { who: _who, why: _why, ...rest } = some as Partial<Kinds['trip']>, one = some as Partial<Kinds['trip']>; return look.row(one.who) || look.name(one.who) || order(one.order) || look.thing('slip', one.order) ? (rest as T) : some }
  const { values, slips } = some as Partial<Row>, lists = Object.entries(values ?? {}).filter(([, value]) => Array.isArray(value) && value.some((id) => typeof id === 'string' && look.row(id)))
  const moved = slips?.map((one) => { if (!order(one.order) && !look.thing('slip', one.order) && !look.name(one.why)) return one; const { why: _why, order: _order, ...rest } = one; return rest })
  return put({ values: lists.length ? { ...values, ...Object.fromEntries(lists.map(([key, value]) => [key, (value as string[]).filter((id) => !look.row(id))])) } : undefined, slips: moved?.some((one, n) => one !== slips![n]) ? moved : undefined })
}
const CUTS = new Set<Kind>(['journal', 'report', 'evening', 'haul', 'buyer', 'shift', 'batch', 'trip', 'row'])
/** A list somebody writes back without the ones they were not shown: those stay in it, where they stood. */
export function putBack(here: Here, me: Person | undefined, was: Row, now: Row): Row {
  const groups = same(was.values, now.values) ? undefined : hushed(here, me); if (!groups) return now
  const kept = Object.entries(was.values).flatMap(([key, value]) => { const has = now.values[key], own = Array.isArray(has) ? has.map(String) : has ? [String(has)] : [], hid = Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && !own.includes(id) && under(here, id, groups)) : []; return hid.length ? [[key, [...own, ...hid].sort((a, z) => at(value as string[], a) - at(value as string[], z))] as const] : [] })
  return kept.length ? { ...now, values: { ...now.values, ...Object.fromEntries(kept) } } : now
}
const at = (all: string[], id: string) => { const n = all.indexOf(id); return n < 0 ? all.length : n }
/** Does this edit move somebody behind the wall, or out from behind it? Then whoever is on the wrong side of it is sent everything anew. */
export function turnsHush(here: Here, me: Person | undefined, { of, item, was, now }: { of: Kind; item: string; was: unknown; now: unknown }): boolean {
  if (isOwner(me)) return false
  if (of === 'house') { const a = (was as House | null)?.groups, z = (now as House | null)?.groups; return !!(a ?? z)?.some((one) => one.hush) || !!z?.some((one) => one.hush) }
  if (!here.one('house', 'house')?.groups?.some((one) => one.hush)) return false
  if (of === 'buyer') return 'group' in ((was ?? {}) as object) || 'group' in ((now ?? {}) as object)
  // A file that is hung on somebody they do not know of was anybody's a moment ago.
  if (HANGS.has(of)) { const there = here.one(of, item); return !!there && [...idsIn(was), ...idsIn(now)].some((id) => !!here.one('file', id)) && isHushed(here, me, of, there as never) }
  return of === 'accord' && ('state' in ((was ?? {}) as object) || 'state' in ((now ?? {}) as object))
}
const HANGS = new Set<Kind>(['row', 'turn', 'claim', 'commission', 'errand', 'order', 'hatch'])
