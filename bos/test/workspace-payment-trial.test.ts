import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import type { Payment } from '../workspace/src/base/model.ts'
import { balance, paymentTrouble, readableBook } from '../workspace/src/order-rules/book.ts'
import { raise } from '../workspace/src/server/steps.ts'
import { sqlKeep, TABLES, type Written } from '../workspace/src/server/sql.ts'
import { write } from '../workspace/src/server/foundation.ts'

const pay = (id: string, patch: Partial<Payment> = {}): Payment => ({ id, dir: 'in', for: 'part', way: 'cash', amount: 1250, currency: 'VND', order: 'sale', by: 'owner', at: 1, ...patch })
function open() {
  const db = new DatabaseSync(':memory:')
  db.exec(TABLES)
  raise((sql, ...args) => db.prepare(sql).all(...args))
  const keep = sqlKeep({ run: (sql, ...args) => db.prepare(sql).all(...args), whole(work) {
    db.exec('BEGIN')
    try { work(); db.exec('COMMIT') } catch (error) { db.exec('ROLLBACK'); throw error }
  }, close: () => db.close() })
  const line = (p: Payment, n: number): Written => ({ of: 'payment', by: p.by, id: 'step'+n, item: p.id, n, at: 1, whole: p, now: p, was: null })
  return { keep, line }
}

it('refuses the whole change before side effects, including a reversal with unequal sides', async () => {
  const { keep, line } = open()
  try {
    let saved = false
    for (const bad of [{ amount: 10.5 }, { amount: 0 }, { way: 'card', given: 1300 }, { round: -1251 }, { round: 50, given: 1250 }, { dir: 'back', turns: 'p', amount: 1249 }] as const) {
      await expect(write(keep, [line(pay('p'), 1), line(pay('q', bad), 2)], () => { saved = true })).rejects.toThrow(/q/)
      expect((await keep.all()).at).toBe(0)
    }
    expect(saved).toBe(false)
  } finally { await keep.close() }
})

it('accepts deposits, part refunds, exact reversals, change, both rounding directions and separate currencies', async () => {
  const { keep, line } = open()
  try {
    const payments = [pay('p', { for: 'deposit', round: -250, given: 2000 }), pay('q', { round: 250 }), pay('r', { dir: 'back', amount: 500 }), pay('s', { turns: 'q', dir: 'back', round: 250 }), pay('t', { currency: 'EUR', way: 'card', order: 'other' })]
    await write(keep, payments.map((p, i) => line(p, i+1)))
    expect(paymentTrouble((await keep.all()).held.payment!)).toEqual([])
  } finally { await keep.close() }
})

it('keeps imported exceptions visible by exact row without blocking the next sale', async () => {
  const { keep, line } = open()
  try {
    const start = { ...line(pay('house'), 1), of: 'house', whole: { id: 'house' } } as Written
    await write(keep, [start, line(pay('old', { amount: 0 }), 2), line(pay('reversal', { dir: 'back', turns: 'missing' }), 3)])
    await write(keep, [line(pay('today'), 4)])
    const history = (await keep.all()).held.payment!
    const trouble = paymentTrouble(history)
    expect(balance(readableBook(history, 'VND'), 'cash')).toBe(0)
    expect(trouble.map(row => row.en)).toEqual([expect.stringContaining('payment/old'), expect.stringContaining('payment/reversal')])
    expect(trouble[1]!.vi).toContain('payment/missing')
  } finally { await keep.close() }
})

it('cannot reverse a payment twice or change its amount after a reversal', async () => {
  const { keep, line } = open()
  try {
    const original = line(pay('p'), 1), reversal = line(pay('r', { turns: 'p', dir: 'back' }), 2)
    const duplicate = line(pay('duplicate', { turns: 'p', dir: 'back' }), 3)
    await expect(write(keep, [original, reversal, duplicate])).rejects.toThrow(/duplicate/)
    await write(keep, [original, reversal])
    await expect(write(keep, [duplicate])).rejects.toThrow(/duplicate/)
    await expect(write(keep, [line(pay('p', { amount: 900 }), 3)])).rejects.toThrow(/payment\/r/)
    expect((await keep.all()).at).toBe(2)
  } finally { await keep.close() }
})
