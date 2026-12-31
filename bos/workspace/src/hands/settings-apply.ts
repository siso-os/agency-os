// Compare only the parts the file owns. Plan every edit before touching the box:
// Box.together groups undo, but does not roll back a thrown exception.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { renamedWords } from '../fields/values.ts'
import { repath } from '../fields/formula.ts'
import { fold } from '../base/fold.ts'
import type { Field, Gate, House, Kinds, Role, Row, Table } from '../base/model.ts'
import { ownerConflict } from '../roles/api.ts'
import { Wrong } from './names.ts'
import { checkSettings, type BusinessSettings } from './settings.ts'

type Item = { id: string }
type Dict = Record<string, unknown>
const index = <T extends Item>(items: T[]) => new Map(items.map(item => [item.id, item]))
const record = (v: unknown): v is Dict => !!v && typeof v === 'object' && !Array.isArray(v)
const entries = (v: unknown): v is Item[] => Array.isArray(v) && v.every(item => record(item) && typeof item.id === 'string')
const show = (v: unknown) => JSON.stringify(v) ?? '(absent)'
function conflict(path: string, live: unknown, next: unknown): never {
  throw new Wrong(path + ' was changed in both places. Business ' + show(live) + ', file ' + show(next) + '. Nothing changed.')
}
// Keep omitted definitions in the baseline too. Restoring an id later then
// updates its original record, and never creates a second copy.
function retain(path: string, old: unknown, next: unknown, notes: string[]): unknown {
  if (same(old, next)) return next
  if (entries(old) && entries(next)) {
    const before = index(old), after = index(next)
    const added = next.filter(one => !before.has(one.id)), missing = old.filter(one => !after.has(one.id))
    if (missing.length && added.length) throw new Wrong('Possible rename in ' + path + ' from ' + missing.map(a => a.id).join(', ') + ' to ' + added.map(a => a.id).join(', ') + '. Keep the old id and change the name. Nothing changed.')
    for (const one of missing) notes.push('Kept ' + path + '.' + one.id + '.')
    const kept = old.map(one => after.has(one.id) ? retain(path + '.' + one.id, one, after.get(one.id), notes) : one)
    return [...kept, ...added]
  }
  if (record(old) && record(next)) {
    const out = { ...next }
    for (const key of Object.keys(old)) {
      const at = path ? path + '.' + key : key
      if (Object.hasOwn(next, key)) out[key] = retain(at, old[key], next[key], notes)
      else {
        notes.push('Kept ' + at + '.')
        out[key] = old[key]
      }
    }
    return out
  }
  return next
}

function merge(path: string, old: unknown, live: unknown, next: unknown): unknown {
  if (same(old, next) || same(live, next)) return live
  if (entries(old) && entries(live) && entries(next)) {
    const before = index(old), now = index(live)
    const out = [...live]
    for (const one of next) {
      const at = path + '.' + one.id, had = before.get(one.id), current = now.get(one.id)
      if (!had && current) conflict(at, current, one)
      if (!had) out.push(one)
      else if (!current) { if (!same(had, one)) conflict(at, current, one) }
      else out[out.indexOf(current)] = merge(at, had, current, one) as Item
    }
    return out
  }
  if (record(old) && record(live) && record(next)) {
    const out = { ...live }
    for (const key of Object.keys(next)) out[key] = merge(path + '.' + key, old[key], live[key], next[key])
    return out
  }
  if (!same(old, live)) conflict(path, live, next)
  return next
}

const rowId = (table: string, key: string) => table + '.' + key
const shop = ['till', 'stock', 'goods', 'orders']
// The formula engine reads display names. Resolve stable ids against the
// labels that survive the three-way merge, including the far side of links.
// `sellZero`: whether selling past the stock is allowed here now. A file that does not mention it leaves that as it is.
function print(file: BusinessSettings, by: string, at: number, box: Box, last?: BusinessSettings, sellZero = true) {
  function label(table: BusinessSettings['tables'][number], key: string) {
    const field = table.fields.find(f => f.id === key)
    if (!field) return key // Older baselines stored the display name.
    const previous = last?.tables.find(t => t.id === table.id)?.fields.find(f => f.id === key)
    if (previous?.name === field.name) return box.one('table', table.id)?.fields.find(f => f.id === key)?.name ?? field.name
    return field.name
  }
  const { business, tables, packs } = file, vi = packs.vietnam
  const table: Table[] = [], row: Row[] = [], gate: Gate[] = (file.approvals ?? []).map(({ self, ...g }) => ({ ...g, ...(self === false ? { noSelf: true } : {}), who: 'owner', by, at }))
  for (const t of tables) {
    const fields: Field[] = t.fields.map(({ id, type, name, options, time, ...rest }) => ({
      id, type, name, ...rest,
      ...(rest.sum ? { sum: repath(rest.sum, (head, tail) => {
        const near = t.fields.find(f => f.id === head)
        const far = tail && tables.find(other => other.id === near?.to)
        return label(t, head) + (far && tail ? '.' + label(far, tail) : '')
      }) } : {}),
      ...(time ? { hour: true } : {}), ...(type === 'money' ? { currency: business.currency } : {}),
      ...(options ? { options: options.map(o => ({ id: o.id, label: o.name, tone: 'neutral' as const })) } : {}),
    }))
    const views: Table['views'] = [{ id: 'all', name: vi ? 'Tất cả' : 'Everything', kind: 'grid', tests: [], sort: [], hidden: [] }]
    if (t.stages) {
      fields.push({ id: 'stage', name: vi ? 'Giai đoạn' : 'Stage', type: 'choice', options: t.stages.map(s => ({ id: s.id, label: s.name, tone: 'neutral' })) })
      views.push({ id: 'board', name: vi ? 'Theo giai đoạn' : 'By stage', kind: 'board', group: 'stage', tests: [], sort: [], hidden: [] })
      for (const stage of t.stages) if (stage.approveBy) {
        for (const does of ['new', 'change'] as const) gate.push({
          id: [t.id, stage.id, does].join('.'), on: 'row', table: t.id, does, fields: ['stage'],
          tests: [{ field: 'stage', is: 'is', value: stage.id }], who: 'owner', approveBy: stage.approveBy, ...(stage.self === false ? { noSelf: true } : {}), by, at,
        })
      }
    }
    const stock = t.stock && { field: t.stock.number, moves: [], ...(t.stock.cost ? { cost: t.stock.cost } : {}) }
    if (stock) views.push({ id: 'stock', name: vi ? 'Kho' : 'Stock', kind: 'shelf', tests: [], sort: [], hidden: [] })
    table.push({ id: t.id, name: t.name, one: vi ? 'Dòng' : 'Row', order: table.length + 2, icon: 'Table2:action', fields, views, by, at, ...(stock ? { stock } : {}), ...(t.sell ? { sell: t.sell } : {}), ...(t.assignment !== undefined ? { assignment: t.assignment } : {}) })
    for (const r of t.rows ?? []) {
      const values = { ...r.values }
      for (const f of fields) if (f.to && values[f.id]) values[f.id] = (values[f.id] as string[]).map(key => rowId(f.to!, key))
      row.push({ id: rowId(t.id, r.id), table: t.id, values, by, at, made: at, order: row.length + 1 })
    }
  }
  const role: Role[] = file.roles.map((r, i) => ({
    ...r, by, at, order: i + 1, icon: 'Users', parts: r.parts ?? {}, tables: r.tables ?? {},
  }))
  // Saving caps on the till replaces selling as a unit. Keep the negotiated
  // price policy beside it so that edit cannot silently remove the policy.
  const rules = file.rules
  const lang = file.locale?.lang ?? (vi ? 'vi' : 'en')
  const zone = file.locale?.zone ?? (vi ? 'Asia/Ho_Chi_Minh' : 'UTC')
  const house = {
    ...(rules ? { till: { ...(rules.agreedPrices ? { agreedPrices: rules.agreedPrices } : {}), selling: { sellZero: rules.sellZero ?? sellZero, caps: rules.caps, band: rules.band } } } : {}),
    ...(file.uploads ? { uploadCaps: file.uploads } : {}),
    name: business.name, currency: business.currency, lang, zone,
  } as const
  return { house, table, role, row, gate }
}

export function applySettings(box: Box, input: unknown, now = Date.now()): string {
  checkSettings(input)
  const house = box.one('house', 'house')
  if (!house) throw new Wrong('Open a business first.')
  const last = house.settings, notes: string[] = []
  const file = structuredClone(retain('', last, input, notes)) as BusinessSettings
  const next = print(file, box.me, now, box, last, house.till?.selling?.sellZero), before = last && print(last, box.me, now, box, last)
  const edits: (() => void)[] = []
  const planned = new Map<string, Table>()
  function report(path: string, was: unknown, now: unknown) {
    if (same(was, now)) return
    if (record(was) || record(now)) {
      const a = record(was) ? was : {}, b = record(now) ? now : {}
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!/^(role|gate)\.[^.]+$/.test(path) || !['by','at','icon','name','id'].includes(k)) report(path + '.' + k, a[k], b[k])
    } else notes.push(path + ' ' + show(was) + ' → ' + show(now))
  }
  function plan<K extends 'table' | 'role' | 'row' | 'gate'>(kind: K, prior: Kinds[K][], wanted: Kinds[K][]) {
    const old = index(prior)
    for (const item of wanted) {
      const path = kind + '.' + item.id, live = box.one(kind, item.id), was = old.get(item.id)
      if (live && !was) conflict(path, live, item)
      const result = merge(path, was, live, item) as Kinds[K] | undefined
      if (result && !same(result, live)) {
        if (kind === 'table') {
          const t = result as Table
          if (box.all('table').some(o => o.id !== t.id && fold(o.name) === fold(t.name))) throw new Wrong(path + '.name is already used.')
          if (new Set(t.fields.map(f => fold(f.name))).size !== t.fields.length) throw new Wrong(path + '.fields repeats a column name.')
          for (const f of t.fields) {
            const previous = (live as Table | undefined)?.fields.find(a => a.id === f.id)
            if (previous && previous.type !== f.type) throw new Wrong(path + '.fields.' + f.id + '.type cannot change in place. Keep this column and add another.')
          }
          const rule = t.assignment
          if (rule && !t.fields.some(f => f.id === rule.field && f.type === 'person')) throw new Wrong(path + '.assignment needs its person field.')
          report(path + '.assignment', (live as Table | undefined)?.assignment, t.assignment)
          planned.set(t.id, t)
          for (const f of t.fields) report(path + '.' + f.id + '.seenBy', (live as Table | undefined)?.fields.find(a => a.id === f.id)?.seenBy, f.seenBy)
        } else {
          if (kind === 'role' || kind === 'gate') report(path, live, result)
          edits.push(() => box.put(kind, result))
        }
      }
    }
  }
  if (file.exceptions?.length) {
    const people = new Map(box.all('person').map(p => [p.id, p]))
    if (![...people.values()].some(p => !p.agent && p.access !== 'owner')) throw new Wrong('No staff yet. Print first without exceptions, add staff, then add the exceptions.')
    for (const { id, ...access } of file.exceptions) {
      const person = people.get(id), path = 'exceptions.' + id
      if (!person || person.agent) throw new Wrong(path + ' needs an existing staff record ID. Nothing changed.')
      if (person.left || person.off) notes.push('Kept ' + path + ' for a closed staff record.')
      const previous = last?.exceptions?.find(item => item.id === id)
      const { id: _id, ...prior } = previous ?? { id }
      const current = person.exception ?? {}
      // A stale file must never silently lift a denial or restore a reader.
      const next = merge(path, prior, current, access) as typeof access
      if (!same(next, access)) conflict(path, current, access)
      if (same(current, next)) continue
      report(path, current, next)
      const updated = { ...person, exception: next }
      people.set(id, updated)
      edits.push(() => box.put('person', updated))
    }
    const conflictOwner = ownerConflict([...people.values()])
    if (conflictOwner) throw new Wrong('Lift the personal denial for ' + conflictOwner.id + ' before making this sign-in an owner.')
  }
  plan('table', before?.table ?? [], next.table)
  // Resolve hand-written references against the old names before changing
  // any table. Rewriting in one pass also handles two columns swapping names.
  const tables = box.all('table')
  for (const old of tables) {
    const table = planned.get(old.id) ?? old
    const fields = table.fields.map(f => {
      if (!f.sum || f.sum !== old.fields.find(a => a.id === f.id)?.sum) return f
      const named = (t: Table, name: string) => t.fields.find(a => fold(a.name) === fold(name.trim()))
      const label = (t: Table, name: string) => planned.get(t.id)?.fields.find(a => a.id === named(t, name)?.id)?.name ?? name
      const sum = repath(f.sum, (head, tail) => {
        const near = named(old, head)
        if (!tail) return label(old, head)
        const far = near ? box.one('table', near.to) : tables.find(t => fold(t.name) === fold(head) && t.fields.some(a => a.to === old.id))
        return (near ? label(old, head) : far && planned.get(far.id)?.name || head) + '.' + (far ? label(far, tail) : tail)
      })
      return sum === f.sum ? f : { ...f, sum }
    })
    if (fields.some((f, i) => f !== table.fields[i])) planned.set(old.id, { ...table, fields })
  }
  for (const rule of box.all('rule')) {
    if (!('table' in rule.when) || !rule.when.table) continue
    const old = box.one('table', rule.when.table), next = planned.get(rule.when.table)
    if (!old || !next) continue
    const names = new Map(old.fields.flatMap(f => {
      const now = next.fields.find(other => other.id === f.id)
      return now && now.name !== f.name ? [[fold(f.name), now.name] as const] : []
    }))
    if (!names.size) continue
    const then = renamedWords(rule.then, key => names.get(fold(key)))
    if (!same(rule.then, then)) edits.push(() => box.patch('rule', rule.id, { then }))
  }
  for (const t of planned.values()) edits.push(() => box.put('table', t))
  plan('role', before?.role ?? [], next.role)
  plan('gate', before?.gate ?? [], next.gate)
  plan('row', before?.row ?? [], next.row)
  const updated = before ? merge('business', before.house, house, next.house) as House : { ...house, ...next.house, ...(next.house.till ? { till: { ...house.till, ...next.house.till } } : {}) }
  const result = { ...updated, settings: file }
  if (last?.rules?.buyToSell !== undefined || file.rules?.buyToSell !== undefined) {
    result.sellingPolicy = { ...updated.sellingPolicy, manualBuying: file.rules?.buyToSell !== undefined }
    report('rules.buyToSell', last?.rules?.buyToSell, file.rules?.buyToSell)
  }
  if (last?.packs.shop !== file.packs.shop) {
    const named = house.places.some(id => !/^[-+]/.test(id))
    result.places = [...house.places.filter(key => !shop.includes(key.replace(/^[-+]/, ''))),
      ...(named ? file.packs.shop ? shop : [] : file.packs.shop ? [] : shop.map(id => '-' + id))]
  }
  report('rules', house.till?.selling, updated.till?.selling)
  report('rules.agreedPrices', house.till?.agreedPrices, updated.till?.agreedPrices)
  report('uploads', house.uploadCaps, updated.uploadCaps)
  if (!same(result, house)) edits.push(() => box.put('house', result))
  const suffix = notes.length ? '\n' + notes.join('\n') : ''
  if (!edits.length) return notes.length ? 'No changes applied.' + suffix : 'Already up to date.'
  box.together(() => { for (const edit of edits) edit() })
  return 'Applied settings for ' + result.name + '.' + suffix
}
