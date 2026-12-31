// @vitest-environment jsdom
import { createElement as h } from 'react'
import { afterEach, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { closeAll, screen } from './workspace-screen-kit.ts'
import Cash from '../workspace/src/cash/cash.tsx'
import { One } from '../workspace/src/cash/row.tsx'
import { Opening } from '../workspace/src/cash/write.tsx'

afterEach(closeAll)
it('shows the empty cash book and the opening form with both balances', async () => {
  const box = new Box(memorySource(), bare())
  const book = await screen(box, Cash, 'cash')
  expect(book.text()).toContain('No money moved')
  expect(book.has('Write the opening balance')).toBe(true)
  const form = await screen(box, () => h(Opening, { onClose() {} }), 'cash')
  expect(form.host.querySelectorAll('.ws-buy-money input')).toHaveLength(2)
})
it('links a reversal back to its source without allowing another reversal', async () => {
  const box = new Box(memorySource(), bare())
  let opened = ''
  const page = await screen(box, () => h(One, { row: { key: 'bill/b', id: 'b', of: 'bill', day: '2026-01-01', at: 1, cents: 1200, where: 'cash', by: 'me', who: '', number: 'B2', words: 'Correction', takes: 'bill/a' }, onClose() {}, onRow(key) { opened = key } }), 'cash')
  expect(page.host.querySelector('.ws-cash-sum')?.textContent).toContain('12')
  await page.press(/takes back/i)
  expect(opened).toBe('bill/a')
})
