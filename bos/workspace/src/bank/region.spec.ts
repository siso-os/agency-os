import { expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Account, Change } from '../base/model.ts'
import { bringIn } from './books.ts'
import { oneStatement, regionalSheet, wrongStatement, type Preview } from './region.ts'
import { readKnock } from './feed.ts'

const data = bare({ currency: 'VND' })
const account: Account = { id: 'm', by: 'me', at: 1, name: 'Main', currency: 'VND' }
const line = { row: 2, day: '2026-01-01', amount: 234n, externalId: '00001', note: 'Test' }
const open = () => new Box(memorySource(data), data)
const inspect = (box: Box, lines: Preview['lines']) => regionalSheet({ lines, errors: [] }, account.currency, 'A', box.all('entry'))
it('one statement with 2,000 entries and a new account fits one write, with no room for unrelated edits', async () => {
  const box = open(), steps: Change[][] = []
  const lines = Array.from({ length: 2000 }, (_, i) => ({ ...line, externalId: String(i), row: i + 2, note: String(i) }))
  const { sheet, errors } = inspect(box, lines)
  expect(errors).toEqual([])
  box.heed(step => steps.push(step))
  box.together(() => bringIn(box, account, sheet, 'test.csv'))
  await box.settled()
  expect(steps).toHaveLength(1)
  const step = steps[0]!
  expect(step).toHaveLength(2002)
  expect(oneStatement(step, 2000)).toBe(true)
  expect(wrongStatement(open(), step)).toBe(false)
  expect(wrongStatement(open(), step.slice(0, -1))).toBe(true)
  expect(oneStatement([...step, step[0]!], 2000)).toBe(false)
  expect(wrongStatement(box, step)).toBe(true)
})
it('refuses changed references and unsafe amounts before saving, and an unchanged retry adds nothing', () => {
  const box = open()
  expect(inspect(box, [{ ...line, amount: 2n ** 53n }]).errors[0]?.reason).toBe('amount')
  expect(box.all('entry')).toHaveLength(0)
  box.together(() => bringIn(box, account, inspect(box, [line]).sheet, 'test.csv'))
  expect(bringIn(box, account, inspect(box, [line]).sheet, 'retry.csv').fresh).toHaveLength(0)
  for (const changed of [{ amount: 30n }, { day: '2026-01-03' }, { note: 'Changed' }])
    expect(inspect(box, [{ ...line, ...changed }]).errors).toEqual([{ row: 2, reason: 'duplicate' }])
  expect(box.all('entry')).toHaveLength(1)
})
it('a configured feed resolves a named gateway and refuses unknown names without changing other feeds', () => {
  const body = (gateway: string) => new TextEncoder().encode(JSON.stringify({ id: 1, accountNumber: '123', transactionDate: '2026-01-01', transferType: 'in', transferAmount: 200, gateway }))
  const bank = { currency: 'VND', binOfGateway: (name: unknown) => name === 'A' ? '123456' : null }
  expect(readKnock('sepay', body('A'), 'VND', true, bank)).toMatchObject({ bankBin: '123456' })
  expect(readKnock('sepay', body('B'), 'VND', true, bank)).toBe('gateway')
  expect(readKnock('sepay', body('B'), 'VND')).toMatchObject({ account: '123' })
})
