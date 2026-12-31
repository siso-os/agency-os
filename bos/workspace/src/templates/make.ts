// origin: siso build. A template laid into a workspace: its tables, linked to each other, with their views and, if wanted, the example rows.
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import { KINDS, newId, type Field, type FieldType, type Held, type Table, type Test, type Tone, type ViewKind } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'

/** Everything points by place: a field's `to` is a table's, a view's `group` and a test's first figure a field's, a choice an option's. */
export interface KeptTable {
  name: string; one: string; icon: string
  fields: { name: string; type: FieldType; options?: [string, Tone][]; to?: number; sum?: string; cash?: 1; due?: 1 }[]
  views: { name: string; kind: ViewKind; tests?: [number, Test['is'], (number[] | string | number)?][]; any?: 1; sort?: [number, 0 | 1][]; hidden?: number[]; group?: number; date?: number; until?: number; figure?: number; intro?: string }[]
  rows: unknown[][]
}
export interface KeptSet { id: string; name: string; about: string; group: string; icon: string; vi: [string, string]; tables: KeptTable[] }
export const openKept = async (id: string): Promise<KeptSet> => ((await import(`./kept/${id}.json`)) as { default: KeptSet }).default

const DAY = 86_400_000
/** Monday of this week: the examples' days are counted from it. */
const monday = () => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7), 12).getTime() }

export function lay(box: Box, kept: KeptSet, { rows = true, name = kept.name, id = () => newId(), cover }: { rows?: boolean; name?: string; id?: (table: number) => string; /** For the first of its tables. */ cover?: string } = {}): Table[] {
  const at = Date.now(), start = monday(), last = Math.max(0, ...box.all('table').map((one) => one.order)), currency = box.one('house', 'house')?.currency
  const tables = kept.tables.map((_, n) => id(n)), fields = kept.tables.map((table) => table.fields.map((_, n) => (n ? newId() : 'name'))), options = kept.tables.map((table) => table.fields.map((field) => field.options?.map(() => newId()))), ids = kept.tables.map((table) => table.rows.map(() => newId()))
  const value = (table: number, field: number, raw: unknown): unknown => {
    const { type, to } = kept.tables[table]!.fields[field]!
    if (type === 'choice') return options[table]![field]![raw as number]
    if (type === 'choices') return (raw as number[]).map((one) => options[table]![field]![one])
    if (type === 'link') return (raw as number[]).map((one) => ids[to!]![one])
    if (type === 'date') return dayKey(start + (raw as number) * DAY)
    return type === 'check' ? !!raw : raw
  }
  return box.together(() => kept.tables.map((table, n) => {
    const field = (at?: number) => (at === undefined ? undefined : fields[n]![at])
    if (rows) table.rows.forEach((row, order) => box.put('row', { id: ids[n]![order]!, table: tables[n]!, order: order + 1, by: box.me, at, made: at, values: Object.fromEntries(row.flatMap((raw, f) => (raw === null || raw === undefined ? [] : [[fields[n]![f]!, value(n, f, raw)]]))) }))
    return box.put('table', {
      id: tables[n]!, name: table.name, one: table.one, icon: table.icon, set: name, order: last + n + 1, by: box.me, at, ...(cover && !n ? { cover } : {}),
      fields: table.fields.map((one, f): Field => ({ id: fields[n]![f]!, name: one.name, type: one.type, ...(one.options ? { options: one.options.map(([label, tone], o) => ({ id: options[n]![f]![o]!, label, tone })) } : {}), ...(one.to !== undefined ? { to: tables[one.to]! } : {}), ...(one.sum ? { sum: one.sum } : {}), ...(one.cash || one.type === 'money' ? { currency } : {}), ...(one.due ? { due: true } : {}) })),
      views: table.views.map((view) => ({
        id: newId(), name: view.name, kind: view.kind, hidden: (view.hidden ?? []).map((one) => fields[n]![one]!), sort: (view.sort ?? []).map(([one, down]) => ({ field: fields[n]![one]!, ...(down ? { down: true } : {}) })),
        tests: (view.tests ?? []).map(([one, is, what]): Test => ({ field: fields[n]![one]!, is, ...(what !== undefined ? { value: Array.isArray(what) ? what.map((option) => options[n]![one]?.[option]) : what } : {}) })), ...(view.any ? { any: true } : {}),
        ...Object.fromEntries((['group', 'date', 'until', 'figure'] as const).flatMap((key) => (view[key] === undefined ? [] : [[key, field(view[key])]]))), ...(view.intro ? { intro: view.intro } : {}),
      })),
    })
  }))
}

/** A workspace's first contents with these templates' tables in it: `openWorkspace(source, () => withTables(bare(…), ['applicant-tracker']))`. */
export async function withTables(first: Held, ids: string[], rows = false): Promise<Held> {
  const box = new Box(memorySource(), first)
  for (const kept of await Promise.all(ids.map(openKept))) lay(box, kept, { rows })
  return Object.fromEntries(KINDS.map((kind) => [kind, box.all(kind)])) as Held
}

/** A template to walk around in: the real pages over a workspace that is kept nowhere. `try.<template>.<place>` is its tables' address. */
export const TRY = 'try.'
export const tryId = (template: string, table = 0) => `${TRY}${template}.${table}`
export interface Trial { kept: KeptSet; box: Box }
const trials = new Map<string, Promise<Trial>>()
export function openTrial(box: Box, id: string): Promise<Trial> {
  let trial = trials.get(id)
  if (!trial) trials.set(id, trial = openKept(id).then((kept) => {
    const own = new Box(memorySource(), { house: box.all('house'), person: box.all('person') })
    lay(own, kept, { id: (n) => tryId(id, n) })
    return { kept, box: own }
  }).catch((error: unknown) => { trials.delete(id); throw error }))
  return trial
}
