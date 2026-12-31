// @vitest-environment jsdom
import { createElement as h } from 'react'
import { afterEach, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { closeAll, screen } from './workspace-screen-kit.ts'
import { Lines } from '../workspace/src/bank/rec-lines.tsx'
import { Odds } from '../workspace/src/bank/rec-odds.tsx'
import { Table, useTable } from '../workspace/src/bank/rec-table.tsx'
import { numbersIn } from '../workspace/src/base/phones.ts'
import { ACCOUNTS_VN } from '../workspace/src/books/accounts-vn.ts'

afterEach(closeAll)
it('distinguishes missing statements, empty sales and a month without exceptions', async () => {
  const box = new Box(memorySource(), bare())
  const lines = await screen(box, Lines, 'bank')
  expect(lines.text()).toContain('No statement')
  const odds = await screen(box, Odds, 'bank')
  expect(odds.text()).toContain('No exceptions')
  expect(odds.host.querySelector('input[type=month]')).toBeTruthy()
  const papers = await screen(box, () => h(Table, { of: useTable() }), 'bank')
  expect(papers.text()).toContain('Nothing was sold')
})
it('preserves dialling punctuation and splits two adjacent UK drama numbers', () => {
  expect(numbersIn('0207946000102079460002', '44', 10)).toEqual(['02079460001', '02079460002'])
  expect(numbersIn('+1 202 555 0101 / +1 202 555 0102')).toEqual(['+1 202 555 0101', '+1 202 555 0102'])
})
it('keeps existing journal account numbers stable', () => {
  expect(['more', 'till', 'parted', 'lost'].map(key => ACCOUNTS_VN[key]![0])).toEqual(['7118', '7111', '7112', '6328'])
})
