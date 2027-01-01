// An exception belongs to a staff id. Denials also follow the email lookup
// in server/ways.ts. A contact address is never proof of a positive grant.
import type { PersonalAccess, Person, Role, TableLot } from '../base/model-people.ts'
import type { World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import { ALWAYS, PARTS, tableLot } from './things.ts'

const mail = (p: Person) => (p.email ?? '').normalize('NFKC').trim().toLowerCase()
const denied = (x?: PersonalAccess) => !!(x?.deny?.length || x?.rights?.length || x?.screens?.length)
const index = new WeakMap<Person[], Map<string, PersonalAccess>>()

/** Follow helpers only. An employee's manager does not grant or remove rights.
 * A final helper with a boss means a broken link or a loop. */
export function principals(here: World, me: Person): Person[] {
  const chain = [me]
  if (!me.agent) return chain
  const seen = new Set([me.id])
  let current = me
  while (current.agent && current.boss && !seen.has(current.boss)) {
    const next = here.one('person', current.boss)
    if (!next) break
    chain.push(next)
    seen.add(next.id)
    current = next
  }
  return chain
}

/** Rebuild once when the staff list changes, including a departure or email edit. */
export function exceptions(people: Person[]): Map<string, PersonalAccess> {
  const cached = index.get(people)
  if (cached) return cached
  const byMail = new Map<string, PersonalAccess>(), result = new Map<string, PersonalAccess>()
  for (const p of people) {
    if (!denied(p.exception) || !mail(p) || p.agent) continue
    const key = mail(p), group = byMail.get(key) ?? {}
    for (const k of ['deny','rights','screens'] as const) {
      const list = p.exception?.[k]
      if (list?.length) group[k] = [...new Set([...(group[k] ?? []), ...list])]
    }
    byMail.set(key, group)
  }
  for (const p of people) {
    const shared = !p.agent && byMail.get(mail(p))
    if (denied(p.exception) || p.exception?.read?.length || p.exception?.supplierPrices === true || shared) result.set(p.id, shared ? { ...p.exception, ...shared } : p.exception!)
  }
  index.set(people, result)
  return result
}

export function invalidAccess(value: unknown, fields: Map<string, Set<string>>, screens: Set<string>): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'needs an object.'
  for (const [key, list] of Object.entries(value)) {
    if (key === 'supplierPrices') {
      if (typeof list !== 'boolean') return key + ' needs true or false.'
      continue
    }
    if (!['read','deny','rights','screens'].includes(key)) return key + ' is not a supported exception.'
    if (!Array.isArray(list) || list.some(x => typeof x !== 'string' || !x) || new Set(list).size !== list.length) return key + ' needs distinct names.'
    for (const item of list) {
      const [first, second, third] = item.split('.')
      if (key === 'screens') {
        if (ALWAYS.has(item) || !screens.has(item)) return item + ' must be a screen opened by a role, not a shared system page.'
      } else if (key === 'rights') {
        if (['cuts','gives','builds','apps','passes','suppliers'].includes(item)) continue
        const act = first === 'tables' ? third : second
        if (!(first === 'tables' ? ['sees','add','change','drop'] : ['add','change','drop']).includes(act) || !(first === 'tables' ? fields.has(second) && item === 'tables.' + second + '.' + act : PARTS.includes(first) && item === first + '.' + act)) return item + ' must name a role right, part.action or tables.table.action.'
      } else if (!fields.get(first)?.has(second) || item !== first + '.' + second) return item + ' must name an existing table.field.'
    }
  }
}

export function ownerConflict(people: Person[]) {
  const all = exceptions(people)
  return people.find(p => p.access === 'owner' && !p.left && denied(all.get(p.id)))
}

/** Check the whole resulting sign-in group, even when a different record changes. */
export function exceptionStop(here: World, actor: Person | undefined, was: Person | null, next: Person | null) {
  const changed = !same(was?.exception, next?.exception)
  const owner = actor?.access === 'owner' && !actor.agent && !actor.left
  if (changed && !owner) return 'Only the owner can change personal access.'
  if (!changed && was && next && was.access === next.access && was.left === next.left && mail(was) === mail(next)) return
  const people = here.all('person')
  if (was && next?.access === 'owner' && !next.left && denied(exceptions(people).get(was.id))) return 'Lift the personal denial before making this sign-in an owner.'
  if (changed && next?.exception !== undefined) {
    const problem = invalidAccess(next.exception, new Map(here.all('table').map(t => [t.id, new Set(t.fields.map(f => f.id))])), new Set(here.all('role').flatMap(r => r.opens)))
    if (problem) return 'Personal access ' + problem
  }
  if (!next && (denied(was?.exception) || was?.exception?.read?.length)) return 'Keep this staff record as left or clear its exceptions first.'
  if (was && next && mail(was) !== mail(next) && !owner && denied(exceptions(people).get(was.id))) return 'Only the owner can change an email linked to a denial.'
  const after = people.filter(p => p.id !== (was ?? next)?.id)
  if (next) after.push(next)
  if (ownerConflict(after)) return 'Lift the personal denial before making this sign-in an owner.'
}

/** Apply negative permissions to every role, before combining them. */
export function restricted(role: Role, x: PersonalAccess): Role {
  const r = { ...role, tables: { ...role.tables }, parts: { ...role.parts } }
  if (x.screens?.length) r.opens = role.opens.filter(page => !x.screens!.includes(page))
  const table = (id: string): TableLot => r.tables[id] = { ...tableLot(r, id) }
  for (const path of x.deny ?? []) {
    const [id, field] = path.split('.') as [string, string], lot = table(id)
    lot.columns = { ...lot.columns, [field]: 'hidden' }
  }
  for (const right of x.rights ?? []) {
    if (right === 'cuts' || right === 'gives' || right === 'builds' || right === 'passes' || right === 'apps') r[right] = false
    // Who the suppliers are, whatever else their roles open: said of the person, a role given later does not bring it back.
    else if (right === 'suppliers') { r.hideSuppliers = true; delete r.supplierPrices }
    else {
      const [part, name, act] = right.split('.') as [keyof Role['parts'] | 'tables', string, 'sees' | 'add' | 'change' | 'drop']
      if (part === 'tables') { if (act === 'sees') table(name).sees = 'none'; else table(name)[act] = false }
      else if (r.parts[part]) r.parts[part] = { ...r.parts[part]!, [name]: false }
    }
  }
  return r
}
