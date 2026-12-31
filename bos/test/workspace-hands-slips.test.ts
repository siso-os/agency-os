// @vitest-environment jsdom
// What an agent does with goods that move without a sale: it writes the slip, and nothing on the shelf moves before a person says yes.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { sample } from '../workspace/src/sample.ts'
import { hereIn } from '../workspace/src/store/slips.ts'

beforeEach(() => setLocale('en'))
const BY = Date.parse('2026-01-01T10:00:00')
const things: Table = {
  id: 'things', name: 'Things', one: 'Thing', icon: 'Table2', order: 90, by: 'me', at: 1, views: [], sell: { price: 'price', code: 'code' }, stock: { field: 'n', moves: [] },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'code', name: 'Code', type: 'text' }],
}
const lots = { by: 'first' as const, at: BY - 1, on: '2026-01-01' }
const row = (id: string, name: string, code: string, more: Partial<Row> = {}): Row => ({ id, table: 'things', order: 1, values: { name, price: 20, code }, by: 'me', at: 1, made: BY, ...more })
function open() {
  const held = sample()
  return new Box(memorySource(), {
    ...held, deed: [], slip: [], table: [...held.table!, things], house: [{ ...held.house![0]!, stores: [{ id: '', name: 'Back room', main: true }, { id: 'front', name: 'Front' }] }],
    row: [...held.row!, row('pan', 'Copper pan', 'P1', { lots }), row('lid', 'Copper lid', 'TWICE', { lots }), row('jug', 'Clay jug', 'TWICE', { lots })],
    batch: [...held.batch ?? [], { id: 'old', row: 'pan', code: 'OLD', came: '2026-10-01', by: 'me', at: BY }],
    trip: [...held.trip ?? [], { id: 'came', row: 'pan', batch: 'old', do: 'in', n: 10, on: '2026-10-01', at: BY, by: 'me' }],
  })
}
const say = (box: Box, input: unknown = {}) => act(box, 'scout', 'slip', input), left = (box: Box) => [hereIn(box, 'pan', ''), hereIn(box, 'pan', 'front')]
const WASTE = { do: 'out', for: 'waste', lines: [{ what: 'P1', count: 2 }, { what: 'row/pan', count: 1 }] }

describe('slips for agents', () => {
  it('alone, says which stores there are and which slips are not finished', () => {
    const box = open(); expect(say(box).text).toContain('Stores: Back room (the main one), Front'); expect(say(box).text).toContain('No slip waits for anything.')
    say(box, WASTE); expect(say(box).text).toMatch(/Not finished, 1:\nOUT000001, goes out, waste, Back room, 1 product/)
  })
  it('writes one at once, by code or address, and nothing moves', () => {
    const box = open(), told = say(box, WASTE); expect(told.wrong, told.text).toBeFalsy()
    expect(box.all('slip')).toMatchObject([{ do: 'out', why: 'waste', state: 'draft', store: '', by: 'scout', lines: [{ row: 'pan', words: 'Copper pan', n: 3 }] }]); expect(left(box)).toEqual([10, 0])
  })
  it('doing it waits for a person; with a yes the goods go', () => {
    const box = open(); say(box, WASTE); const id = box.all('slip')[0]!.id, asked = say(box, { slip: `slip/${id}`, state: 'go' })
    expect(asked.wrong, asked.text).toBeFalsy(); expect(box.one('slip', id)!.state).toBe('draft'); expect(left(box)).toEqual([10, 0])
    const deed = box.all('deed').at(-1)!; expect(deed.state).toBe('asks'); expect(agree(box, deed)).toBe('done'); expect(box.one('slip', id)!.state).toBe('done'); expect(left(box)).toEqual([7, 0])
  })
  it('carries to another store, and calls its own draft off without asking', () => {
    const box = open(), told = say(box, { do: 'carry', to: 'front', lines: [{ what: 'Copper pan', count: 4 }] }); expect(told.wrong, told.text).toBeFalsy(); expect(box.all('slip')[0]).toMatchObject({ do: 'carry', store: '', to: 'front', state: 'draft' })
    expect(say(box, { slip: 'MOV000001', state: 'off' }).text).toContain('called off'); expect(box.all('slip')[0]!.state).toBe('off'); expect(box.all('deed').every((one) => one.state === 'done')).toBe(true)
  })
  it('a count says what should have been there; its draft can be changed and read', () => {
    const box = open(); say(box, { do: 'count', lines: [{ what: 'P1', count: 9 }] }); const id = box.all('slip')[0]!.id
    say(box, { slip: `slip/${id}`, lines: [{ what: 'P1', count: 8 }], note: 'Top shelf' }); expect(box.all('slip')).toHaveLength(1); expect(box.one('slip', id)).toMatchObject({ do: 'count', note: 'Top shelf', lines: [{ n: 8, was: 10 }] })
    const read = act(box, 'scout', 'open', { what: `slip/${id}` }); expect(read.text).toContain('Copper pan: 8, should have been 10'); expect(read.text).toContain('Top shelf')
  })
  it('says why it cannot be, and writes nothing then', () => {
    const box = open(), no = (input: unknown, words: string | RegExp) => { const told = say(box, input); expect(told.wrong, told.text).toBe(true); expect(told.text).toMatch(words) }
    no({ do: 'out', lines: [{ what: 'P1', count: 11 }] }, 'only 10 can go'); no({ do: 'out', for: 'back', lines: [{ what: 'P1', count: 1 }] }, 'the supplier'); no({ do: 'carry', to: 'Back room', lines: [{ what: 'P1', count: 1 }] }, 'another store')
    no({ do: 'out', lines: [{ what: 'TWICE', count: 1 }] }, /Copper lid \(row\/lid\), Clay jug|Clay jug \(row\/jug\), Copper lid/); no({ do: 'out', store: 'Attic', lines: [{ what: 'P1', count: 1 }] }, 'Back room, Front'); no({ do: 'out', lines: [] }, 'at least one product'); no({ state: 'go' }, 'Say which slip')
    expect(box.all('slip')).toHaveLength(0)
  })
})
