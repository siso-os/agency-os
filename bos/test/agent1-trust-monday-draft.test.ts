import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { asksFor } from '../workspace/src/asks.ts'
import { queueOf } from '../workspace/src/yes/queue.ts'
import { first } from '../workspace/src/first.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { freeQuiet } from '../workspace/src/agents/hold.ts'
import { CLEAN, offered, recordOf, stepBacks, trustTelemetry } from '../workspace/src/agents/trust.ts'
import { agree, deedWaits, refuse } from '../workspace/src/hands/answer.ts'
import { HOLD, holdOf } from '../workspace/src/server/keep.ts'
import { mustGo } from '../workspace/src/server/hold.ts'

const monday = Date.UTC(2026, 11, 28, 9), id = 'monday-client-status-draft'
function workspace() {
  const start = first()
  start.house![0]!.zone = 'UTC'
  start.person!.find(one => one.id === id)!.trust = { on: 1 }
  start.row = [{ id: 'client', table: 'tasks', order: 1, values: {}, at: 1, made: 1, by: 'me' }]
  start.thread = [{ id: 'case', who: { name: 'Example' }, wire: 'pretend', row: 'client', state: 'open', at: 1, made: 1, read: {} }]
  return new Box(memorySource(), start)
}
it('the server tick queues once per local Monday and only the owner can approve an internal note', () => {
  const box = workspace()
  freeQuiet(box, monday - 86400000)
  expect(box.all('deed')).toHaveLength(0)
  freeQuiet(box, monday)
  freeQuiet(box, monday + 1)
  expect(box.all('deed')).toHaveLength(1)
  const deed = box.all('deed')[0]!
  expect(deed).toMatchObject({ tool: id, state: 'asks', to: 'owner', why: '#/inbox/case #/tables/tasks/row/client' })
  expect(deedWaits(box, deed)).toEqual(['me'])
  const asks = asksFor('en').agents(box).map(ask => ({ ...ask, of: 'agents' }))
  expect(queueOf(box, asks, 'en', monday).mine.map(item => item.id)).toEqual([deed.id])
  expect(deed.told).toContain('awaiting our reply')
  expect(box.all('turn')).toHaveLength(0)
  expect(agree(box, deed)).toBe('done')
  expect(box.all('turn').map(one => one.way)).toEqual(['note'])
  expect(recordOf(box, box.one('person', id)!, 'talk').clean).toBe(1)
  freeQuiet(box, monday + 7 * 86400000)
  expect(box.all('deed')).toHaveLength(2)
})
function reviews(edited: boolean) {
  const box = workspace()
  freeQuiet(box, monday)
  const draft = box.all('deed')[0]!, agent = box.one('person', id)!
  for (let n = 1; n <= 20; n++) {
    box.put('deed', { ...draft, id: 'review-' + n, at: monday + n, state: 'done', said: { by: 'me', at: monday + n },
      changes: draft.changes.map(change => ({ ...change, by: edited ? 'me' : id })) })
    if (n < 20) expect(offered(box, agent, 'talk')).toBeUndefined()
  }
  return { box, agent, draft }
}
it('twenty edited approvals never graduate', () => {
  const { box, agent } = reviews(true)
  expect(recordOf(box, agent, 'talk').clean).toBe(0)
  expect(offered(box, agent, 'talk')).toBeUndefined()
})
it('offers a step at 20 unchanged approvals, isolates capabilities and steps back on one no', () => {
  const { box, agent, draft } = reviews(false)
  expect(CLEAN).toBe(20)
  expect(trustTelemetry(box, agent)).toContainEqual({ capability: 'talk', clean: 20, threshold: 20, step: 'asks', offered: 'alone', incident: null })
  expect(recordOf(box, agent, 'customers').clean).toBe(0)
  refuse(box, draft)
  box.patch('deed', draft.id, { said: { by: 'me', at: monday + 50 } })
  expect(stepBacks(box, monday + 100)).toBe(1)
  expect(box.one('person', id)!.may!.talk).toBe('owner')
})
it('a real pause file blocks transport even after graduation and the next draft still needs review', () => {
  const { box, agent } = reviews(false)
  expect(offered(box, agent, 'talk')).toBe('alone')
  box.patch('person', id, { may: { ...agent.may, talk: 'alone' } })
  const dir = mkdtempSync(join(tmpdir(), 'agency-hold-'))
  try {
    const holds = holdOf(dir, dir, '')
    expect(holds()).toBeNull()
    writeFileSync(join(dir, HOLD), '{')
    expect(() => mustGo(holds)).toThrow(/OUTBOUND_PAUSED.json/)
    freeQuiet(box, monday + 7 * 86400000)
    expect(box.all('deed').filter(one => one.state === 'asks')).toHaveLength(2)
    expect(box.all('turn')).toHaveLength(0)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

it('uses the local Monday boundary and respects disabled agents', () => {
  const box = workspace()
  box.patch('house', 'house', { zone: 'Pacific/Honolulu' })
  freeQuiet(box, monday)
  expect(box.all('deed')).toHaveLength(0)
  box.patch('person', id, { off: true })
  freeQuiet(box, monday + 3600000)
  expect(box.all('deed')).toHaveLength(0)
  box.patch('person', id, { off: false })
  freeQuiet(box, monday + 3600000)
  expect(box.all('deed')).toHaveLength(1)
})
it('neither self-execution nor an edit in the middle counts toward a streak', () => {
  const { box, agent } = reviews(false)
  box.patch('deed', 'review-10', { said: undefined })
  expect(recordOf(box, agent, 'talk').clean).toBe(10)
  const change = box.one('deed', 'review-16')!.changes[0]!
  box.patch('deed', 'review-16', { changes: [{ ...change, by: 'me' }] })
  expect(recordOf(box, agent, 'talk').clean).toBe(4)
})
