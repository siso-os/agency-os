import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { giveJob } from '../workspace/src/agents/jobs.ts'
import { setStep, overSum } from '../workspace/src/agents/trust.ts'

it('preserves explicit zero job and approval limits', () => {
  const box = new Box(memorySource(), bare({})), bot = box.put('person', { ...box.all('person')[0]!, agent: true, access: 'member', id: 'bot' })
  expect.soft(giveJob(box, bot.id, 'Read', undefined, { most: 0 }).most).toBe(0)
  expect(giveJob(box, bot.id, 'Other').most).toBeUndefined()
  setStep(box, bot, 'money', 'asks', 0)
  expect(overSum(box.one('person', bot.id)!, ['money'], 1)).toBe(true)
  expect(overSum(box.one('person', bot.id)!, ['money'], 0)).toBe(false)
})
