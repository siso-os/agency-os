import { READS } from './reads.ts'
import { expect, it } from 'vitest'
import type { Box } from '../base/box.ts'
import type { Held, Kind, Odd } from '../base/model.ts'
import { answerClose, askClose } from './closing.ts'
import { wrongBook } from './gate.ts'
import { piecesOf } from './statement.ts'

const month = '2026-11', today = '2026-12-05'
const odd: Odd = { id: 'x', day: '2026-11-15', on: { of: 'bill', id: 'b' }, cents: 1, currency: 'USD', why: 'Missing slip', by: 'a', at: 1 }
function books(data: Held) {
  const box = { me: 'a', all: (of: Kind) => data[of] ?? [],
    one: (of: Kind, id: string) => data[of]?.find(row => row.id === id),
    put: (of: 'closing', row: NonNullable<Held['closing']>[number]) => { data[of] = [row]; return row } } as unknown as Box
  const ask = () => askClose(box, piecesOf(box), month, today)
  const agree = () => { box.me = 'b'; return answerClose(box, piecesOf(box), month, true) }
  const gate = (yes: boolean) => {
    const asked = booksRequest()
    return wrongBook(box, [{ id: '1', by: yes ? 'b' : 'a', at: 1, of: 'closing', item: month, was: yes ? asked : null,
      now: yes ? { ...asked, state: 'closed', steps: [...asked.steps, { to: 'closed', by: 'b', at: 1, print: asked.print }] } : asked }], today)
  }
  return { ask, agree, gate, box }
}
function booksRequest() {
  const request = books({}).ask()
  if (typeof request === 'string') throw Error(request)
  return request
}
it('blocks a request with an unreviewed exception, including a direct write', () => {
  const { ask, gate } = books({ odd: [odd] })
  expect([ask(), gate(false)]).toEqual(['odds', 'odds'])
})
it('checks again at approval and allows review or withdrawal', () => {
  const data: Held = { odd: [{ ...odd, day: today }] }
  const { ask, agree, gate } = books(data)
  expect(ask()).toMatchObject({ state: 'asked' })
  data.odd = [odd]
  expect([agree(), gate(true)]).toEqual(['odds', 'odds'])
  data.odd = [{ ...odd, seen: { by: 'b', at: 2 } }, { ...odd, id: 'y', off: { by: 'a', at: 2 } }]
  expect(agree()).toMatchObject({ state: 'closed' })
})

const account = { id: 'main', name: 'Main', currency: 'USD', opens: { on: '2026-10-01', cents: 0 }, by: 'a', at: 1 }
const line = { account: account.id, id: 'l', on: '2026-10-28', n: 1, cents: 1, statement: 's', words: '', by: 'a', at: 1 }
it('checks earlier unmatched lines even when they net to zero and ignores future lines', () => {
  const data: Held = { account: [account], entry: [line, { ...line, id: 'm', cents: -1 }] }
  const { ask, agree, gate } = books(data)
  expect([ask(), gate(false)]).toEqual(['lines', 'lines'])
  data.entry = [{ ...line, on: today }]
  expect(ask()).toMatchObject({ state: 'asked' })
  data.entry = [line]
  expect([agree(), gate(true)]).toEqual(['lines', 'lines'])
})
it('one cent off in opposite accounts blocks both stages, even without open lines', () => {
  const data: Held = { account: [account, { ...account, id: 'other' }] }
  const { ask, agree, gate } = books(data)
  const statements = data.account!.map((one, i) => ({ id: one.id, account: one.id, format: 'csv' as const, from: '2026-11-01', until: '2026-11-30', closes: { on: '2026-11-30', cents: i ? -1 : 1 }, many: 0, twice: 0, name: '', by: 'a', at: 2 }))
  data.statement = statements
  expect([ask(), gate(false)]).toEqual(['balance', 'balance'])
  data.statement = []
  expect(ask()).toMatchObject({ state: 'asked' })
  data.statement = statements
  expect([agree(), gate(true)]).toEqual(['balance', 'balance'])
})

it('loads the bank evidence for persisted close checks', () => {
  expect(READS).toEqual(expect.arrayContaining(['odd', 'entry', 'statement', 'account', 'payment']))
})
