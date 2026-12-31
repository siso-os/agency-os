// Every table template goes in whole: its links lead somewhere, its formulas can be read, each view opens on real rows.
import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { GLYPHS } from '../workspace/src/base/glyph.tsx'
import { rowName } from '../workspace/src/base/links.ts'
import { bare } from '../workspace/src/bare.ts'
import { faultOf } from '../workspace/src/fields/formula.ts'
import { kindOf, list, namesFor, read, rowsOf } from '../workspace/src/fields/values.ts'
import { LISTED } from '../workspace/src/templates/list.ts'
import { lay, openKept, openTrial, withTables } from '../workspace/src/templates/make.ts'

const empty = () => new Box(memorySource(), bare({ name: 'Test' }))

describe('table templates', () => {
  it('lists exactly what is kept, each with an icon we have', () => {
    expect(readdirSync(new URL('../workspace/src/templates/kept', import.meta.url)).sort()).toEqual(LISTED.map((one) => `${one.id}.json`).sort())
    for (const one of LISTED) { expect(Object.keys(GLYPHS), one.id).toContain(one.icon.split(':')[0]); expect(one.about, one.id).toBeTruthy(); expect(one.vi.every(Boolean), one.id).toBe(true) }
  })
  it.each(LISTED.map((one) => one.id))('%s', async (id) => {
    const box = empty(), kept = await openKept(id), tables = lay(box, kept), rows = box.all('row')
    expect(tables.length).toBe(kept.tables.length)
    for (const table of tables) {
      const own = rows.filter((row) => row.table === table.id), names = own.filter((row) => rowName(box, row.id).trim()).length
      expect(Object.keys(GLYPHS), table.name).toContain(table.icon.split(':')[0])
      expect(names, `${table.name}: rows with a name`).toBeGreaterThanOrEqual(own.length * .8)
      expect(new Set(table.fields.map((one) => one.name.toLowerCase())).size, table.name).toBe(table.fields.length)
      expect(new Set(table.views.map((one) => one.name)).size, table.name).toBe(table.views.length)
      for (const field of table.fields) {
        const at = `${table.name}.${field.name}`
        if (field.type === 'sum') { expect(faultOf(field.sum!, namesFor(box, table, field.id)), `${at} = ${field.sum}`).toBeNull(); expect(kindOf(box, table, field), at).toBeTruthy() }
        if (field.type === 'link') { const there = box.one('table', field.to); expect(there, at).toBeTruthy(); for (const row of own) for (const to of list(row.values[field.id])) expect(box.one('row', to)?.table, at).toBe(field.to) }
        if (field.type === 'choice' || field.type === 'choices') for (const row of own) for (const one of list(row.values[field.id])) expect(field.options!.map((option) => option.id), at).toContain(one)
        for (const row of own) { const value = read(box, table, row, field); expect(typeof value === 'number' && !Number.isFinite(value), at).toBe(false) }
      }
      for (const view of table.views) {
        for (const field of [view.group, view.date, view.until, view.figure, ...view.hidden, ...view.sort.map((one) => one.field), ...view.tests.map((one) => one.field)]) if (field !== undefined) expect(table.fields.map((one) => one.id), `${table.name}, ${view.name}`).toContain(field)
        rowsOf(box, table, view, rows)
      }
    }
    expect(rowsOf(box, tables[0]!, tables[0]!.views[0]!, rows).length).toBeGreaterThan(0)
  })
  it('comes empty when asked, as one step to undo, under a name of its own', async () => {
    const box = empty(), had = { tables: box.all('table').length, rows: box.all('row').length }, tables = lay(box, await openKept('hotel-bookings'), { rows: false, name: 'Our rooms' })
    expect(box.all('row')).toHaveLength(had.rows)
    expect(new Set(tables.map((one) => one.set))).toEqual(new Set(['Our rooms']))
    box.undo(); expect(box.all('table')).toHaveLength(had.tables)
  })
  it('is tried in a workspace of its own', async () => {
    const box = empty(), had = box.all('table').length, { box: own } = await openTrial(box, 'project-tracker')
    expect(own.one('table', 'try.project-tracker.0')?.name).toBe('Projects')
    expect(box.all('table')).toHaveLength(had)
    await expect(openTrial(box, 'not-there')).rejects.toBeTruthy()
  })
})
it('a business can start with some of them in it, empty or with their example rows', async () => {
  const first = bare({ name: 'Test' }), had = first.table!.length, kept = await openKept('applicant-tracker')
  const plain = await withTables(first, ['applicant-tracker', 'lead-management']), full = await withTables(first, ['applicant-tracker'], true)
  expect(plain.table!.length).toBeGreaterThan(had + kept.tables.length); expect(plain.row ?? []).toHaveLength(0); expect(plain.house).toEqual(first.house)
  expect(full.row).toHaveLength(kept.tables.reduce((sum, table) => sum + table.rows.length, 0))
})
