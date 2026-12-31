// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { closeAll, screen } from './workspace-screen-kit.ts'
import Debts from '../workspace/src/debts/debts.tsx'
import { transferWaitOf } from '../workspace/src/debts/way.ts'

afterEach(closeAll)
it('opens the right empty state for each debt route', async () => {
  const page = await screen(new Box(memorySource(), bare()), Debts, 'debts')
  expect(page.text()).toContain('Nobody owes')
  await page.open('debts', 'way')
  expect(page.text()).toContain('No money is on its way')
  await page.open('debts', 'ages')
  expect(page.text()).toContain('Nothing is owed')
})
it('uses whole days within the stored transfer reminder range', () => {
  const days = (transferWaitDays: number) => transferWaitOf(new Box(memorySource(), bare({ transferWaitDays })))
  expect([0, 1, 1.5, 60, 61].map(days)).toEqual([3, 1, 3, 60, 3])
})
