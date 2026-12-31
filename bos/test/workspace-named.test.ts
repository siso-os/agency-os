// origin: siso build. Code that somebody writes on this kit for one business: tables read by the words on the page, money that is not
// a hundred times too much, everything wrong with the first data said at once, and a demo that only opens on the machine it runs on.
import { beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { sample } from '../workspace/src/sample.ts'
import { seatOf } from '../workspace/src/server/server.ts'
import { faultsIn } from '../workspace/src/server/sound.ts'
import { linkedTo, peopleIn, priceIn, putIn, rowsIn, tableNamed, valueIn, wordsIn } from '../workspace/src/tables/named.ts'

beforeAll(() => setLocale('en'))
const HELD = (): Held => ({
  house: [{ ...bare({ currency: 'EUR' }).house![0]!, me: 'ann' }], person: [{ id: 'ann', name: 'Ann Lee', role: '', team: '', email: '', access: 'owner' }, { id: 'bob', name: 'Bob', role: '', team: '', email: '', access: 'member' }, { id: 'bot', name: 'Bot', role: '', team: '', email: '', access: 'member', agent: true }],
  table: [{ id: 't1', name: 'Pets', one: 'Pet', icon: 'Dog', order: 1, views: [], by: 'ann', at: 1, fields: [{ id: 'f1', name: 'Name', type: 'text' }, { id: 'f2', name: 'Owner', type: 'link', table: 't2' } as never, { id: 'f3', name: 'Check-up', type: 'money' }, { id: 'f4', name: 'State', type: 'choice', options: [{ id: 'o1', label: 'Waiting', tone: 'warn' }, { id: 'o2', label: 'With the vet', tone: 'info' }] }, { id: 'f5', name: 'Vet', type: 'person' }, { id: 'f6', name: 'Next', type: 'date' }] },
    { id: 't2', name: 'Owners', one: 'Owner', icon: 'Users', order: 2, views: [], by: 'ann', at: 1, fields: [{ id: 'g1', name: 'Name', type: 'text' }] }],
  row: [{ id: 'r2', table: 't1', order: 2, values: { f1: 'Olive' }, by: 'ann', at: 1, made: 1, bin: 1 }, { id: 'r1', table: 't1', order: 1, values: { f1: 'Pepper', f2: ['k'], f3: 19.5, f4: 'o1', f5: ['ann'], f6: '2027-01-02' }, by: 'ann', at: 1, made: 1 }, { id: 'k', table: 't2', order: 1, values: { g1: 'Kay Moss' }, by: 'ann', at: 1, made: 1 }],
})
const open = () => { const box = new Box({ read: async () => ({}), write: async () => {} }, HELD()); box.me = 'ann'; return box }

describe('a table by the words on the page', () => {
  it('is read and written without the ids under them', () => {
    const box = open(), [pet, ...rest] = rowsIn(box, 'pets'); expect(rest).toEqual([]); expect(wordsIn(box, pet!, 'Name')).toBe('Pepper'); expect(wordsIn(box, pet!, 'State')).toBe('Waiting'); expect(linkedTo(box, pet!, 'Owner')).toMatchObject({ id: 'k' }); expect(peopleIn(box, pet!, 'vet').map((one) => one.name)).toEqual(['Ann Lee']); expect(valueIn(box, pet!, 'Next')).toBe('2027-01-02')
    putIn(box, pet!, 'State', 'With the vet'); expect(box.one('row', 'r1')!.values.f4).toBe('o2'); putIn(box, box.one('row', 'r1')!, 'Name', 'Pepper II'); expect(box.one('row', 'r1')!.values.f1).toBe('Pepper II')
  })
  it('says what there is when a name is none', () => {
    const box = open(), [pet] = rowsIn(box, 'Pets'); expect(() => tableNamed(box, 'Animals')).toThrow('There is no table "Animals". There is: Pets, Owners'); expect(() => wordsIn(box, pet!, 'Colour')).toThrow('Name, Owner, Check-up, State, Vet, Next'); expect(() => putIn(box, pet!, 'State', 'Gone')).toThrow('Waiting, With the vet')
  })
  it('gives a price as an invoice counts it, and an invoice in half cents does not break a page', () => {
    const box = open(), [pet] = rowsIn(box, 'Pets'); expect(priceIn(box, pet!, 'Check-up')).toEqual({ price: 1950, currency: 'EUR' }); expect(billSum({ lines: [{ id: 'l', words: 'x', count: 2, price: 19.5 }], tax: '20' })).toEqual({ net: 40, tax: 8, all: 48 })
  })
})
describe('what a business opens with', () => {
  it('holds as it comes', () => { expect(faultsIn(HELD())).toEqual([]); expect(faultsIn(bare())).toEqual([]); expect(faultsIn(sample())).toEqual([]) })
  it('is told all of its faults at once', () => {
    const held = HELD(), [olive, pepper, kay] = held.row!; held.row = [olive!, { ...pepper!, values: { ...pepper!.values, name: 'Pepper', f2: ['gone'], f3: '19', f4: 'o9', f5: ['zoe'], f6: 'tomorrow' } }, kay!, { ...kay!, table: 't9' }]
    held.bill = [{ id: 'b', way: 'in', number: '7', who: 'Kay', lines: [{ id: 'l', words: 'Check-up', count: 1, price: 19.5 }], tax: '0', currency: 'EUR', sent: '2027-01-01', due: '2027-01-15', state: 'sent', by: 'ann', at: 1 }]; held.person = held.person!.map((one) => ({ ...one, access: 'member' }))
    const said = faultsIn(held).join('\n'); for (const words of ['Two of the kind row have the id k.', 'Row k is in the table t9', 'there is no column with the id name. The ids are f1 (Name)', 'Pets, Pepper, Owner: it leads to the row gone', '19 is not a number', 'o9 is none of its choices: o1, o2', 'nobody has the id zoe', 'not tomorrow', 'a price is whole cents, not 19.5', 'Nobody is an owner']) expect(said).toContain(words)
  })
})
describe('a demo', () => {
  const box = open(), ask = (headers: Record<string, string>, at = 'http://localhost:4600/api/hello') => seatOf(new Request(at, { headers: { host: new URL(at).host, ...headers } }), box)
  it('gives any seat to whoever sits at this machine', () => { expect(ask({})).toBe('ann'); expect(ask({ cookie: 'x=1; seat=bob' })).toBe('bob'); expect(ask({ cookie: 'seat=bot' })).toBe('ann'); expect(ask({ cookie: 'seat=nobody' })).toBe('ann'); expect(ask({}, 'http://127.0.0.1:4600/')).toBe('ann') })
  it('and none to what comes through a tunnel or by another name', () => { for (const headers of [{ 'x-forwarded-for': '198.51.100.1' }, { 'cf-connecting-ip': '198.51.100.1' }, { forwarded: 'for=198.51.100.1' }]) expect(ask(headers as never)).toBeNull(); expect(ask({}, 'https://team.example.com/')).toBeNull(); expect(ask({}, 'http://localhost.evil.example/')).toBeNull() })
})
