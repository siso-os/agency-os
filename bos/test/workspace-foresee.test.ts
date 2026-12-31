import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { foresee, setsUp, wouldMake } from '../workspace/src/hands/foresee.ts'
import { countsOf, deedSays } from '../workspace/src/hands/told.ts'
import { readable } from '../workspace/src/hands/tools.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { say } from '../workspace/src/fields/values.ts'

const penny = { id: 'penny', name: 'Penny', role: 'Sets things up', team: '', email: '', agent: true, may: { setup: 'asks' } } as Person
const open = () => { const held = bare({ name: 'New' }), box = new Box(memorySource(), { ...held, person: [...held.person!, penny] }); return box }
const CLINIC = {
  business: { name: 'Paw & Tail', look: 'brass', icon: 'PawPrint' },
  tables: [{ name: 'Animals', one: 'Animal', fields: [{ name: 'Name' }, { name: 'State', choices: ['Waiting', 'Seen'] }], rows: [{ Name: 'Rex', State: 'Waiting' }] }, { name: 'Owners', one: 'Owner', fields: [{ name: 'Name' }] }],
  rooms: [{ name: 'Front desk' }], checklists: [{ name: 'Close up', steps: 'Lights off' }],
}
const asked = () => { const box = open(), told = act(box, 'penny', 'set_up', CLINIC); return { box, deed: box.one('deed', told.deed)! } }

describe('a business seen before anybody says yes to it', () => {
  it('stands there whole, while here nothing has changed', () => {
    const { box, deed } = asked(), would = foresee(box, deed), animals = would.all('table').find((one) => one.name === 'Animals')!
    expect(deed.state).toBe('asks'); expect(would.one('house', 'house')).toMatchObject({ name: 'Paw & Tail', look: 'brass' }); expect(would.all('row').some((one) => one.table === animals.id)).toBe(true)
    expect(box.one('table', animals.id)).toBeUndefined(); expect(box.one('house', 'house')!.name).toBe('New'); expect(foresee(box, deed)).toBe(would)
  })
  it('what somebody does in there goes nowhere', () => {
    const { box, deed } = asked(), would = foresee(box, deed), row = would.all('row').find((one) => would.one('table', one.table)?.name === 'Animals')!, held = JSON.stringify(deed.changes)
    would.drop('row', row.id); expect(would.one('row', row.id)).toBeUndefined(); expect(JSON.stringify(box.one('deed', deed.id)!.changes)).toBe(held)
    expect(agree(box, deed)).toBe('done'); expect(box.one('row', row.id)).toBeDefined()
  })
  it('an address of a table that is asked for leads to who asks, and after the yes to the table', () => {
    const { box, deed } = asked(), id = deed.changes.find((one) => one.of === 'table')!.item
    expect(wouldMake(box, 'table', id)?.id).toBe(deed.id); expect(wouldMake(box, 'table', 'nothing')).toBeUndefined(); expect(wouldMake(box, 'table', undefined)).toBeUndefined()
    agree(box, deed); expect(wouldMake(box, 'table', id)).toBeUndefined(); expect(box.one('table', id)).toBeDefined()
  })
  it('is told by its name, not by how many things it is', () => {
    const { box, deed } = asked(); expect(deedSays(box, deed, 'en')).toBe('Set up Paw & Tail'); expect(deedSays(box, deed, 'vi')).toBe('Thiết lập Paw & Tail')
    expect(countsOf(deed.changes, 'en')).toEqual(['2 tables', '1 room', '1 checklist', '1 row']); agree(box, deed); expect(deedSays(box, box.one('deed', deed.id)!, 'en')).toBe('Has set up Paw & Tail')
  })
  it('a part of a business goes by the name the agent gave it', () => {
    const box = open(), told = act(box, 'penny', 'set_up', { called: 'Hire desk', tables: CLINIC.tables }), deed = box.one('deed', told.deed)!
    expect(deedSays(box, deed, 'en')).toBe('Set up Hire desk'); expect(told.wrong).toBeUndefined()
  })
  it('the made-up company has one waiting, and every table and row of it is sound', () => {
    const held = sample({}), box = new Box(memorySource(), held), deed = box.all('deed').find((one) => one.called)!, would = foresee(box, deed), tables = deed.changes.filter((one) => one.of === 'table').map((one) => would.one('table', one.item)!)
    expect(deed.state).toBe('asks'); expect(tables).toHaveLength(3)
    for (const table of tables) for (const row of would.all('row').filter((one) => one.table === table.id)) for (const field of table.fields) { const value = row.values[field.id]; if (field.type === 'choice') expect(field.options!.map((one) => one.id)).toContain(value); if (field.type === 'link') for (const id of value as string[]) expect(would.one('row', id), `${row.id} ${field.name}`).toBeDefined() }
    const hires = would.one('table', 'h-out')!; expect(say(would, hires, would.one('row', 'o-1')!, hires.fields.find((one) => one.id === 'owed')!)).toContain('720')
    box.me = 'ines'; expect(agree(box, deed)).toBe('done'); expect(box.all('table').some((one) => one.name === 'Hires')).toBe(true)
  })
  it('without a name it says what it makes, and one more table is still one table', () => {
    const box = open(), two = act(box, 'penny', 'set_up', { tables: CLINIC.tables }), one = act(box, 'penny', 'set_up', { tables: [{ name: 'Rooms', fields: [{ name: 'Name' }] }] })
    expect(deedSays(box, box.one('deed', two.deed)!, 'en')).toBe('Set up 2 tables and 1 row'); expect(setsUp(box.one('deed', one.deed)!.changes)).toBe(false)
  })
})
describe('what an agent writes for people', () => {
  it('holds no address of ours: a thing is called by its name, and what only pointed there goes', () => {
    const { box, deed } = asked()
    expect(readable(box, `Say yes to it (deed/${deed.id}) first.`)).toBe('Say yes to it first.'); expect(readable(box, `Say yes to deed/${deed.id}.`)).toBe('Say yes to “Set up Paw & Tail”.')
    expect(readable(box, 'Name and/or phone (yes/no), row/none, https://a.b/row/1')).toBe('Name and/or phone (yes/no), row/none, https://a.b/row/1')
  })
})
