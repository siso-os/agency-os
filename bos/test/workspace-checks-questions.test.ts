import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { configureRegion } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { checkQuestions } from '../workspace/src/checks/questions.ts'
import { stepsOf } from '../workspace/src/checks/ready.ts'
import { answerStep, finish, makeList, roundAt, today } from '../workspace/src/checks/rounds.ts'
import { speak } from '../workspace/src/hands/mcp.ts'

beforeEach(() => {
  configureRegion({ timeZone: 'Asia/Ho_Chi_Minh' })
  vi.useFakeTimers({ now: new Date('2026-12-23T18:30Z') })
})
afterEach(() => { vi.useRealTimers() })

function workspace() {
  const box = new Box(memorySource(), bare())
  box.put('person', { ...box.one('person', box.me)!, id: 'helper', access: 'member', agent: true })
  return box
}
function ask(box: Box) {
  const { body } = speak({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open', arguments: { what: 'checks' } } }, box, 'helper')
  return (body as { result: { content: { text: string }[] } }).result.content[0]!.text
}
it('gives a first step without treating an absent measurement as zero', () => {
  const box = workspace()
  expect(checkQuestions(box, 'en')).toMatchObject([{ evidence: 'Not enough data', href: '#/checks/new' }])
  expect(ask(box)).toContain('Not enough data')
  const blank = makeList(box, { name: 'New routine' })
  expect(checkQuestions(box, 'en')).toMatchObject([{ id: 'empty', evidence: 'New routine · Not enough data' }])
  box.patch('list', blank.id, { bin: 1 })
  const list = makeList(box, { name: 'Start', steps: stepsOf('Reading [0..5]\nOptional [1..2] ~'), who: ['me'] })
  expect(checkQuestions(box, 'en')).toMatchObject([{ id: 'missing', evidence: 'Start · Reading · Not enough data' }])
  expect(checkQuestions(box, 'vi')[0]?.evidence).toContain('Chưa đủ dữ liệu')
  answerStep(box, roundAt(box, list, today(), box.me), 's0', 0)
  expect(checkQuestions(box, 'en')).toEqual([])
})
it('shows the same three actions through open, using local dates and the original limits, then clears resolved items', () => {
  const box = workspace()
  const list = makeList(box, { id: 'start', name: 'Start', steps: stepsOf('Reading [0..5 °C]'), time: '01:00' })
  const round = () => roundAt(box, list, today(), box.me)
  answerStep(box, round(), 's0', 8)
  box.patch('list', list.id, { steps: stepsOf('Other [0..10]') })
  for (const id of ['first', 'second']) makeList(box, { id, name: id, steps: stepsOf('Check doors') })
  const result = checkQuestions(box, 'en')
  expect(result).toMatchObject([
    { id: 'reading', evidence: 'Start · Reading · 8 °C · expected ≤ 5 °C', href: '#/checks/start/2026-12-24' },
    { id: 'late', evidence: 'Start · due by 01:00 · 1 step left' },
    { id: 'shared', href: '#/checks/first' },
  ])
  const text = ask(box)
  for (const q of result) for (const word of [q.title, q.evidence, q.next, q.href]) expect(text).toContain(word)
  answerStep(box, round(), 's0', 8, 'Checked')
  expect(checkQuestions(box, 'en')[0]?.evidence).toContain('awaiting sign-off')
  finish(box, round())
  expect(checkQuestions(box, 'en').map(q => q.id)).toEqual(['shared'])
})
it('keeps private lists out of agent results and respects the switch, bin and schedule', () => {
  const box = workspace()
  makeList(box, { name: 'Restricted', only: [box.me], steps: stepsOf('Count [1..4]') })
  makeList(box, { name: 'Tomorrow', time: '01:00', start: '2026-12-25', steps: stepsOf('Later') })
  makeList(box, { name: 'Removed', time: '01:00', bin: 1, steps: stepsOf('Gone') })
  expect(checkQuestions(box, 'en')[0]?.evidence).toContain('Restricted')
  expect(ask(box)).toBe('No checklist questions for today.')
  box.patch('house', 'house', { places: ['-checks'] })
  expect(ask(box)).toContain('switched off')
})
it('looks at each named person, even when the owner is not doing the round', () => {
  const box = workspace()
  box.put('person', { ...box.one('person', box.me)!, id: 'other', name: 'Colleague' })
  makeList(box, { id: 'each', name: 'Shift', time: '01:00', each: true, who: ['other'], steps: stepsOf('Check doors') })
  expect(checkQuestions(box, 'en')).toMatchObject([{ id: 'late', href: '#/checks/each/2026-12-24.other', evidence: 'Shift · Colleague · due by 01:00 · 1 step left' }])
})
