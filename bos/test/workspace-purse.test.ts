// Money for agents: put aside before a job starts, given back at its end, and never spent twice, also when twenty begin in the same moment.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, House, Job, Person } from '../workspace/src/base/model.ts'
import { answer, giveJob } from '../workspace/src/agents/jobs.ts'
import { costIn, monthAt, overran, paced, purseOf, shortSays, tellSpent, toKeep } from '../workspace/src/agents/purse.ts'
import { mayAnswerJob } from '../workspace/src/hands/answer.ts'
import { bare } from '../workspace/src/bare.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { WITH } from '../workspace/src/server/with.ts'

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const JOB = (id: string, part: Partial<Job> = {}): Job => ({ id, agent: 'scout', title: id, by: 'ann', at: Date.now(), state: 'waiting', steps: [], lines: [{ id: `${id}-1`, by: 'ann', at: 1, words: id }], cost: 0, ...part })
const team = (budget: number | undefined, jobs: Job[], house: Partial<House> = {}): Held => { const held = bare({ name: 'Team', currency: 'USD', ...house, ai: { holds: true, ...house.ai } }, { id: 'ann', name: 'Ann' }); return { ...held, person: [...held.person!, PERSON('bob'), PERSON('scout', { agent: true, boss: 'bob', budget }), PERSON('penny', { agent: true, boss: 'ann' })], job: jobs } }
const open = (held: Held) => Box.open(memorySource(held), () => held)
const NOW = Date.now(), run = (box: Box, id: string, part: Partial<Job> = {}) => { const was = box.one('job', id)!, next = paced(box, was, { ...was, state: 'running', ...part }, NOW); box.put('job', next); return next }

describe('what is put aside', () => {
  it('is what the job may cost at most, and what it did not need is free again at its end', async () => {
    const box = await open(team(1_000, [JOB('a', { most: 600 }), JOB('b', { most: 600 })])), month = monthAt(box, NOW)
    expect(run(box, 'a')).toMatchObject({ state: 'running', kept: 600 }); expect(purseOf(box, 'scout', month)).toMatchObject({ spent: 0, kept: 600, left: 400 })
    const no = run(box, 'b'); expect(no).toMatchObject({ state: 'asks', ask: { money: { of: 'agent', needs: 600, left: 400 } } }); expect(no.kept).toBeUndefined()
    expect(run(box, 'a', { cost: 150 }).kept).toBe(450); run(box, 'a', { cost: 200, state: 'done' })
    expect(purseOf(box, 'scout', month)).toMatchObject({ spent: 200, kept: 0, left: 800 }); expect(run(box, 'b')).toMatchObject({ state: 'running', kept: 600 })
  })
  it('counts for the whole house as well, and nothing is asked where nobody set a limit', async () => {
    const box = await open(team(undefined, [JOB('a', { most: 700 }), JOB('b', { most: 700, agent: 'penny' })], { ai: { most: 1_000 } }))
    expect(run(box, 'a').state).toBe('running'); expect(run(box, 'b').ask?.money).toEqual({ of: 'house', needs: 700, left: 300 })
    const free = await open(team(undefined, [JOB('a'), JOB('b')])); expect(run(free, 'a', { cost: 999_999 })).toMatchObject({ state: 'running', cost: 999_999 }); expect(free.one('job', 'a')!.kept).toBeUndefined()
  })
  it('an agent’s own month is only shown until the house switches it on', async () => {
    const box = await open(team(100, [JOB('a', { cost: 90 }), JOB('b')], { ai: { holds: undefined } })); expect(run(box, 'a', { cost: 900 })).toMatchObject({ state: 'running', cost: 900 }); expect(run(box, 'b').state).toBe('running'); expect(tellSpent(box, NOW)).toBe(0)
    expect(purseOf(box, 'scout', monthAt(box, NOW))).toMatchObject({ most: 100, spent: 900, left: 0 }); box.patch('house', 'house', { ai: { holds: true } }); box.put('job', JOB('c')); expect(run(box, 'c').state).toBe('asks'); expect(tellSpent(box, NOW)).toBe(1)
  })
  it('is, with no word from anybody, the dearest of the last ten, and a tenth of the month the first time', async () => {
    const box = await open(team(1_000, [JOB('a')])), purse = purseOf(box, 'scout', monthAt(box, NOW))!
    expect(toKeep(box, box.one('job', 'a')!, [purse])).toBe(100); for (const [n, cost] of [30, 80, 50].entries()) box.put('job', JOB(`old${n}`, { state: 'done', cost, at: n })); expect(toKeep(box, box.one('job', 'a')!, [purse])).toBe(80)
  })
  it('a cost over the limit is written down whole, and then it has to ask', async () => {
    const box = await open(team(1_000, [JOB('a', { most: 400 })])); run(box, 'a')
    const over = run(box, 'a', { cost: 1_300 }); expect(over).toMatchObject({ cost: 1_300, state: 'asks', ask: { money: { of: 'job' } } }); expect(costIn(box, over, monthAt(box, NOW))).toBe(1_300); expect(overran(over)).toBe(900)
  })
  it('somebody may let it go over, by as much as was asked for and no more', async () => {
    const box = await open(team(500, [JOB('a', { most: 700 })])); run(box, 'a'); const asks = box.one('job', 'a')!
    expect(shortSays(box, asks, asks.ask!.money!)).toMatch(/up to \D*7\b.* has \D*5\b/); answer(box, asks, true, 'Yes'); expect(box.one('job', 'a')).toMatchObject({ state: 'waiting', pass: { by: 'ann', cents: 700, from: 0 } })
    expect(run(box, 'a')).toMatchObject({ state: 'running', kept: 700 }); expect(run(box, 'a', { cost: 701 }).state).toBe('asks')
    answer(box, box.one('job', 'a')!, false, 'No'); expect(box.one('job', 'a')!.state).toBe('stopped')
  })
  it('counts in the month it was said in', async () => {
    const box = await open(team(1_000, [JOB('a', { at: Date.parse('2026-01-31T12:00:00Z'), cost: 100, state: 'running' })])), was = box.one('job', 'a')!, next = paced(box, was, { ...was, cost: 160 }, Date.parse('2026-02-02T12:00:00Z'))
    expect(next.months).toEqual({ '2026-01': 100, '2026-02': 60 }); expect(costIn(box, next, '2026-02')).toBe(60)
  })
  it('an owner hears once that most of it is gone, and once that all of it is', async () => {
    const box = await open(team(1_000, [JOB('a', { cost: 790, state: 'done' })])); expect(tellSpent(box, NOW)).toBe(0)
    box.put('job', JOB('b', { cost: 10, state: 'done' })); expect(tellSpent(box, NOW)).toBe(1); expect(tellSpent(box, NOW)).toBe(0)
    box.put('job', JOB('c', { cost: 200, state: 'done' })); expect(tellSpent(box, NOW)).toBe(1); expect(box.all('notice').filter((one) => one.id.startsWith('spent.')).map((one) => one.to)).toEqual(['ann', 'ann']); expect(box.all('notice').find((one) => one.id.startsWith('spent.'))!.words).toMatch(/^has spent /)
    const early = await open(team(1_000, [JOB('a', { cost: 510, state: 'done' })], { ai: { warn: 50 } })); expect(tellSpent(early, NOW)).toBe(1)
  })
  it('the limit of the house is an owner’s to go over, and nobody else’s', async () => {
    const box = await open(team(undefined, [JOB('a', { most: 700 })], { ai: { most: 500 } })); run(box, 'a'); expect(mayAnswerJob(box, 'ann', box.one('job', 'a')!)).toBe(true); expect(mayAnswerJob(box, 'penny', box.one('job', 'a')!)).toBe(false)
  })
  it('a job is given with its limit and its proof, or with neither', async () => {
    const box = await open(team(undefined, [])); expect(giveJob(box, 'scout', 'Look', undefined, { most: 200, needs: 'file' })).toMatchObject({ most: 200, needs: 'file' }); expect('most' in giveJob(box, 'scout', 'Look')).toBe(false)
  })
})

const folders: string[] = [], up: Served[] = []
afterEach(async () => { for (const one of up.splice(0)) await one.close(); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
describe('twenty in the same moment, against a database in a file', () => {
  const AT = 'http://team.test'
  async function house(held: Held) {
    const folder = mkdtempSync(join(tmpdir(), 'os-purse-')); folders.push(folder); const os = await serve({ keep: sqliteKeep(folder), first: () => held, ...WITH }); up.push(os)
    const link = (await os.link('ann')).split('/').at(-1), door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1'), cookie = door.headers.get('set-cookie')!.split(';')[0]!
    const { key } = (await (await os.fetch(new Request(`${AT}/api/keys`, { method: 'POST', headers: { origin: AT, cookie, 'content-type': 'application/json' }, body: JSON.stringify({ agent: 'scout', name: 'Desk' }) }), '10.0.0.1')).json()) as { key: string }
    let n = 0; const report = async (given: Record<string, unknown>) => { const said = await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name: 'report', arguments: given } }) }), '10.0.0.2'); return JSON.stringify(await said.json()) }
    const jobs = async () => ((await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie } }), '10.0.0.1')).json()) as { held: Held }).held.job!
    return { report, jobs }
  }
  it('starts as many as there is money for, and the others say why they do not', async () => {
    const ids = Array.from({ length: 20 }, (_, n) => `j${n}`), { report, jobs } = await house(team(1_000, ids.map((id) => JOB(id, { most: 150 })))), said = await Promise.all(ids.map((id) => report({ job: `job/${id}`, take: true })))
    const all = await jobs(), going = all.filter((one) => one.state === 'running'), asks = all.filter((one) => one.state === 'asks')
    expect(going.length).toBe(6); expect(going.reduce((sum, one) => sum + one.kept!, 0)).toBeLessThanOrEqual(1_000); expect(asks.length).toBe(14); expect(asks.every((one) => one.ask?.money?.of === 'agent')).toBe(true); expect(said.filter((one) => one.includes('did not go on')).length).toBe(14)
    // One ends having used little of it: there is room for one more.
    const turn = /with turn (\w+)/.exec(said[ids.indexOf(going[0]!.id)]!)?.[1]; await report({ job: `job/${going[0]!.id}`, finished: true, words: 'Done', cost: 0.1, ...(turn ? { turn } : {}) })
    expect((await jobs()).find((one) => one.id === going[0]!.id)).toMatchObject({ state: 'done', cost: 10 }); expect((await jobs()).find((one) => one.id === going[0]!.id)!.kept).toBeUndefined()
  }, 30_000)
  it('an agent hears of the limit of the house as well, though it cannot see it', async () => {
    const { jobs, report } = await house(team(undefined, [JOB('a', { most: 700 }), JOB('b', { most: 700 })], { ai: { most: 1_000 } })); expect(await report({ job: 'job/a', take: true })).toContain('It is yours'); expect(await report({ job: 'job/b', take: true })).toContain('did not go on'); expect((await jobs()).map((one) => one.state).sort()).toEqual(['asks', 'running'])
  }, 30_000)
  it('an agent does not write down itself what is put aside, or that somebody looked', async () => {
    const { jobs, report } = await house(team(1_000, [JOB('a', { most: 100 })])); await report({ job: 'job/a', take: true, cost: 3 }); expect((await jobs())[0]).toMatchObject({ cost: 300, state: 'asks', ask: { money: { of: 'job' } } })
  }, 30_000)
})
