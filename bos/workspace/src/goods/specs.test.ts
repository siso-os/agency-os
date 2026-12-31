import { expect, it } from 'vitest'
import type { Row, Table } from '../base/model.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import { bare } from '../bare.ts'
import { judge } from '../server/sight.ts'
import { haltsOf, heldBack } from './ready.ts'
import { pasteFacts, completeness, resolveFacts, specError, validFactEdit, type Rule } from './specs.ts'
import { readFact } from './measure.ts'

const rule = (field: string): Rule => ({ group: 'kettle', field, web: 'need' })
const fields = ['name','group','kind','origin','warranty','cut','size','water','load','height','width','depth','power','other','material']
const table: Table = { id: 't', name: 'Goods', icon: '', one: '', order: 1, views: [], by: 'me', at: 1,
  fields: fields.map(id => ({ id, name: id, type: 'text' })),
  sell: { price: 'price', group: 'group', facts: fields.slice(3), needs: ['field:size'], specs: { kind: 'kind', rules: ['origin','warranty','cut','size'].map(rule) } } }
const row: Row = { id: 'r', table: 't', by: 'me', at: 1, made: 1, order: 0, values: { name: 'Tea', group: 'kettle', kind: 'travel', price: 9, origin: 'A', warranty: '1y', cut: '1' } }
const settings = (rules: Rule[]) => ({ ...table, sell: { ...table.sell!, specs: { kind: 'kind', rules } } })
const base = table.sell!.specs!.rules
it('applies group, only-kind, override, add and hide before counting, without erasing legacy facts', () => {
  const next = settings([...base, { ...rule('size'), kind: 'travel', hide: true }, { ...rule('power'), only: ['home'] }, { ...rule('material'), kind: 'travel', web: 'nice', sell: 'need' }])
  expect(completeness(next, row, 'web')).toEqual({ filled: 3, total: 3, percent: 100 })
  expect(completeness(next, row, 'sell').percent).toBe(0)
  expect(haltsOf(next, row, { currency: 'USD' })).toEqual([])
  expect(haltsOf(next, { ...row, values: { ...row.values, group: 'unknown' } }, { currency: 'USD' })).toEqual(['field:size'])
  expect(resolveFacts(next, row)?.map(f => f.field.id)).toEqual(['origin','warranty','cut','material'])
  expect(resolveFacts(next, { ...row, values: { ...row.values, size: 'old' } })?.find(f => f.field.id === 'size')?.hidden).toBe(true)
  expect(heldBack({ ...table, sell: { ...table.sell!, needs: undefined } }, row, { currency: 'USD' })).toBe(true)
})
it('limits inherited focus to ten and refuses orphan overrides, duplicate rows or protected fields', () => {
  const ten = fields.slice(3,13).map(id => ({ ...rule(id), focus: true }))
  expect(specError(settings(ten))).toBeUndefined()
  expect(specError(settings([...ten, { ...rule('material'), kind: 'travel', focus: true }]))).toBe('cap')
  for (const rules of [[{ ...rule('size'), kind: 'travel' }], [rule('cut'), rule('cut')], [rule('group')]]) expect(specError(settings(rules))).toBe('invalid')
  expect(resolveFacts(settings(fields.slice(3).map(rule)), row)?.filter(f => f.focus)).toHaveLength(8)
})
it('previews only empty in-scope fields, requiring units for dimensions and ambiguous labels', () => {
  const next = settings(['cut','size','load','water'].map(rule))
  next.fields = table.fields.map(f => f.id === 'cut' ? { ...f, name: 'Cutout', fact: { unit: 'mm' } } : ['load','water'].includes(f.id) ? { ...f, type: 'number', fact: { aliases: ['Capacity'], unit: f.id === 'load' ? 'kg' : 'L' } } : f)
  const empty = { ...row, values: { ...row.values, cut: '' } }
  const pasted = pasteFacts(next, empty, 'Cutout: 560x490mm\nUnknown: foo\nSize: 51x592x522\nCapacity: 3\nCapacity: 1500ml\nCapacity: 3 kg\nOrigin: B')
  expect(pasted).toEqual({ values: { cut: '560×490 mm', water: 1.5, load: 3 }, skipped: ['Unknown: foo','Size: 51x592x522','Capacity: 3','Origin: B'] })
  expect(pasteFacts(next, row, 'Cutout: 560x490mm').values).toEqual({})
  expect(validFactEdit(next, row, { ...row, values: { ...row.values, load: '5 L' } })).toBe(false)
  expect(validFactEdit(next, row, row)).toBe(true)
  expect(readFact(next.fields.find(f => f.id === 'load')!, '2.5 L')).toBeNull()
})
it('splits only packed dimensions in H×W×D order into cm', () => {
  const axes = ['height','width','depth'] as const, next = settings(axes.map(rule))
  next.fields = table.fields.map(f => { const axis = axes.find(a => a === f.id); return axis ? { ...f, type: 'number', fact: { axis, unit: 'cm' } } : f })
  expect(pasteFacts(next, row, 'Dimensions: 2x3x4cm\nPacked dimensions: 100x230x420mm')).toEqual({ values: { height: 10, width: 23, depth: 42 }, skipped: ['Dimensions: 2x3x4cm'] })
})

it('enforces settings, immutable custom types and canonical units on the normal server write path', () => {
  const current = { ...table, fields: table.fields.map(f => f.id === 'power' ? { ...f, fact: { custom: true, unit: 'W' } } : f) }
  const box = new Box(memorySource(), { ...bare(), table: [current], row: [row] })
  const member = { ...box.one('person','me')!, id: 'reader', access: 'member' as const }
  box.put('person',member)
  const edit = { of: 'table' as const, was: current, now: { ...current,sell:settings([rule('power')]).sell } }
  expect(judge(box,'me',edit)).toBe(true)
  expect(judge(box,member.id,edit)).toBe('fixed')
  expect(judge(box,'me',{ ...edit, app: 'writer' })).toBe('fixed')
  expect(judge(box,'me',{ ...edit, now: { ...current, fields: current.fields.map(f => f.id === 'power' ? {...f,type:'number' as const} : f) } })).toBe('fixed')
  expect(judge(box,'me',{ of:'row', was:row, now:{...row,values:{...row.values,power:'2 kg'}} })).toBe('fixed')
  expect(judge(box,'me',{ of:'row', was:row, now:{...row,values:{...row.values,power:'2000 W'}} })).toBe(true)
})
