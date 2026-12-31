// origin: siso build. What somebody really may do, thing by thing, and which of their roles gives it. It asks the very rules the server holds them
// to (`roles/rights.ts`), so the page cannot say one thing and the server do another. Pure: a test walks a whole business and compares.
import type { Kind, Lot, Person, Role, RolePart } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { ALWAYS, FULL, lotOf, PAGE, PARTS, tableLot } from './things.ts'
import { mayConnect } from '../apps/names.ts'
import { mayPass } from '../trade/terms.ts'
import { exceptions, principals } from './exceptions.ts'
import { blind, columnIn, limitsOf, noSupplierPrices, type Limit } from './rights.ts'

type What = { of: 'part'; part: RolePart } | { of: 'table'; table: string } | { of: 'also'; also: Also } | { of: 'page'; page: string }
export type Also = 'cuts' | 'builds' | 'gives' | 'costs' | 'bank' | 'passes' | 'apps'
export type Right = What & { exception?: string[]; id: string; sees: Lot['sees']; add: boolean; change: boolean; drop: boolean; /** The columns of a table that are kept from them, and those they only look at. */ hidden: string[]; read: string[]; /** The roles that give it, by id. None: they have it without a role. */ from: string[] }

const ACTS = ['add', 'change', 'drop'] as const, RANK = { none: 0, own: 1, all: 2 } as const
/** What only whoever is above somebody sees, and an owner: theirs and their people's, unless a role shows all of it. */
const CLOSE = new Set<RolePart>(['owed', 'bills', 'wages', 'hours'])
const least = (some: Lot['sees'][]) => some.reduce((a, z) => (RANK[a] <= RANK[z] ? a : z), 'all' as Lot['sees'])
const most = (some: Lot['sees'][]) => some.reduce((a, z) => (RANK[a] >= RANK[z] ? a : z), 'none' as Lot['sees'])
/** Every limit has to allow it, and of the roles in one limit any will do. */
function held(limits: Limit[], lot: (role: Role) => Lot) {
  const sees = least(limits.map(({ roles }) => most(roles.map((role) => lot(role).sees)))), does = (act: (typeof ACTS)[number]) => sees !== 'none' && limits.every(({ roles }) => roles.some((role) => lot(role).sees !== 'none' && !!lot(role)[act]))
  return { sees, add: does('add'), change: does('change'), drop: does('drop'), from: sees === 'none' ? [] : [...new Set(limits.flatMap(({ roles }) => roles.filter((role) => lot(role).sees !== 'none').map((role) => role.id)))] }
}
const OPEN = { hidden: 0, read: 1, free: 2 } as const
/** Every right of somebody who works here, in the order a page lists them. A guest and an agent are held by more than roles: theirs is said elsewhere. */
export function rightsOf(here: World, person: Person): Right[] {
  const owner = isOwner(person), limits = limitsOf(here, person), tables = [...here.all('table')].sort((a, z) => a.order - z.order), full = { ...FULL, add: true, change: true, drop: true, from: [] as string[] }, out: Right[] = []
  const rules = exceptions(here.all('person'))
  const access = principals(here, person).flatMap(p => rules.get(p.id) ?? [])
  for (const part of PARTS) {
    const by = limits.length ? held(limits, (role) => (part === 'owed' && lotOf(role, 'bills').sees === 'all' ? lotOf(role, 'bills') : lotOf(role, part))) : full
    // Nobody's roles take their own hours and their own pay from them.
    const sees = owner ? 'all' : CLOSE.has(part) ? (by.sees === 'all' && limits.length ? 'all' : part === 'bills' || part === 'owed' ? least([by.sees, 'own']) : 'own') : by.sees
    out.push({ of: 'part', part, id: `part ${part}`, ...by, sees, hidden: [], read: [] })
  }
  for (const table of tables) {
    const by = limits.length ? held(limits, (role) => tableLot(role, table.id)) : full
    const hidden = blind(here, limits, table.id)
    const how = (field: (typeof table.fields)[number]) => hidden?.has(field.id) ? 0 : Math.min(2, ...limits.map(({ roles, read }) => Math.max(read?.includes(table.id + '.' + field.id) ? 1 : 0, ...roles.filter((role) => tableLot(role, table.id).sees !== 'none').map((role) => OPEN[columnIn(tableLot(role, table.id), field, role.id)]))))
    const some = by.sees === 'none' ? [] : table.fields.map((field) => [field, how(field)] as const)
    out.push({ of: 'table', table: table.id, id: `table ${table.id}`, ...by, hidden: some.filter(([, n]) => n === 0).map(([one]) => one.id), read: some.filter(([, n]) => n === 1).map(([one]) => one.id) })
  }
  const yes = (also: Also, has: boolean, from: Role[] = []) => out.push({ of: 'also', also, id: `also ${also}`, sees: has ? 'all' : 'none', add: false, change: false, drop: false, hidden: [], read: [], from: has ? [...new Set(from.map((one) => one.id))] : [] })
  const roles = [...new Set(limits.flatMap((one) => one.roles))], every = (key: 'cuts' | 'builds' | 'gives') => limits.every((one) => one.roles.some((role) => role[key]))
  yes('costs', !noSupplierPrices(here, limits), roles.filter((role) => !noSupplierPrices(here, [{ who: person, roles: [role] }])))
  yes('bank', owner || (limits.length > 0 && limits.every((one) => most(one.roles.map((role) => lotOf(role, 'bills').sees)) === 'all')), roles.filter((role) => lotOf(role, 'bills').sees === 'all'))
  yes('cuts', every('cuts'), roles.filter((role) => role.cuts)); yes('builds', every('builds'), roles.filter((role) => role.builds))
  yes('gives', owner || (limits.length > 0 && every('gives')), roles.filter((role) => role.gives))
  yes('passes', mayPass(here, person), roles.filter((role) => role.passes))
  if (here.one('house', 'house')?.apps?.on) yes('apps', mayConnect(here, person), roles.filter((role) => role.apps))
  // Pages that show nothing of their own kind: talk, wins, the rules. Which there are, the roles say.
  for (const page of new Set(here.all('role').flatMap((role) => role.opens))) if (!PAGE[page] && !ALWAYS.has(page) && page !== 'tables' && page !== 'calls') { const by = roles.filter((role) => role.opens.includes(page)); out.push({ of: 'page', page, id: `page ${page}`, sees: owner || !person.roles?.length || by.length ? 'all' : 'none', add: false, change: false, drop: false, hidden: [], read: [], from: by.map((one) => one.id) }) }
  for (const rule of access) {
    for (const right of out) {
      const labels = (rule.rights ?? []).filter(key => right.of === 'also' ? key === right.also : right.of === 'part' ? key.startsWith(right.part + '.') : right.of === 'table' && key.startsWith('tables.' + right.table + '.'))
      if (right.of === 'table') for (const kind of ['deny', 'read'] as const) for (const field of rule[kind] ?? []) {
        if (field.startsWith(right.table + '.') && (kind === 'deny' || !access.some(x => x.deny?.includes(field)))) labels.push(kind + ' ' + field)
      }
      if (labels.length) right.exception = [...new Set([...(right.exception ?? []), ...labels])]
    }
    for (const page of rule.screens ?? []) {
      const row = out.find(r => r.of === 'page' && r.page === page)
      const denied = { sees: 'none' as const, from: [], exception: ['screen ' + page] }
      if (row) Object.assign(row, denied)
      else out.push({ of: 'page', page, id: 'page ' + page, ...denied, add: false, change: false, drop: false, read: [], hidden: [] })
    }
  }
  return out
}

export interface Turn { id: string; was: Right; now: Right }
/** What somebody gains and loses with these roles in place of the ones they have. A thing can stand in both: seen more of, and changed no more. */
export function turned(here: World, person: Person, roles: string[]): { gains: Turn[]; loses: Turn[] } {
  const was = rightsOf(here, person), now = new Map(rightsOf(here, { ...person, roles: roles.length ? roles : undefined }).map((one) => [one.id, one])), gains: Turn[] = [], loses: Turn[] = []
  for (const one of was) {
    const next = now.get(one.id)!, turn = { id: one.id, was: one, now: next }, off = (a: Right, z: Right) => (a.sees === 'none' ? [] : [...a.hidden, ...a.hidden, ...a.read].filter((id) => ![...z.hidden, ...z.read].includes(id) || (a.hidden.includes(id) && !z.hidden.includes(id))))
    if (RANK[next.sees] > RANK[one.sees] || ACTS.some((act) => next[act] && !one[act]) || (next.sees !== 'none' && off(one, next).length)) gains.push(turn)
    if (RANK[next.sees] < RANK[one.sees] || ACTS.some((act) => one[act] && !next[act]) || (one.sees !== 'none' && next.sees !== 'none' && off(next, one).length)) loses.push(turn)
  }
  return { gains, loses }
}
/** The roles of somebody without which they could do just as much. */
export const idleRoles = (here: World, person: Person): string[] => { const all = (person.roles ?? []).filter((id) => here.one('role', id)); return all.length < 2 || isOwner(person) ? [] : all.filter((id) => { const { gains, loses } = turned(here, person, all.filter((one) => one !== id)); return !gains.length && !loses.length }) }

/** Why a login is worth a second look. `extra`: a role that adds nothing. `money`: one role alone opens money that the others keep shut. `both`: sells, and
 *  keeps the cash book. `quiet`: nothing was heard of them for so long; `since` when there is a last time. */
export type Look = { why: 'extra'; roles: string[] } | { why: 'money'; role: string; opens: ('bills' | 'wages' | 'costs')[] } | { why: 'both' } | { why: 'quiet'; since?: number }
/** After so many days without a sign of them a login is asked about. */
export const QUIET = 60
const DAY = 86_400_000
export function secondLooks(here: World, now: number, lately: ReadonlyMap<string, number>): { person: Person; looks: Look[] }[] {
  return here.all('person').flatMap((person) => {
    if (person.left || person.agent || isOwner(person)) return []
    const looks: Look[] = [], rights = person.access === 'guest' ? [] : rightsOf(here, person), of = (id: string) => rights.find((one) => one.id === id), extra = idleRoles(here, person)
    if (rights.length && (person.roles?.length ?? 0) > 1) {
      const alone = new Map<string, ('bills' | 'wages' | 'costs')[]>()
      for (const [id, name] of [['part bills', 'bills'], ['part wages', 'wages'], ['also costs', 'costs']] as const) {
        const one = of(id), by = one?.sees === 'all' ? one.from.filter((role) => name === 'costs' || lotOf(here.one('role', role)!, name).sees === 'all') : []
        if (by.length === 1) alone.set(by[0]!, [...(alone.get(by[0]!) ?? []), name])
      }
      for (const [role, opens] of alone) looks.push({ why: 'money', role, opens })
    }
    const bills = of('part bills'), orders = of('part orders')
    if (limitsOf(here, person).length && bills?.sees === 'all' && bills.change && orders?.add) looks.push({ why: 'both' })
    if (extra.length) looks.push({ why: 'extra', roles: extra })
    const since = lately.get(person.id), began = person.since ? Date.parse(person.since) : 0
    if (since !== undefined ? now - since > QUIET * DAY : began < now - QUIET * DAY && lately.size > 0) looks.push({ why: 'quiet', ...(since === undefined ? {} : { since }) })
    return looks.length ? [{ person, looks }] : []
  })
}
/** The last sign of everybody, as far as what is written down here tells: a shift, a message, an order, a page. A server knows sign-ins beside it. */
const SIGNS: Kind[] = ['message', 'order', 'doc', 'row', 'deed', 'thanks', 'bill', 'turn', 'round', 'daily', 'slip']
export function lastSigns(here: World, more: Record<string, number> = {}): Map<string, number> {
  const last = new Map(Object.entries(more)), put = (who: unknown, at: unknown) => { if (typeof who === 'string' && typeof at === 'number' && at > (last.get(who) ?? 0)) last.set(who, at) }
  for (const of of SIGNS) for (const one of here.all(of) as unknown as { by?: string; who?: unknown; at?: number }[]) put(one.by, one.at)
  for (const one of here.all('shift')) put(one.who, one.end ?? one.start)
  return last
}
/** Whether the page can say it: an owner, or somebody who is told of every role this person has. */
export const canSay = (here: World, me: string, person: Person): boolean => !person.agent && !person.left && person.access !== 'guest' && (isOwner(here.one('person', me)) || (person.roles ?? []).every((id) => !!here.one('role', id)))
