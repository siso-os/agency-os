import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { askState, scoreOf, surveyOf } from '../workspace/src/customers/how.ts'
import { isTold, toldWords } from '../workspace/src/customers/stage.ts'
import { rests } from '../workspace/src/calls/who.ts'

it('keeps the response deadline inclusive and honours a custom sample size', () => {
  const box = new Box(memorySource(), bare({ survey: { responseDays: 7, minimum: 2 } }))
  const policy = surveyOf(box)
  expect(policy).toEqual({ responseDays: 7, gapDays: 30, minimum: 2 })
  const asked = { at: 1, by: 'me', key: 'example' }
  const end = asked.at + 7 * 86400000
  expect(askState(asked, end, policy.responseDays)).toBe('open')
  expect(askState(asked, end + 1, policy.responseDays)).toBe('shut')
  const responses = [3, 5].map(score => ({ asked: { ...asked, got: 2, score } }))
  expect(scoreOf(responses).share).toBeUndefined()
  expect(scoreOf(responses, policy.minimum).share).toBe(50)
})
it('narrows the menu without invalidating historical stages', () => {
  expect(toldWords('vi', ['talking/back']).map(option => option.value)).toEqual(['talking/back'])
  expect(isTold('talking/see')).toBe(true)
  expect(isTold('no/refused/extra')).toBe(false)
})
it('sets the quiet period after a conversation independently of call priority', () => {
  const calls = [{ id: '1', by: 'me', to: 'example', name: 'Example', at: 1, why: 'pending', how: 'spoke' } as const]
  const now = 3 * 86400000
  expect(rests(calls, 'pending', now)).toBe(false)
  expect(rests(calls, 'pending', now, { pending: 4 })).toBe(true)
})
