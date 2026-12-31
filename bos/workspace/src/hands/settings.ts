// A complete, replayable SaidShape. References use ids, never translated labels.
// Amounts in rows are in the workspace's units. A missing seenBy means public,
// [] means owner only. Staff need a different approver. Owners keep the kit's override.
import { invalidAccess, OWN, PARTS } from '../roles/api.ts'
import type { PersonalAccess } from '../base/model-people.ts'
import type { FieldType, Gate, Lang, Role, Table, TableLot } from '../base/model.ts'
import { UPLOAD_LIMITS, UPLOAD_PURPOSES, type UploadCaps, type UploadPurpose } from '../base/upload.ts'
import { fold } from '../base/fold.ts'
import { faultOf, repath } from '../fields/formula.ts'
import { Wrong } from './names.ts'

export const SUPPORTED_ARCHETYPES = ['retail-shop', 'agency'] as const
export type BusinessArchetype = (typeof SUPPORTED_ARCHETYPES)[number]

const ARCHETYPE_ALIASES: Readonly<Record<string, BusinessArchetype>> = {
  'retail-shop': 'retail-shop',
  shop: 'retail-shop',
  printing: 'retail-shop',
  agency: 'agency',
  'creator-agency': 'agency',
}

/** Resolve a business.kind to one of the two supported archetypes, or undefined for parked trades. */
export function archetypeOf(kind: unknown): BusinessArchetype | undefined {
  if (typeof kind !== 'string') return undefined
  const key = kind.trim().toLowerCase()
  return Object.hasOwn(ARCHETYPE_ALIASES, key) ? ARCHETYPE_ALIASES[key] : undefined
}

export interface BusinessLocale {
  lang: Lang
  zone: string
}

export interface BusinessOwnBoundary {
  dir: 'own/'
  protected: true
  blocks?: string[]
}

export interface CheckSettingsOptions {
  /** When true, require all canonical sections (strict archetype, locale, uploads, own/, and agency team scoping). */
  requireComplete?: boolean
}

interface Named { id: string; name: string }
export interface SettingField extends Named {
  type: FieldType
  seenBy?: string[]
  to?: string
  sum?: string
  options?: Named[]
  time?: boolean
}
export interface SettingTable extends Named {
  assignment?: Table['assignment']
  fields: SettingField[]
  stock?: { number: string; cost?: string }
  sell?: { price: string }
  stages?: (Named & { approveBy?: string[]; /** `false`: nobody approves their own, an owner neither. */ self?: false })[]
  rows?: { id: string; values: Record<string, unknown> }[]
}
export interface BusinessSettings {
  version: 1
  business: { name: string; kind: string; currency: string }
  packs: { vietnam: boolean; shop: boolean }
  locale?: BusinessLocale
  uploads?: UploadCaps
  own?: BusinessOwnBoundary
  roles: (Named & Pick<Role, 'opens'> & Partial<Pick<Role, 'parts' | 'tables' | 'rest' | 'hideSuppliers' | 'cuts' | 'gives' | 'builds'>>)[]
  /** Caps and the common band are basis points. Approval thresholds are minor currency units. */
  exceptions?: (PersonalAccess & { id: string })[]
  rules?: { buyToSell?: string[]; caps: Record<string, number>; band: number; sellZero?: boolean; agreedPrices: 'downToCost' | 'countTowardCap' }
  approvals?: (Pick<Gate, 'id' | 'on' | 'over' | 'table' | 'does' | 'fields'> & { approveBy: string[]; self?: false })[]
  tables: SettingTable[]
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const array = <T>(items: T[] | undefined): T[] => Array.isArray(items) ? items : []

export function checkSettings(input: unknown, options: CheckSettingsOptions = {}): asserts input is BusinessSettings {
  const { requireComplete = false } = options
  const errors: string[] = []
  function wrong(path: string, why: string) { errors.push(path + ' ' + why) }
  function object(value: unknown, path: string, keys?: string[]) {
    if (!isObject(value)) { wrong(path || 'settings', 'needs an object.'); return false }
    if (keys) for (const key of Object.keys(value)) if (!keys.includes(key)) wrong(path ? path + '.' + key : key, 'is not a supported setting.')
    return true
  }
  function word(value: unknown, path: string) {
    if (typeof value !== 'string' || !value.trim() || value !== value.trim()) { wrong(path, 'needs a name without spaces at either end.'); return false }
    return true
  }
  function id(value: string, path: string) {
    if (typeof value !== 'string' || !/^[a-z][a-z0-9_-]{0,47}$/.test(value) || Object.hasOwn(Object.prototype, value)) wrong(path, 'needs a short fixed id, starting with a lower-case letter.')
  }
  function list<T>(items: T[] | undefined, path: string, each: (one: T, path: string) => void, empty = false) {
    if (!Array.isArray(items) || (!empty && !items.length)) return wrong(path, empty ? 'needs a list.' : 'needs at least one entry.')
    items.forEach((one, i) => each(one, path + '[' + i + ']'))
  }
  function named<T extends Named>(items: T[] | undefined, path: string, keys: string[], each?: (one: T, path: string) => void) {
    const ids = new Set<string>(), names = new Set<string>()
    list(items, path, (one, at) => {
      if (!object(one, at, ['id', 'name', ...keys])) return
      id(one.id, at + '.id')
      if (ids.has(one.id)) wrong(at + '.id', 'is repeated.')
      ids.add(one.id)
      if (word(one.name, at + '.name')) {
        if (names.has(fold(one.name))) wrong(at + '.name', 'is repeated.')
        names.add(fold(one.name))
      }
      each?.(one, at)
    }, path === 'tables')
  }
  if (!object(input, '', ['version', 'business', 'packs', 'locale', 'uploads', 'own', 'roles', 'tables', 'approvals', 'rules', 'exceptions'])) throw new Wrong(errors.join('\n'))
  const { version, business, packs, locale, uploads, own, roles, tables, approvals, rules, exceptions } = input as BusinessSettings
  if (version !== 1) wrong('version', 'must be 1.')
  let archetype: BusinessArchetype | undefined
  if (object(business, 'business', ['name', 'kind', 'currency'])) {
    word(business.name, 'business.name')
    if (word(business.kind, 'business.kind')) {
      archetype = archetypeOf(business.kind)
      if (!archetype) wrong('business.kind', 'must be one of the supported archetypes (retail-shop or agency); other trades are parked.')
      else if (requireComplete && !SUPPORTED_ARCHETYPES.includes(business.kind as BusinessArchetype)) wrong('business.kind', 'must be retail-shop or agency.')
    }
    if (!Intl.supportedValuesOf('currency').includes(business.currency)) wrong('business.currency', 'needs a currency code like VND or USD.')
    else if (archetype === 'agency' && business.currency === 'VND') wrong('business.currency', 'cannot use VND for an agency because the Vietnam pack is disabled for agencies.')
    else if (archetype !== 'agency' && typeof packs?.vietnam === 'boolean' && packs.vietnam !== (business.currency === 'VND')) wrong('packs.vietnam', 'must be on for VND and off for other currencies.')
  }
  if (object(packs, 'packs', ['vietnam', 'shop'])) {
    for (const key of ['vietnam', 'shop'] as const) if (typeof packs[key] !== 'boolean') wrong('packs.' + key, 'must be true or false.')
    if (archetype === 'agency') {
      if (packs.shop === true) wrong('packs.shop', 'cannot be enabled for an agency.')
      if (packs.vietnam === true) wrong('packs.vietnam', 'cannot be enabled for an agency.')
    } else if (archetype === 'retail-shop') {
      if (packs.shop === false) wrong('packs.shop', 'must be enabled for a retail-shop.')
    }
  }
  if (locale === undefined) {
    if (requireComplete) wrong('locale', 'is required (needs lang and zone).')
  } else if (object(locale, 'locale', ['lang', 'zone'])) {
    if (locale.lang !== 'en' && locale.lang !== 'vi') wrong('locale.lang', 'must be en or vi.')
    else if (packs?.vietnam === true && locale.lang !== 'vi') wrong('locale.lang', 'must be vi when packs.vietnam is enabled.')
    if (typeof locale.zone !== 'string' || !locale.zone.trim() || locale.zone !== locale.zone.trim()) wrong('locale.zone', 'needs a valid IANA time zone like Asia/Ho_Chi_Minh or UTC.')
    else {
      try { new Intl.DateTimeFormat('en', { timeZone: locale.zone }) }
      catch { wrong('locale.zone', 'needs a valid IANA time zone like Asia/Ho_Chi_Minh or UTC.') }
    }
  }
  if (uploads === undefined) {
    if (requireComplete) wrong('uploads', 'is required (purpose-based upload byte limits).')
  } else if (object(uploads, 'uploads', [...UPLOAD_PURPOSES])) {
    const keys = Object.keys(uploads)
    if (requireComplete && !keys.length) wrong('uploads', 'needs at least one upload purpose limit.')
    for (const purpose of keys) {
      if (!Object.hasOwn(UPLOAD_LIMITS, purpose)) continue
      const limit = uploads[purpose as UploadPurpose]
      const max = UPLOAD_LIMITS[purpose as UploadPurpose]
      if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > max) {
        wrong('uploads.' + purpose, 'needs an integer between 1 and ' + max + ' bytes.')
      }
    }
  }
  if (own === undefined) {
    if (requireComplete) wrong('own', 'is required (must declare the own/ boundary).')
  } else if (object(own, 'own', ['dir', 'protected', 'blocks'])) {
    if (own.dir !== 'own/') wrong('own.dir', 'must be "own/".')
    if (own.protected !== true) wrong('own.protected', 'must be true so updates never overwrite client files.')
    if (own.blocks !== undefined) list(own.blocks, 'own.blocks', (blockId, at) => {
      id(blockId, at)
      if (own.blocks!.indexOf(blockId) !== own.blocks!.lastIndexOf(blockId)) wrong(at, 'is repeated.')
    }, true)
  }
  const roleIds = new Set(array(roles).map(r => r?.id))
  const find = (key: string | undefined) => array(tables).find(t => t?.id === key)
  function readers(ids: string[], at: string, empty = false) {
    list(ids, at, (key, path) => {
      if (typeof key !== 'string' || (!roleIds.has(key) && key !== 'owner')) wrong(path, 'must name a role in roles or the owner.')
      if (ids.indexOf(key) !== ids.lastIndexOf(key)) wrong(path, 'is repeated.')
    }, empty)
  }
  function toggle(v: unknown, path: string) {
    if (v !== undefined && typeof v !== 'boolean') wrong(path, 'must be true or false.')
  }
  function column(v: unknown, path: string) {
    if (v !== 'hidden' && v !== 'read' && v !== 'free') wrong(path, 'must be hidden, read or free.')
  }
  function lot(v: TableLot, path: string, table?: string) {
    if (!object(v, path, ['sees', 'add', 'change', 'drop', ...(table ? ['money', 'columns'] : [])])) return false
    if (!['all','own','none'].includes(v.sees)) wrong(path + '.sees', 'must be all, own or none.')
    for (const key of ['add','change','drop'] as const) toggle(v[key], path + '.' + key)
    if (v.money !== undefined) column(v.money, path + '.money')
    if (v.columns !== undefined && object(v.columns, path + '.columns')) for (const [field, permission] of Object.entries(v.columns)) {
      const at = path + '.columns.' + field
      id(field, at)
      if (table && find(table) && !array(find(table)?.fields).some(f => f?.id === field) && !(field === 'stage' && find(table)?.stages)) wrong(at, 'must name a column in this table.')
      column(permission, at)
    }
    return v.sees === 'all' || v.sees === 'own'
  }
  named(roles, 'roles', ['parts','opens','tables','rest','hideSuppliers','cuts','gives','builds'], (role, path) => {
    list(role.opens, path + '.opens', id)
    for (const key of ['hideSuppliers','cuts','gives','builds'] as const) toggle(role[key], path + '.' + key)
    let access = false
    if (role.parts !== undefined && object(role.parts, path + '.parts', PARTS)) for (const part of PARTS) {
      const grant = role.parts[part]
      if (grant === undefined) continue
      if (lot(grant, path + '.parts.' + part)) access = true
      if (grant?.sees === 'own' && !OWN.has(part)) wrong(path + '.parts.' + part + '.sees', 'needs all or none for this part.')
    }
    if (role.tables !== undefined && object(role.tables, path + '.tables')) for (const [table, grant] of Object.entries(role.tables)) {
      id(table, path + '.tables.' + table)
      if (lot(grant, path + '.tables.' + table, table)) access = true
    }
    if (role.rest !== undefined && lot(role.rest, path + '.rest', '*')) access = true
    if (!access) wrong(path, 'must give access to at least one part or table.')
  })
  if (exceptions !== undefined) {
    const known = new Map(array(tables).map(t => [t?.id, new Set(array(t?.fields).map(f => f?.id))]))
    const screens = new Set(array(roles).flatMap(r => array(r?.opens)))
    const ids = new Set<string>()
    list(exceptions, 'exceptions', (entry, path) => {
      if (!object(entry, path)) return
      const { id, ...access } = entry
      if (!word(id, path + '.id')) return
      if (ids.has(id)) wrong(path + '.id', 'repeats this staff record.')
      ids.add(id)
      const reason = invalidAccess(access, known, screens)
      if (reason) wrong(path, reason)
    }, true)
  }
  if (packs?.shop && rules === undefined) wrong('rules.agreedPrices', 'choose downToCost or countTowardCap for a shop.')
  if (rules !== undefined && object(rules, 'rules', ['caps','band','sellZero','agreedPrices','buyToSell'])) {
    if (rules.agreedPrices !== 'downToCost' && rules.agreedPrices !== 'countTowardCap') wrong('rules.agreedPrices', 'choose downToCost or countTowardCap.')
    if (!packs?.shop) wrong('rules', 'needs packs.shop switched on.')
    const points = (v: number, path: string) => { if (!Number.isInteger(v) || v < 0 || v > 10000) wrong(path, 'needs 0 to 10000 basis points.') }
    if (rules.buyToSell !== undefined) list(rules.buyToSell, 'rules.buyToSell', (role, at) => {
      if (!array(roles).some(r => r?.id === role && r.parts?.orders?.add)) wrong(at, 'must name a role that may add orders.')
      if (rules.buyToSell!.indexOf(role) !== rules.buyToSell!.lastIndexOf(role)) wrong(at, 'is repeated.')
    }, true)
    points(rules.band, 'rules.band')
    toggle(rules.sellZero, 'rules.sellZero')
    if (object(rules.caps, 'rules.caps')) for (const [role, value] of Object.entries(rules.caps)) {
      if (!array(roles).some(r => r?.id === role && r.cuts)) wrong('rules.caps.' + role, 'must name a role with cuts enabled.')
      points(value, 'rules.caps.' + role)
    }
  }
  // An approver has to carry out another person's edit, including on
  // records they did not create. Opening the approval inbox alone is not enough.
  function approvers(ids: string[], at: string, on: Gate['on'], table?: string, does?: Gate['does'], fields?: string[]) {
    readers(ids, at)
    array(ids).forEach((id, index) => {
      const role = array(roles).find(r => r?.id === id)
      if (!role || id === 'owner') return
      const page = (key: string) => array(role.opens).includes(key)
      const path = at + '[' + index + ']'
      if (on === 'rights') return wrong(path, id + ' cannot approve access changes. Use owner.')
      if (on === 'row' && table) {
        const lot = role.tables?.[table] ?? role.rest
        const action = does === 'new' ? 'add' : does === 'gone' ? 'drop' : 'change'
        if (!page('tables') || lot?.sees !== 'all' || !lot[action]) {
          const missing = !lot && role.tables ? Object.keys(role.tables).filter(name => !find(name)) : []
          const hint = missing.length ? ' Possible rename from ' + missing.join(', ') + ' to ' + table + '. Keep the original id.' : ''
          wrong(path, id + ' needs the tables screen and ' + action + ' access to all rows of ' + table + '.' + hint)
        }
        for (const key of array(fields)) {
          const field = array(find(table)?.fields).find(f => f?.id === key)
          if ((field?.seenBy && !array(field.seenBy).includes(id)) || (lot?.columns?.[key] ?? (field?.type === 'money' ? lot?.money : undefined) ?? 'free') !== 'free') wrong(path, id + ' cannot change ' + table + '.' + key + '.')
        }
      } else if (on === 'refund' || on === 'off') {
        const orders = role.parts?.orders
        if (!page('orders') || orders?.sees !== 'all' || !orders.change || (on === 'refund' && !orders.add)) wrong(path, id + ' needs the orders screen and permission to ' + (on === 'refund' ? 'add and ' : '') + 'change all orders.')
      } else if (on === 'send' || on === 'cancel') {
        const bills = role.parts?.bills
        if (!page('money') || bills?.sees !== 'all' || !bills.change) wrong(path, id + ' needs the money screen and permission to change all bills.')
      }
    })
  }
  const gates = new Set<string>()
  if (approvals !== undefined) list(approvals, 'approvals', (g, at) => {
    if (!object(g, at, ['id','on','approveBy','self', ...(g?.on === 'row' ? ['table','fields','does'] : []), ...(['send','refund'].includes(g?.on) ? ['over'] : [])])) return
    id(g.id, at + '.id')
    if (gates.has(g.id)) wrong(at + '.id', 'is repeated.')
    gates.add(g.id)
    if (!['refund','send','cancel','off','rights','row'].includes(g.on)) wrong(at + '.on', 'needs refund, send, cancel, off, rights or row.')
    if (g.over !== undefined && (!Number.isSafeInteger(g.over) || g.over < 0)) wrong(at + '.over', 'needs a non-negative amount in minor currency units.')
    approvers(g.approveBy, at + '.approveBy', g.on, g.table, g.does, g.fields)
    if (g.self !== undefined && g.self !== false) wrong(at + '.self', 'can only be false. Leave it out to let an owner approve their own.')
    if (g.on === 'row') {
      const table = find(g.table)
      if (!table) wrong(at + '.table', 'must name a table.')
      if (!['new','change','gone'].includes(g.does ?? '')) wrong(at + '.does', 'needs new, change or gone.')
      if (g.fields !== undefined) {
        if (g.does !== 'change') wrong(at + '.fields', 'only applies to a change.')
        list(g.fields, at + '.fields', (key, path) => { if (!array(table?.fields).some(f => f?.id === key) && !(key === 'stage' && table?.stages)) wrong(path, 'must name a field in this table.') })
      }
    }
  }, true)
  named(tables, 'tables', ['fields', 'stages', 'stock', 'sell', 'rows', 'assignment'], (table, path) => {
    named(table.fields, path + '.fields', ['type', 'to', 'sum', 'options', 'seenBy', 'time'], (field, at) => {
      if (!['text','long','number','money','percent','date','choice','check','link','url','email','phone','rating','sum','person'].includes(field.type)) wrong(at + '.type', 'needs a supported field type, such as text or money.')
      if (field.seenBy !== undefined) readers(field.seenBy, at + '.seenBy', true)
      if (field.type === 'choice') named(field.options, at + '.options', [])
      else if (field.options !== undefined) wrong(at + '.options', 'belongs on a choice.')
      if (field.type === 'link') id(field.to!, at + '.to')
      else if (field.to !== undefined) wrong(at + '.to', 'belongs on a link.')
      if (field.time !== undefined && (typeof field.time !== 'boolean' || field.type !== 'date')) wrong(at + '.time', 'must be true or false on a date.')
      if (field.type === 'sum') word(field.sum, at + '.sum')
      else if (field.sum !== undefined) wrong(at + '.sum', 'belongs on a calculated field.')
    })
    const fields = array(table.fields).filter(f => isObject(f))
    const rule = table.assignment, at = path + '.assignment'
    if (rule !== undefined && rule !== false && object(rule, at, ['field', 'teamScoped', 'unassigned', 'follows', 'reassign'])) {
      if (!fields.some(f => f.id === rule.field && f.type === 'person')) wrong(at + '.field', 'must name a person field on this table.')
      toggle(rule.teamScoped, at + '.teamScoped')
      toggle(rule.unassigned, at + '.unassigned')
      toggle(rule.reassign, at + '.reassign')
      if (rule.follows !== undefined) list(rule.follows, at + '.follows', (kind, key) => {
        if (kind !== 'orders' && kind !== 'bills') wrong(key, 'must be orders or bills.')
        else if (rule.follows!.indexOf(kind) !== rule.follows!.lastIndexOf(kind)) wrong(key, 'is repeated.')
      }, true)
    }
    if (fields[0]?.type !== 'text' || fields[0]?.seenBy) wrong(path + '.fields[0]', 'must be public text to name a record.')
    if (table.stages !== undefined) {
      if (fields.some(f => f.id === 'stage' || typeof f.name === 'string' && fold(f.name) === fold(packs?.vietnam ? 'Giai đoạn' : 'Stage'))) wrong(path + '.fields', 'already has a stage column.')
      named(table.stages, path + '.stages', ['approveBy', 'self'], (stage, at) => {
        if (stage.self !== undefined && (stage.self !== false || !stage.approveBy)) wrong(at + '.self', 'can only be false, beside approveBy.')
        if (stage.approveBy !== undefined) for (const action of ['new','change'] as const) approvers(stage.approveBy, at + '.approveBy', 'row', table.id, action, ['stage'])
      })
    }
    if (table.sell !== undefined && object(table.sell, path + '.sell', ['price'])) {
      if (!packs?.shop) wrong(path + '.sell', 'needs packs.shop switched on.')
      if (!fields.some(f => f.id === table.sell!.price && f.type === 'money')) wrong(path + '.sell.price', 'must name a money field.')
    }
    if (table.stock !== undefined && object(table.stock, path + '.stock', ['number', 'cost'])) {
      if (!packs?.shop) wrong(path + '.stock', 'needs packs.shop switched on.')
      for (const key of ['number', 'cost'] as const) if (key === 'number' || table.stock.cost !== undefined) {
        const type = key === 'cost' ? 'money' : 'number'
        if (!fields.some(f => f.id === table.stock![key] && f.type === type)) wrong(path + '.stock.' + key, 'must name a ' + type + ' field.')
      }
    }
    const seen = new Set<string>()
    if (table.rows !== undefined) list(table.rows, path + '.rows', (row, at) => {
      if (!object(row, at, ['id', 'values'])) return
      id(row.id, at + '.id')
      if (seen.has(row.id)) wrong(at + '.id', 'is repeated.')
      seen.add(row.id)
      if (!object(row.values, at + '.values', [...fields.map(f => f.id), ...(table.stages ? ['stage'] : [])]) || !fields[0]) return
      word(row.values[fields[0].id], at + '.values.' + fields[0].id)
      if (table.stages && !array(table.stages).some(s => s?.id === row.values.stage && !s.approveBy)) wrong(at + '.values.stage', 'must name a stage that does not need approval.')
    }, true)
  })
  for (const [i, table] of array(tables).entries()) {
    const fields = array(table?.fields)
    const ids = fields.flatMap(f => f ? [f.id, ...array(find(f.to)?.fields).map(far => f.id + '.' + far?.id)] : []).filter(k => typeof k === 'string')
    for (const [j, f] of fields.entries()) {
      const at = 'tables[' + i + '].fields[' + j + ']'
      if (f?.to && !find(f.to)) wrong(at + '.to', 'must name a table in tables.')
      if (typeof f?.sum === 'string') {
        let unknown = false
        repath(f.sum, (head, tail) => {
          const key = tail ? head + '.' + tail : head
          if (!ids.includes(key)) unknown = true
          return key
        })
        if (unknown || faultOf(f.sum, ids)) wrong(at + '.sum', 'needs a valid formula using field ids in braces.')
      }
    }
    for (const [j, row] of array(table?.rows).entries()) for (const f of fields) {
      if (!f || !isObject(row?.values)) continue
      const v = row.values[f.id]
      if (v === undefined) continue
      const ok = f.type === 'link' ? Array.isArray(v) && v.every(key => array(find(f.to)?.rows).some(r => r?.id === key))
        : f.type === 'choice' ? array(f.options).some(o => o?.id === v)
        : f.type === 'check' ? typeof v === 'boolean'
        : ['number', 'percent', 'rating', 'money'].includes(f.type) ? Number.isFinite(v)
        : f.type === 'date' ? typeof v === 'string' && /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(v) && Number.isFinite(Date.parse(v))
        : !['person','sum'].includes(f.type) && typeof v === 'string'
      if (!ok) wrong('tables[' + i + '].rows[' + j + '].values.' + f.id, 'cannot be set to that value for ' + f.type + '.')
    }
  }
  if (requireComplete && archetype === 'agency') {
    const hasTeamScope = array(tables).some(t => isObject(t?.assignment) && (t.assignment as { teamScoped?: unknown }).teamScoped === true)
    if (!hasTeamScope) wrong('tables', 'needs at least one table with assignment.teamScoped enabled for an agency.')
  }
  if (errors.length) throw new Wrong(errors.join('\n'))
}
