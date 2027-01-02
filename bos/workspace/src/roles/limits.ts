// origin: siso build. Which roles somebody is held to. Apart from the rules themselves (rights.ts), because the frame of the app asks this on
// its first page, and the rules bring orders, stock and prices along.
import type { Column, Field, Person, Role, Table } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { exceptions, principals, restricted } from './exceptions.ts'
import { FULL, READ, PARTS, tableLot } from './things.ts'

/** Some roles, of which one is enough, and whose "own" they speak of. */
export interface Limit { who: Person; roles: Role[]; read?: string[]; withheld?: string[]; supplierPrices?: boolean }
const NOTHING: Limit[] = []
/** Nobody gave them a role: they see and do what everybody here does, but not what things cost. That is for an owner to give, by a role or for everybody (`house.costsSeen`). */
export const COSTLESS: Limit[] = []

export const isAmount = (field: Field) => field.type === 'money' || (field.type === 'sum' && !!field.currency) || (field.type === 'live' && (field.live ?? 'hours') !== 'hours')
export const columnIn = (lot: { money?: Column; columns?: Record<string, Column> }, field: Field, role?: string): Column => field.seenBy && role !== undefined && !field.seenBy.includes(role) ? 'hidden' : lot.columns?.[field.id] ?? (isAmount(field) ? lot.money : undefined) ?? 'free'
const kept = new WeakMap<Person, { people: Person[]; roles: Role[]; tables: Table[]; shut: boolean; limits: Limit[] }>()

/** With `house.costClosed` a role shows what things cost only when it is a deputy's, or its own column for the cost says so (`free` or `read`, set by hand), or an owner opens
 *  it for everybody (`house.costsSeen`). A role made afterwards, by whatever way, starts closed; an owner may still open it for one person (`exception.read`). */
const shutRoles = new WeakMap<Role, { tables: Table[]; role: Role }>()
function costShut(here: World, role: Role): Role {
  const house = here.one('house', 'house')
  if (!house?.costClosed || house.costsSeen || role.deputy) return role
  const tables = here.all('table'), had = shutRoles.get(role)
  if (had?.tables === tables) return had.role
  let next = role.tables
  for (const table of tables) {
    const cost = table.stock?.cost; if (!cost) continue
    const lot = tableLot(role, table.id); if (lot.columns?.[cost]) continue
    if (next === role.tables) next = { ...role.tables }
    next[table.id] = { ...lot, columns: { ...lot.columns, [cost]: 'hidden' } }
  }
  const made = next === role.tables ? role : { ...role, tables: next }
  shutRoles.set(role, { tables, role: made }); return made
}
const held = (here: World, all: Role[], one: Person): Role[] => (one.roles ?? []).flatMap((id) => { const role = all.find((each) => each.id === id); return role ? [costShut(here, role)] : [] })
// A missing role never opts a person or helper out of private columns. Keep
// the legacy unrestricted path in workspaces without these settings.
const defaults = new WeakMap<Table[], { roles: Role[]; fallback?: Role }>()
function publicRole(here: World, roles: Role[]) {
  const tables = here.all('table'), cached = defaults.get(tables)
  if (cached?.roles === roles) return cached.fallback
  if (!tables.some(t => t.assignment || t.fields.some(f => f.seenBy !== undefined)) && !roles.some(r => r.hideSuppliers)) {
    defaults.set(tables, { roles })
    return
  }
  // On removal of the last role, retain only the public columns every role
  // can already read. The empty id cannot occur in a field's allowlist.
  const fallback: Role = { id: '', name: '', icon: '', order: 0, opens: [], parts: {}, tables: {}, hideSuppliers: true, by: '', at: 0 }
  for (const t of tables) {
    if (roles.some(r => tableLot(r, t.id).sees !== 'all')) continue
    const hidden = t.fields.filter(f => (f.id === t.stock?.cost && !here.one('house', 'house')?.costsSeen) || roles.some(r => columnIn(tableLot(r, t.id), f, r.id) === 'hidden'))
    fallback.tables[t.id] = { ...READ, columns: Object.fromEntries(hidden.map(f => [f.id, 'hidden' as const])) }
  }
  defaults.set(tables, { roles, fallback })
  return fallback
}
// Without an assigned role the owner's helper still works under its own
// leash. Keep its normal work, but never infer access to a private column.
const helpers = new WeakMap<Role, Role>()
function publicHelper(here: World, base: Role): Role {
  const cached = helpers.get(base)
  if (cached) return cached
  const tables: Role['tables'] = {}
  for (const t of here.all('table')) {
    const hidden = t.fields.filter(f => f.seenBy !== undefined || f.id === t.stock?.cost || base.tables[t.id]?.columns?.[f.id] === 'hidden')
    tables[t.id] = { ...FULL, columns: Object.fromEntries(hidden.map(f => [f.id, 'hidden' as const])) }
  }
  const helper = { ...base, name: 'Helper', tables, parts: Object.fromEntries(PARTS.map(part => [part, FULL])) }
  helpers.set(base, helper)
  return helper
}
export function limitsOf(here: World, me: Person | undefined): Limit[] {
  if (!me || isOwner(me)) return NOTHING
  const people = here.all('person'), roles = here.all('role'), tables = here.all('table'), shut = !!here.one('house', 'house')?.costClosed && !here.one('house', 'house')?.costsSeen, had = kept.get(me)
  const seen = (limits: Limit[]) => (limits.length || here.one('house', 'house')?.costsSeen || !principals(here, me).some((one) => !one.agent && !isOwner(one)) ? (limits.length ? limits : NOTHING) : COSTLESS)
  if (had && had.people === people && had.roles === roles && had.tables === tables && had.shut === shut) return seen(had.limits)
  const chain = principals(here, me), principal = chain.at(-1)!
  if ((principal.agent && principal.boss) || (me.agent && chain.some(p => p.left))) return [{ who: me, roles: [] }]
  const limits: Limit[] = []
  for (const person of chain) {
    if (isOwner(person)) continue
    const rule = exceptions(people).get(person.id)
    const fallback = person.roles?.length ? undefined : publicRole(here, roles)
    if (!person.roles?.length && !fallback && !rule) continue
    const base = fallback ? [person.agent && isOwner(principal) ? publicHelper(here, fallback) : fallback] : held(here, roles, person)
    const read = rule?.read?.filter(path => !rule.deny?.includes(path))
    const supplierPrices = rule?.supplierPrices === true && !rule.rights?.includes('suppliers')
    limits.push({ who: principal, roles: rule ? base.map(r => restricted(r, rule)) : base, ...(read?.length ? { read } : {}), ...(supplierPrices ? { supplierPrices: true } : {}), ...(rule?.rights?.length ? { withheld: rule.rights } : {}) })
  }
  if (chain.every(p => p.roles?.length || isOwner(p))) kept.set(me, { people, roles, tables, shut, limits })
  return seen(limits)
}
