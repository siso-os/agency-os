// origin: siso build. A talk that is settled: what people took on is found, one yes does it, what is left out is not done, and it can all be
// taken back.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Message } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { sample } from '../workspace/src/sample.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { readTalks, tookIn } from '../workspace/src/talk/pretend.ts'
import { foundIn, readerFor, settle, settling, undoAll, yesTo } from '../workspace/src/talk/settle.ts'
import { giveJob } from '../workspace/src/agents/jobs.ts'

beforeAll(async () => { await bringAsks() })

const open = () => { const box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; return box }
const said = (by: string, words: string, at = Date.parse('2027-03-02T10:00:00Z')): Message => ({ id: words, room: 'work', by, at, words, marks: {} })
const took = (box: Box, by: string, words: string) => tookIn(box, [said(by, words)]).map(({ read }) => [read.title, read.who, read.day])

describe('what a talk came to', () => {
  it('one yes does all that is left in, and one press takes it back', () => {
    const box = open(), job = settling(box.all('job'), 'm-visits')!, deeds = foundIn(box.all('deed'), job.id); expect(deeds).toHaveLength(3)
    expect(yesTo(box, deeds, new Set(['d-app-day']))).toBe(0); expect(box.one('row', 'fieldapp')!.values.state).toBe('doing'); expect(box.one('row', 't-phones')).toMatchObject({ values: { name: 'Bring both phones to Leo', who: ['linh'] } }); expect(box.one('day', 'd-app')).toBeUndefined()
    const now = foundIn(box.all('deed'), job.id); expect(now.map((one) => one.state)).toEqual(['done', 'no', 'done']); expect(undoAll(box, now)).toBe(0); expect(box.one('row', 'fieldapp')!.values.state).toBe('stuck'); expect(box.one('row', 't-phones')).toBeUndefined()
  })
  it('stands on Home once, not once for every line, and is answered there too', () => {
    const box = open(), asks = modulesFor('en').flatMap((one) => one.asks?.(box) ?? []), mine = asks.filter((one) => one.id === 'j-visits' || one.id.startsWith('d-app')); expect(mine.map((one) => one.id)).toEqual(['j-visits']); expect(mine[0]!.href).toBe('#/talk/work/m-visits')
    void mine[0]!.yes!.run(); expect(box.one('day', 'd-app')!.title).toBe('Find the two lost visits')
  })
  it('an agent of yours finds the job, what it does while on it is in the list, and nobody reads a closed room for it', () => {
    const box = open(), room = box.one('room', 'care')!, agent = readerFor(box, room)!, job = settle(box, room, box.one('message', 'm-aldgate')!)!; expect(agent.id).toBe('scout'); expect(settling(box.all('job'), 'm-aldgate')!.id).toBe(job.id)
    expect(act(box, 'scout', 'look', {}).text).toContain(job.id); const told = act(box, 'scout', 'open', { what: `job/${job.id}` }).text; expect(told).toContain('message/m-aldgate')
    // It has another job going, so it says which one it writes for: without that, nothing is written.
    expect(act(box, 'scout', 'report', { job: `job/${job.id}`, words: 'Reading it.' }).wrong).toBeUndefined(); const rows = { table: 'Tasks', rows: [{ values: { Task: 'Write to Aldgate' } }], why: 'Priya said so.' }
    expect(act(box, 'scout', 'put_rows', rows).wrong).toBe(true); expect(foundIn(box.all('deed'), job.id)).toHaveLength(0)
    const put = act(box, 'scout', 'put_rows', rows, undefined, undefined, { job: job.id, lease: box.one('job', job.id)!.held?.turn }); expect(put.wrong, put.text).toBeUndefined(); expect(foundIn(box.all('deed'), job.id)).toHaveLength(1)
    expect(readerFor(box, { ...room, people: ['ines', 'hana'], closed: true })).toBeUndefined(); expect(readerFor(box, { ...room, people: ['ines', 'hana'] })).toBeDefined()
  })
})
describe('read without a model', () => {
  it('finds what somebody took on, what was asked of somebody, and the day', () => {
    const box = open()
    expect(took(box, 'priya', 'I will write to Aldgate today.')).toEqual([['Write to Aldgate', ['priya'], '2027-03-02']]); expect(took(box, 'hana', 'And I’ll put it in the handbook by Friday, so that we know.')).toEqual([['Put it in the handbook', ['hana'], '2027-03-05']])
    expect(took(box, 'ines', '@[person:leo] can you call the baker tomorrow?')).toEqual([['Call the baker', ['leo'], '2027-03-03']]); expect(took(box, 'ines', 'Tôi sẽ gọi cho Lan ngày mai')).toEqual([['Gọi cho Lan', ['ines'], '2027-03-03']])
    for (const plain of ['It was finished on Tuesday.', 'Good. Who tells them about the new prices?', 'They never call to say thank you.', 'Both phones did it.', '@[person:leo] did you see this?']) expect(took(box, 'ines', plain)).toEqual([])
  })
  it('works through a talk nobody has read, and says what is open when nothing was decided', async () => {
    vi.useFakeTimers()
    try {
      const box = open(), stop = readTalks(box), job = settle(box, box.one('room', 'care')!, box.one('message', 'm-aldgate')!)!; await vi.advanceTimersByTimeAsync(1_000); expect(box.one('job', job.id)!.state).toBe('running'); await vi.advanceTimersByTimeAsync(5_000)
      const deeds = foundIn(box.all('deed'), job.id); expect(box.one('job', job.id)!.state).toBe('done'); expect(deeds.map((one) => one.state)).toEqual(['asks', 'asks']); yesTo(box, deeds, new Set()); expect(box.all('row').filter((one) => ['Write to Aldgate', 'Put it in the handbook'].includes(String(one.values.name)))).toHaveLength(2)
      box.put('message', { ...said('ines', 'Where do we park?'), id: 'm-park', room: 'work' }); const none = settle(box, box.one('room', 'work')!, box.one('message', 'm-park')!)!; await vi.advanceTimersByTimeAsync(6_000); expect(box.one('job', none.id)).toMatchObject({ state: 'done' }); expect(box.one('job', none.id)!.lines.at(-1)!.words).toBe('Nobody has taken anything on yet. Still open: “Where do we park?”')
      const other = giveJob(box, 'scout', 'Something else', { of: 'room', id: 'work' }); await vi.advanceTimersByTimeAsync(6_000); expect(box.one('job', other.id)!.state).toBe('waiting'); stop()
    } finally { vi.useRealTimers() }
  })
})
