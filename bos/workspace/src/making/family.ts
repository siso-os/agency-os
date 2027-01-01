// origin: siso build. Sizes & colours matrix planning (with omitted combos and initial values) and bulk family editing.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Field, Row, Table } from '../base/model.ts'
import { makeRows } from '../fields/values.ts'
import { AXES, MOST, axesOf, chosen, giveAxes, headOf, kindsOf, namedAs, valuesOf, wordFor } from '../goods/kinds.ts'
import { centsIn, lessBy, textIn, thingOf, thingsOf, type Thing } from '../goods/list.ts'

const tidy = (word: string) => word.trim().replace(/\s+/g, ' ')
export const comboKey = (values: readonly string[]): string => values.map((one) => fold(tidy(one))).join('\u0000')

export interface AxisInput {
  /** Existing field id, if known. */
  id?: string
  /** Axis column name (e.g. "Finish", "Size"). */
  name: string
  /** Chosen values along this axis (e.g. ["Oak", "Walnut"]). */
  values: string[]
}

export interface MatrixRow {
  key: string
  values: string[]
  name: string
  /** Already exists as a row in this family. */
  exists?: string
  /** Assigned to the starting row itself (first combo when starting row had blank axes). */
  isStart?: boolean
  /** Unticked / omitted by the user because this combination does not exist. */
  omitted?: boolean
  code?: string
  priceCents?: number
  stock?: number
  picture?: string
  online?: boolean
}

export interface MatrixPlan {
  family: string
  head: string
  axes: { name: string; values: string[] }[]
  rows: MatrixRow[]
  toAdd: number
  tooMany: boolean
}

/** Plan every combination for a product's variant matrix, supporting omitted combos and incremental additions. */
export function planMatrix(
  box: Box,
  one: Thing,
  axesInput: readonly AxisInput[],
  omitted: ReadonlySet<string> = new Set(),
): MatrixPlan {
  const all = thingsOf(box)
  const cleanAxes = axesInput
    .slice(0, AXES)
    .map((axis) => ({
      id: axis.id,
      name: tidy(axis.name),
      values: [...new Map(axis.values.map(tidy).filter(Boolean).map((v) => [fold(v), v])).values()],
    }))
    .filter((axis) => axis.name && axis.values.length)

  const family = one.family || wordFor(all, one)
  const head = headOf(all, one)
  if (!cleanAxes.length) return { family, head, axes: [], rows: [], toAdd: 0, tooMany: false }

  const tableAxes = axesOf(one.table)
  const familyThings = one.family ? kindsOf(all, one) : [one]
  const existingByKey = new Map<string, Thing>()
  const readAxisValues = (thing: Thing) =>
    cleanAxes.map((axis) => {
      const field = (axis.id ? one.table.fields.find((f) => f.id === axis.id) : undefined) ?? tableAxes.find((f) => fold(f.name) === fold(axis.name))
      return field ? textIn(one.table, thing.row, field.id) : ''
    })

  for (const member of familyThings) {
    const vals = readAxisValues(member)
    if (vals.every(Boolean)) existingByKey.set(comboKey(vals), member)
  }

  const startVals = readAxisValues(one)
  const startIsBlank = !startVals.every(Boolean)
  const cartesian = cleanAxes.reduce<string[][]>((acc, axis) => acc.flatMap((prev) => axis.values.map((v) => [...prev, v])), [[]])

  let assignedStart = false
  const rows: MatrixRow[] = cartesian.map((values) => {
    const key = comboKey(values)
    const existing = existingByKey.get(key)
    const isOmitted = !existing && omitted.has(key)
    let isStart = false
    if (!existing && !isOmitted && startIsBlank && !assignedStart) {
      isStart = true
      assignedStart = true
    }
    return {
      key,
      values,
      name: namedAs(head, one, values),
      ...(existing ? { exists: existing.id } : {}),
      ...(isStart ? { isStart: true } : {}),
      ...(isOmitted ? { omitted: true } : {}),
    }
  })

  const toAdd = rows.filter((r) => !r.exists && !r.omitted && !r.isStart).length
  const existingCount = Math.max(1, familyThings.length)
  return {
    family,
    head,
    axes: cleanAxes.map(({ name, values }) => ({ name, values })),
    rows,
    toAdd,
    tooMany: existingCount + toAdd > MOST,
  }
}

export interface MatrixPick {
  key: string
  values: string[]
  code?: string
  priceCents?: number
  stock?: number
  picture?: string
  online?: boolean
}

const majorOf = (cents: number, currency: string) => Number((cents / 10 ** minorDigits(currency)).toFixed(minorDigits(currency)))

/** Create/update variant rows from a matrix plan in a single undoable step. */
export function applyMatrix(
  box: Box,
  rowId: string,
  axesInput: readonly AxisInput[],
  picks: readonly MatrixPick[],
  familyLabel = 'Family',
): { updated?: string; added: string[] } {
  const row = box.one('row', rowId)
  const table = row && box.one('table', row.table)
  const house = box.one('house', 'house')
  if (!row || !table?.sell || !house) return { added: [] }
  const one = thingOf(box, house, table, row)
  if (!one) return { added: [] }

  const cleanAxes = axesInput.slice(0, AXES).map((a) => ({ ...a, name: tidy(a.name) })).filter((a) => a.name)
  if (!cleanAxes.length || !picks.length) return { added: [] }

  const allBefore = thingsOf(box)
  const familyName = one.family || wordFor(allBefore, one)
  const head = headOf(allBefore, one)
  const sell = table.sell
  const currency = table.fields.find((f) => f.id === sell.price)?.currency ?? house.currency

  return box.together(() => {
    giveAxes(box, table, cleanAxes.map((a) => a.name), familyLabel)
    const freshTable = box.one('table', table.id)!
    const freshSell = freshTable.sell!
    const axisFields: Field[] = cleanAxes
      .map((a) => freshTable.fields.find((f) => (a.id && f.id === a.id) || fold(f.name) === fold(a.name)))
      .filter((f): f is Field => !!f)
    if (axisFields.length !== cleanAxes.length) return { added: [] }

    const familyMembers = box
      .all('row')
      .filter((r) => !r.bin && r.table === freshTable.id && (r.id === row.id || textIn(freshTable, r, freshSell.family) === familyName))
    const existingKeys = new Set<string>()
    for (const member of familyMembers) {
      const vals = axisFields.map((f) => textIn(freshTable, member, f.id))
      if (vals.every(Boolean)) existingKeys.add(comboKey(vals))
    }

    const startRow = box.one('row', row.id)!
    const startVals = axisFields.map((f) => textIn(freshTable, startRow, f.id))
    const startIsBlank = !startVals.every(Boolean)

    const freshPicks = picks.filter((p) => p.values.length === axisFields.length && !existingKeys.has(comboKey(p.values)))
    if (!freshPicks.length) return { added: [] }

    const cells = chosen(box, freshTable, axisFields, freshPicks.map((p) => p.values))
    const patchExtras = (pick: MatrixPick): Record<string, unknown> => {
      const extra: Record<string, unknown> = {}
      if (freshSell.code && pick.code !== undefined && pick.code.trim()) extra[freshSell.code] = pick.code.trim()
      if (pick.priceCents !== undefined && Number.isFinite(pick.priceCents)) extra[freshSell.price] = majorOf(pick.priceCents, currency)
      if (freshTable.stock?.field && pick.stock !== undefined && Number.isFinite(pick.stock)) extra[freshTable.stock.field] = pick.stock
      if (freshSell.picture && pick.picture) extra[freshSell.picture] = pick.picture
      if (freshSell.online && pick.online !== undefined) extra[freshSell.online] = pick.online
      return extra
    }

    let updated: string | undefined
    let toCreate = freshPicks
    if (startIsBlank) {
      const first = freshPicks[0]!
      toCreate = freshPicks.slice(1)
      box.patch('row', startRow.id, {
        values: {
          ...startRow.values,
          [freshTable.fields[0]!.id]: namedAs(head, one, first.values),
          [freshSell.family!]: familyName,
          ...cells(first.values),
          ...patchExtras(first),
        },
        at: Date.now(),
        by: box.me,
      })
      updated = startRow.id
    } else if (!textIn(freshTable, startRow, freshSell.family)) {
      box.patch('row', startRow.id, {
        values: { ...startRow.values, [freshSell.family!]: familyName },
        at: Date.now(),
        by: box.me,
      })
      updated = startRow.id
    }

    const leave = new Set([
      freshSell.code,
      freshSell.picture,
      freshSell.model,
      freshSell.was,
      freshSell.online,
      freshTable.stock?.field,
      ...axisFields.map((f) => f.id),
    ])
    const baseValues = Object.fromEntries(Object.entries(startRow.values).filter(([id, val]) => !leave.has(id) && val !== undefined))
    const made = toCreate.length
      ? makeRows(
          box,
          freshTable,
          toCreate.map((pick) => ({
            ...baseValues,
            [freshTable.fields[0]!.id]: namedAs(head, one, pick.values),
            [freshSell.family!]: familyName,
            ...cells(pick.values),
            ...patchExtras(pick),
          })),
        ).map((r) => r.id)
      : []

    return { ...(updated ? { updated } : {}), added: made }
  })
}

/** All non-bin rows belonging to a product family in a table. */
export function familyRows(box: Pick<Box, 'all'>, table: Table, family: string): Row[] {
  const col = table.sell?.family
  if (!col || !family.trim()) return []
  return box
    .all('row')
    .filter((r) => !r.bin && r.table === table.id && textIn(table, r, col) === family)
    .sort((a, z) => a.order - z.order)
}

/** Bulk-reprice all variants of a family in one undoable step (percent delta e.g. +5 / -10, fixed cent delta, or fixed price). */
export function repriceFamily(
  box: Box,
  table: Table,
  rows: readonly Row[],
  change: { percent?: number; deltaCents?: number; setCents?: number },
): number {
  const priceField = table.sell?.price
  if (!priceField || !rows.length) return 0
  const currency = table.fields.find((f) => f.id === priceField)?.currency ?? box.one('house', 'house')?.currency ?? 'EUR'
  let touched = 0
  box.together(() => {
    const now = Date.now()
    for (const row of rows) {
      const current = centsIn(row.values[priceField], currency)
      let next: number | undefined
      if (change.setCents !== undefined && Number.isFinite(change.setCents) && change.setCents >= 0) {
        next = Math.round(change.setCents)
      } else if (change.percent !== undefined && Number.isFinite(change.percent) && current !== undefined) {
        next = Math.max(0, lessBy(current, -change.percent, currency))
      } else if (change.deltaCents !== undefined && Number.isFinite(change.deltaCents) && current !== undefined) {
        next = Math.max(0, current + Math.round(change.deltaCents))
      }
      if (next !== undefined && next !== current) {
        box.patch('row', row.id, { values: { ...row.values, [priceField]: majorOf(next, currency) }, at: now, by: box.me })
        touched += 1
      }
    }
  })
  return touched
}

/** Generate clean option-based SKUs for every variant in a family in one undoable step. */
export function codeFamily(box: Box, table: Table, rows: readonly Row[], prefix: string, sep = '-'): number {
  const codeField = table.sell?.code
  const base = fold(prefix).replace(/[^a-z0-9]+/gi, sep).replace(new RegExp(`^\\${sep}+|\\${sep}+$`, 'g'), '').toUpperCase()
  if (!codeField || !base || !rows.length) return 0
  const axes = axesOf(table)
  const used = new Set<string>()
  let touched = 0
  box.together(() => {
    const now = Date.now()
    for (const [idx, row] of rows.entries()) {
      const tokens = axes
        .map((f) => fold(textIn(table, row, f.id)).replace(/[^a-z0-9]+/gi, '').slice(0, 4).toUpperCase())
        .filter(Boolean)
      let code = tokens.length ? [base, ...tokens].join(sep) : `${base}${sep}${idx + 1}`
      let n = 2
      while (used.has(code)) {
        code = `${tokens.length ? [base, ...tokens].join(sep) : base}${sep}${n}`
        n += 1
      }
      used.add(code)
      if (row.values[codeField] !== code) {
        box.patch('row', row.id, { values: { ...row.values, [codeField]: code }, at: now, by: box.me })
        touched += 1
      }
    }
  })
  return touched
}

/** Toggle online visibility for all variants of a family in one undoable step. */
export function toggleFamilyOnline(box: Box, table: Table, rows: readonly Row[], online: boolean): number {
  const field = table.sell?.online
  if (!field || !rows.length) return 0
  let touched = 0
  box.together(() => {
    const now = Date.now()
    for (const row of rows) {
      if (!!row.values[field] !== online) {
        box.patch('row', row.id, { values: { ...row.values, [field]: online }, at: now, by: box.me })
        touched += 1
      }
    }
  })
  return touched
}

export interface FamilyRowEdit {
  id: string
  name?: string
  priceCents?: number
  code?: string
  stock?: number
  picture?: string
  online?: boolean
}

/** Apply inline edits to multiple variants of a family in one undoable step. */
export function patchFamilyRows(box: Box, table: Table, edits: readonly FamilyRowEdit[]): number {
  const sell = table.sell
  if (!sell || !edits.length) return 0
  const currency = table.fields.find((f) => f.id === sell.price)?.currency ?? box.one('house', 'house')?.currency ?? 'EUR'
  let touched = 0
  box.together(() => {
    const now = Date.now()
    for (const edit of edits) {
      const row = box.one('row', edit.id)
      if (!row || row.bin || row.table !== table.id) continue
      const values = { ...row.values }
      let changed = false
      const nameField = table.fields[0]?.id
      if (nameField && edit.name !== undefined && edit.name.trim() && values[nameField] !== edit.name.trim()) {
        values[nameField] = edit.name.trim(); changed = true
      }
      if (edit.priceCents !== undefined && Number.isFinite(edit.priceCents) && edit.priceCents >= 0) {
        const val = majorOf(Math.round(edit.priceCents), currency)
        if (values[sell.price] !== val) { values[sell.price] = val; changed = true }
      }
      if (sell.code && edit.code !== undefined && values[sell.code] !== edit.code.trim()) {
        values[sell.code] = edit.code.trim(); changed = true
      }
      if (table.stock?.field && edit.stock !== undefined && Number.isFinite(edit.stock) && values[table.stock.field] !== edit.stock) {
        values[table.stock.field] = edit.stock; changed = true
      }
      const [front, ...further] = sell.picture ? [values[sell.picture] ?? []].flat() : []
      if (sell.picture && edit.picture !== undefined && front !== edit.picture) {
        values[sell.picture] = further.length ? [edit.picture, ...further] : edit.picture; changed = true
      }
      if (sell.online && edit.online !== undefined && !!values[sell.online] !== edit.online) {
        values[sell.online] = edit.online; changed = true
      }
      if (changed) {
        box.patch('row', row.id, { values, at: now, by: box.me })
        touched += 1
      }
    }
  })
  return touched
}
