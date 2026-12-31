// What a job stands on, what it left behind, and that its own word is not taken for more than that.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Deed, Held, Job, Person, Row } from '../workspace/src/base/model.ts'
import { looked, tell } from '../workspace/src/agents/jobs.ts'
import { changedBy } from '../workspace/src/agents/changed.ts'
import { MOST_READ, canBack, groundsOf, hasOf, jobBack, needOf, readFor, standsOf } from '../workspace/src/agents/proof.ts'
import { bare } from '../workspace/src/bare.ts'

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const ROW = (id: string, state: string, by = 'ann'): Row => ({ id, table: 'jobs', order: 1, values: { name: id, state }, by, at: 1, made: 1 })
const JOB = (id: string, part: Partial<Job> = {}): Job => ({ id, agent: 'scout', title: id, by: 'ann', at: 5, state: 'done', steps: [], lines: [{ id: `${id}-1`, by: 'ann', at: 1, words: id }, { id: `${id}-2`, by: 'scout', at: 2, words: 'It is done.' }], cost: 0, ...part })
const change = (item: string, was: string, now: string): Change => ({ id: `c-${item}-${now}`, of: 'row', item, was: ROW(item, was), now: ROW(item, now), by: 'scout', at: 3 })
const DEED = (id: string, changes: Change[], part: Partial<Deed> = {}): Deed => ({ id, by: 'scout', at: 3, tool: 'put_rows', state: 'done', changes, told: '', ...part })
const open = (part: Held) => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return Box.open(memorySource({ ...held, person: [...held.person!, PERSON('bob'), PERSON('scout', { agent: true, boss: 'ann' })], table: [...held.table!, { id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Table2', order: 9, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'text' }] }], ...part }), () => held) }

describe('done, and done', () => {
  it('its own word is only its own word, until what the work needs is there', async () => {
    const box = await open({ job: [JOB('fix')], row: [ROW('roof', 'done')] }), now = () => box.one('job', 'fix')!; expect(needOf(now())).toBe('thing'); expect(standsOf(box, now())).toBe('says')
    box.put('deed', DEED('d', [change('roof', 'new', 'done')], { job: 'fix' })); expect(standsOf(box, now())).toBe('seen')
    box.patch('deed', 'd', { state: 'back' }); expect(standsOf(box, now())).toBe('says'); box.patch('job', 'fix', { state: 'running' }); expect(standsOf(box, now())).toBeUndefined()
  })
  it('one kind of proof never stands for another, and somebody who looked is enough', async () => {
    const box = await open({ job: [JOB('clip', { needs: 'file' }), JOB('look', { needs: 'person' })], row: [ROW('roof', 'done')], deed: [DEED('d', [change('roof', 'new', 'done')], { job: 'clip' })] }), job = box.one('job', 'clip')!
    expect(hasOf(box, job)).toEqual(['words', 'thing']); expect(standsOf(box, job)).toBe('says'); looked(box, job); expect(standsOf(box, box.one('job', 'clip')!)).toBe('seen')
    tell(box, box.one('job', 'clip')!, 'Once more'); expect(box.one('job', 'clip')!.looked).toBeUndefined(); expect(standsOf(box, box.one('job', 'look')!)).toBe('says')
  })
  it('pointing at somebody else’s work shows nothing', async () => {
    const box = await open({ job: [JOB('a', { made: [{ of: 'row', id: 'roof' }] }), JOB('b', { made: [{ of: 'row', id: 'own' }] })], row: [ROW('roof', 'new'), ROW('own', 'new', 'scout')] })
    expect(standsOf(box, box.one('job', 'a')!)).toBe('says'); expect(standsOf(box, box.one('job', 'b')!)).toBe('seen')
  })
  it('a question is answered with words', async () => { const box = await open({ job: [JOB('What is late?')] }); expect(needOf(box.one('job', 'What is late?')!)).toBe('words'); expect(standsOf(box, box.one('job', 'What is late?')!)).toBe('seen') })
})
describe('who allowed it, and taking it back', () => {
  it('names who asked, every yes, the money somebody let through, and what it did on its own', async () => {
    const box = await open({ job: [JOB('a', { pass: { by: 'bob', at: 4, cents: 500, from: 0 } })], deed: [DEED('d1', [change('roof', 'new', 'done')], { job: 'a', said: { by: 'bob', at: 6 } }), DEED('d2', [change('door', 'new', 'done')], { job: 'a' })] })
    expect(groundsOf(box, box.one('job', 'a')!).map((one) => [one.is, one.who, one.many])).toEqual([['gave', 'ann', undefined], ['money', 'bob', undefined], ['yes', 'bob', undefined], ['alone', undefined, 1]])
  })
  it('leads from a changed thing to the last act that changed it', async () => {
    const box = await open({ job: [JOB('a')], deed: [DEED('d1', [change('roof', 'new', 'half')], { job: 'a' }), DEED('d2', [change('roof', 'half', 'done')], { job: 'a', at: 9 }), DEED('d3', [change('roof', 'done', 'gone')], { at: 12, state: 'no' })] })
    expect(changedBy(box, 'row', 'roof')?.id).toBe('d2'); expect(changedBy(box, 'row', 'door')).toBeUndefined()
  })
  it('takes back all of it, the last first, and leaves what somebody changed since', async () => {
    const box = await open({ job: [JOB('a')], row: [ROW('roof', 'done'), ROW('door', 'painted')], deed: [DEED('d1', [change('roof', 'new', 'half')], { job: 'a' }), DEED('d2', [change('roof', 'half', 'done')], { job: 'a', at: 9 }), DEED('d3', [change('door', 'new', 'done')], { job: 'a', at: 10 })] })
    expect(canBack(box, box.all('deed')).map((one) => one.id)).toContain('d2'); expect(canBack(box, box.all('deed')).map((one) => one.id)).not.toContain('d3')
    expect(jobBack(box, 'a')).toEqual({ back: 2, left: 1 }); expect(box.one('row', 'roof')!.values.state).toBe('new'); expect(box.one('row', 'door')!.values.state).toBe('painted')
  })
  it('keeps what it opened, each once, and not without end', async () => {
    const box = await open({ job: [JOB('a', { state: 'running' })] }), read = (what: string) => readFor(box, box.one('job', 'a')!, what); read('row/roof'); read('row/roof'); expect(box.one('job', 'a')!.read).toEqual(['row/roof'])
    for (let n = 0; n < 60; n += 1) read(`row/${n}`); expect(box.one('job', 'a')!.read!.length).toBe(MOST_READ)
  })
})
