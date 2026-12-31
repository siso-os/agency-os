// Product facts use real table columns. Group and kind keys are stored cell values (choice IDs, never translated labels).
import { limitsOf } from '../roles/api.ts'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import type { Field, Person, Row, Table } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { amounts, readFact, units } from './measure.ts'

export const channels = ['sell', 'web', 'marketplace', 'social'] as const
export type Channel = typeof channels[number]
export const sections = ['technical','general','features','install','packaging'] as const
export type Rule = Partial<Record<Channel, 'need' | 'nice' | 'off'>> & {
  group: string; kind?: string; field: string; only?: string[]; focus?: boolean; hide?: boolean; section?: typeof sections[number]; order?: number
}
export interface Specs { kind?: string; kindGroups?: Record<string,string>; rules: Rule[] }
export interface FactInfo { unit?: string; aliases?: string[]; custom?: boolean; axis?: 'height' | 'width' | 'depth' }
export const focusLimit = 10
export const missing = (value: unknown) => value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length)
export const protectedName = (name: string) => /price|cost|stock|supplier|margin|profit|discount|commission|debt|revenue|brand|group|category|[$€£₫¥]|\b(usd|vnd|gia|von|kho|lai|no|hoa hong|doanh thu|nha cung cap|thuong hieu|nhom|phan loai)\b/.test(fold(name).replace(/_/g, ' '))
export function factFields(table: Table) {
  const sell = table.sell, stock = table.stock
  if (!sell) return []
  const reserved = new Set([table.fields[0]?.id, sell.price, sell.was, sell.brand, sell.group, sell.specs?.kind, sell.family, sell.words, sell.model, sell.code, sell.tax, sell.online, sell.weighed, stock?.field, stock?.from, stock?.cost, stock?.low, stock?.full, ...(sell.channels ?? []).flatMap(c => [c.field, c.on])])
  return table.fields.filter(f => !reserved.has(f.id) && ['text','long','number','choice'].includes(f.type) && !protectedName(f.id + ' ' + f.name))
}
export function canSetFacts(here: ServerHere, me: Person) {
  return !me.agent && !me.left && (me.access === 'owner' || (me.access === 'member' &&
    limitsOf(here, me).some(({ roles }) => roles.some(role => role.builds && role.opens.includes('goods')))))
}
export function inGroup(rules: Rule[], group: string, kind: string) {
  const rows = new Map<string, Rule>()
  for (const r of rules) if (r.group === group && !r.kind && (!r.only?.length || r.only.includes(kind))) rows.set(r.field, r)
  for (const r of rules) if (r.group === group && r.kind === kind && kind) rows.set(r.field, { ...rows.get(r.field), ...r })
  return [...rows.values()].sort((a,b) => (a.order ?? 0) - (b.order ?? 0))
}
export function specError(table: Table, before?: Table | null): 'cap' | 'invalid' | undefined {
  if (!table.sell?.specs && !table.fields.some(f => f.fact) && !before?.fields.some(f => f.fact)) return
  const specs = table.sell?.specs, allowed = new Set(factFields(table).map(f => f.id))
  for (const field of table.fields) {
    const info = field.fact, old = before?.fields.find(f => f.id === field.id)
    if (old?.fact?.custom && (!info?.custom || old.type !== field.type)) return 'invalid'
    if (!info) continue
    if (typeof info !== 'object' || !allowed.has(field.id) || (info.unit && (!Object.hasOwn(units, info.unit) || field.type === 'choice')) ||
      (info.axis && (info.unit !== 'cm' || field.type !== 'number' || !['height','width','depth'].includes(info.axis))) ||
      (info.aliases && (!Array.isArray(info.aliases) || info.aliases.some(a => typeof a !== 'string' || protectedName(a))))) return 'invalid'
  }
  if (!specs) return
  if (!table.sell?.group || !table.fields.some(f => f.id === table.sell!.group && ['text','choice'].includes(f.type)) || !Array.isArray(specs.rules) || (specs.kind && (specs.kind === table.sell.group || !table.fields.some(f => f.id === specs.kind && ['text','choice'].includes(f.type))))) return 'invalid'
  const used = new Set<string>(), groups = new Map<string,Set<string>>()
  for (const rule of specs.rules) {
    if (!rule || typeof rule.group !== 'string' || !rule.group.trim() || !allowed.has(rule.field) ||
        (rule.kind !== undefined && (!specs.kind || typeof rule.kind !== 'string' || !rule.kind.trim())) || (rule.hide && !rule.kind) ||
        (rule.only && (rule.kind || !specs.kind || !Array.isArray(rule.only) || rule.only.some(k => typeof k !== 'string' || !k.trim()))) ||
        (['focus','hide'] as const).some(k => rule[k] !== undefined && typeof rule[k] !== 'boolean') ||
        (rule.section && !sections.includes(rule.section)) || (rule.order !== undefined && !Number.isSafeInteger(rule.order)) ||
        channels.some(c => rule[c] !== undefined && !['off','nice','need'].includes(rule[c]))) return 'invalid'
    const key = JSON.stringify([rule.group, rule.kind, rule.field])
    if (used.has(key)) return 'invalid'
    used.add(key)
    const kinds = groups.get(rule.group) ?? new Set([''])
    for (const k of rule.only ?? []) kinds.add(k)
    if (rule.kind) kinds.add(rule.kind)
    groups.set(rule.group,kinds)
  }
  for (const [group,kinds] of groups) {
    const rows = specs.rules.filter(r => r.group === group)
    if (!rows.some(r => !r.kind)) return 'invalid'
    for (const kind of kinds) if (inGroup(rows,group,kind).filter(r => !r.hide && r.focus).length > focusLimit) return 'cap'
  }
}
export function validSpecs(here: ServerHere, me: Person, before: Table | null, table: Table | null) {
  if (!table) return true
  const settings = (t: Table | null) => [t?.sell?.specs, t?.sell?.specs && t.sell.group, t?.fields.filter(f => f.fact) ?? []]
  if (!same(settings(before), settings(table)) && !canSetFacts(here,me)) return false
  return !specError(table,before)
}
export interface Resolved { field: Field; rule: Rule; hidden: boolean; focus: boolean; automatic: boolean }
export function resolveFacts(table: Table, row: Row): Resolved[] | undefined {
  const specs = table.sell?.specs
  if (!specs) return
  const group = String(row.values[table.sell!.group!] ?? ''), kind = String(row.values[specs.kind ?? ''] ?? '')
  const rows = specs.rules.filter(r => r.group === group)
  if (!rows.length) return
  const active = inGroup(rows,group,kind), fields = factFields(table), automatic = !active.some(r => !r.hide && r.focus)
  const special = (r: Rule) => /^(origin|warranty|xuat xu|bao hanh)$/.test(fold(r.field)) || /^(origin|warranty|xuat xu|bao hanh)$/.test(fold(fields.find(f => f.id === r.field)?.name ?? ''))
  const shown = active.filter(r => !r.hide)
  const defaults = new Set([...shown.filter(r => !special(r) && (!r.section || r.section === 'technical')).slice(0,6), ...shown.filter(special).slice(0,2)])
  return active.flatMap(rule => {
    const field = fields.find(f => f.id === rule.field), hidden = !!rule.hide
    return !field || (hidden && missing(row.values[field.id])) ? [] : [{ field, rule, hidden, automatic, focus: !hidden && (automatic ? defaults.has(rule) : !!rule.focus) }]
  })
}
export function completeness(table: Table, row: Row, channel: Channel) {
  const rules = resolveFacts(table,row), ids = rules ? rules.filter(r => !r.hidden && r.rule[channel] === 'need').map(r => r.field.id) :
    (table.sell?.needs ?? []).filter(id => id.startsWith('field:')).map(id => id.slice(6))
  const total = ids.length, filled = ids.filter(id => !missing(row.values[id])).length
  return { filled, total, percent: total ? Math.floor(100*filled/total) : 100 }
}
export function validFactEdit(table: Table | undefined, before: Row | null, row: Row | null) {
  if (!row || !table?.sell || (!table.sell.specs && !table.fields.some(f => f.fact))) return true
  const specs = table.sell.specs, kind = specs?.kind && row.values[specs.kind]
  const group = typeof kind === 'string' && specs?.kindGroups && Object.hasOwn(specs.kindGroups,kind) && specs.kindGroups[kind]
  if (group && row.values[table.sell.group!] !== group) return false
  const active = new Set(resolveFacts(table,row)?.map(r => r.field.id))
  return table.fields.every(f => {
    const value = row.values[f.id]
    return (!f.fact && !active.has(f.id)) || missing(value) || same(value, before?.values[f.id]) || readFact(f,String(value)) === value
  })
}

export function pasteFacts(table: Table, row: Row, raw: string, may: (id: string) => boolean = () => true) {
  const fields = (resolveFacts(table,row) ?? []).filter(r => !r.hidden).map(r => r.field)
  const values: Record<string, string | number> = {}, skipped: string[] = []
  const free = (id: string) => may(id) && missing(row.values[id]) && !Object.hasOwn(values,id)
  for (const line of raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
    const split = line.indexOf(':'), key = fold(line.slice(0,split).trim()), text = line.slice(split+1).trim()
    if (split < 1 || !text) { skipped.push(line); continue }
    if (['packed dimensions','package dimensions','kich thuoc dong goi'].includes(key)) {
      const ns = amounts(text,'cm',true), axes = ['height','width','depth'].map(a => fields.filter(f => f.fact?.axis === a))
      if (ns?.length === 3 && axes.every(list => list.length === 1 && free(list[0]!.id))) axes.forEach(([f],i) => { values[f!.id] = ns[i]! })
      else skipped.push(line)
      continue
    }
    const matches = fields.filter(f => !f.fact?.axis && [f.name, ...(f.fact?.aliases ?? [])].some(name => fold(name) === key))
    const choices = matches.map(f => ({ id: f.id, value: readFact(f,text,true) })).filter(c => c.value !== null)
    const choice = choices[0]
    if (!choice || choices.length !== 1 || !free(choice.id)) skipped.push(line)
    else values[choice.id] = choice.value!
  }
  return { values, skipped }
}
