// @vitest-environment node
// What went wrong is tried again step by step, each written down before it is done, and at last it is somebody's by name.
import { afterEach, describe, expect, it } from 'vitest'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Reach } from '../workspace/src/server/reach.ts'
import { openWatch, OUTSIDE, type Hands, type Telling } from '../workspace/src/server/watch.ts'
import { closeLost, fixerOf, LADDERS, ladderOf, learnt, nextStep, RESTS, type StepKind, type Tried } from '../workspace/src/watch/ladder.ts'
import { KINDS_OF_ALARM } from '../workspace/src/watch/level.ts'
import { readSaw } from '../workspace/src/watch/saw.ts'
import { folder, open, shutAll } from './workspace-ways-kit.ts'

afterEach(shutAll)
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, /** Ten in the morning. */ T0 = Date.UTC(2026, 11, 1, 10)
const all = { does: () => true }, none = { does: () => false }
/** Goes up as far as there is something to do, a step a minute, each ending at once. */
function climb(id: string, can: Parameters<typeof nextStep>[3], minutes: number, every?: number): [StepKind, number][] {
  const tried: Tried[] = [], rungs = ladderOf(id, every), out: [StepKind, number][] = []
  for (let n = 0; n < minutes; n++) { const now = T0 + n * MINUTE, step = nextStep(rungs, tried, now, can); if (step) { out.push([step.does, n]); tried.push({ does: step.does, at: now, ended: now, came: 'no', next: now + (step.does === 'person' ? RESTS[0] : step.rest) }) } }
  return out
}

describe('the steps', () => {
  it('go in order, each waiting for the one before, and end with a person', () => {
    expect(climb('job.feeds', all, 100, HOUR)).toEqual([['again', 0], ['again', 5], ['again', 20], ['agent', 35], ['person', 95]])
    expect(climb('thing.till', all, 60)).toEqual([['wait', 0], ['person', 15]]); expect(climb('out.shop', all, 60)).toEqual([['ask', 0], ['ask', 5], ['person', 10]])
  })
  it('do not run by hand what runs every few seconds anyway', () => { expect(climb('job.send', all, 100, 19_000).map(([does]) => does)).toEqual(['wait', 'agent', 'person']) })
  it('pass over what this server cannot do, and a name nobody knows goes straight to a person', () => { expect(climb('job.feeds', none, 9, HOUR)).toEqual([['person', 0]]); expect(climb('moon.x', all, 9)).toEqual([['person', 0]]) })
  it('never give up: after the person they come round again, slower each time, and nobody is told twice from here', () => {
    const some = climb('job.feeds', { does: (one) => one === 'again' }, 20 * 60, HOUR), after = some.slice(some.findIndex(([does]) => does === 'person')); expect(after.map(([does]) => does)).toEqual(['person', 'again', 'again', 'again', 'again', 'again', 'again'].slice(0, after.length)); expect(after.filter(([does]) => does === 'person')).toHaveLength(1)
    const gaps = after.slice(1).map(([, at], n) => at - after[n]![1]); expect(gaps[0]).toBe(60); expect(Math.max(...gaps)).toBe(240); expect(gaps).toEqual([...gaps].sort((a, z) => a - z))
  })
  it('every ladder ends with a person, and every step but the last can end', () => { for (const rungs of Object.values(LADDERS)) { expect(rungs.at(-1)!.does).toBe('person'); expect(rungs.filter((one) => one.does === 'person')).toHaveLength(1); for (const one of rungs) if (one.does !== 'wait') expect(one.most).toBeGreaterThan(0) } })
  it('begin with what helped the last time', () => { const order = (before?: Parameters<typeof learnt>[0]) => nextStep(LADDERS.copies, [], T0, { does: () => true, before: before && learnt(before, T0) })!.does; expect(order()).toBe('look'); expect(nextStep([...LADDERS.out.slice(0, 1), ...LADDERS.job], [], T0, { does: () => true, before: { at: 1, by: 'again', tried: 1 } })!.does).toBe('again') })
  it('praise only a step that worked', () => {
    const one = (does: StepKind, came: Tried['came']): Tried => ({ does, at: 1, ended: 2, came, next: 3 })
    expect(learnt([], 9)).toBeUndefined(); expect(learnt([one('again', 'did')], 9)).toEqual({ at: 9, tried: 1, by: 'again' }); expect(learnt([one('again', 'no')], 9)).toEqual({ at: 9, tried: 1 }); expect(learnt([one('wait', 'did')], 9)!.by).toBeUndefined(); expect(learnt([one('ask', 'did')], 9)!.by).toBeUndefined(); expect(learnt([one('again', 'no')], 9, 'ann')).toEqual({ at: 9, tried: 1, by: 'person', who: 'ann' })
  })
  it('end with a person also when the agent was taken off in between', () => { const tried: Tried[] = ['again', 'again', 'again', 'agent'].map((does) => ({ does: does as StepKind, at: 1, ended: 2, came: 'no', next: 3 })); expect(nextStep(LADDERS.job, tried, T0, { does: (one) => one === 'again' })?.does).toBe('person') })
  it('one that was begun and never ended counts as tried', () => { const tried: Tried[] = [{ does: 'again', at: T0, next: T0 + MINUTE }]; expect(nextStep(LADDERS.job, tried, T0 + DAY, all)).toBeNull(); expect(closeLost(tried, LADDERS.job, T0 + DAY, true)).toBe(false); expect(closeLost(tried, LADDERS.job, T0 + DAY, false)).toBe(true); expect(tried[0]).toMatchObject({ came: 'late', ended: T0 + DAY }) })
  it('a fixer that is named gets it, and one who left does not', () => { for (const kind of KINDS_OF_ALARM) { expect(fixerOf(undefined, kind, () => true, 'ann')).toBe('ann'); expect(fixerOf({ mends: { [kind]: 'bob' } }, kind, () => true, 'ann')).toBe('bob'); expect(fixerOf({ mends: { [kind]: 'bob' } }, kind, () => false, 'ann')).toBe('ann') } })
})

const answer = (part: object = {}) => JSON.stringify({ is: 'watcher', looked: T0, page: 'https://watch.example/', parts: [{ id: 'shop', name: ['The shop', 'Cửa hàng'], state: 'up', since: T0 - DAY, bars: '0'.repeat(90), share: 100, address: 'https://shop.example/' }], ...part })
async function bench({ again = async () => false, agent, reach, given = null, data = folder() }: { again?: Hands['again']; agent?: Hands['agent']; reach?: Reach; given?: string | null; data?: string } = {}) {
  const os = await open(); os.box.patch('house', 'house', { zone: 'UTC' }); const keep = sqliteKeep(data), told: Telling[] = [], asked: string[] = [], theirs: string[] = []
  const hands: Hands = { every: (id) => (id === 'gone' ? undefined : id === 'send' ? 19_000 : HOUR), again: async (id) => { asked.push(id); return again(id) }, ...(agent ? { agent } : {}), hasAgent: () => !!agent, person: async (who, { id, tried }) => { theirs.push(`${who} ${id} ${tried.length}`) } }
  const start = (by = hands) => openWatch({ keep, box: os.box, vault: { get: async (one) => (one === OUTSIDE && given ? { address: given } : null) }, reach, address: 'https://shop.example', tell: async (one) => { told.push(one) }, began: T0, hands: by })
  const watch = await start(), step = async (at: number, one = watch) => { await Promise.all(await one.mend(at)) }
  return { os, box: os.box, keep, watch, told, asked, theirs, start, step, wrong: async (at: number, one = watch) => (await one.shown(at)).wrong }
}
const fails = (id: string) => ({ id, name: [id, id] as [string, string], how: 'failed' as const })

describe('on the server', () => {
  it('a job that failed is run again, and when that helps nobody is bothered and it is remembered', async () => {
    let well = false; const one = await bench({ again: async (id) => { if (well) await one.watch.job({ id, name: [id, id], how: 'well' }, T0 + 9 * MINUTE); return well } })
    await one.watch.job(fails('feeds'), T0); await one.step(T0 + MINUTE); expect(one.asked).toEqual([]) // it ran twice just now
    await one.step(T0 + 3 * MINUTE); expect(one.asked).toEqual(['feeds']); expect((await one.wrong(T0 + 3 * MINUTE))[0]).toMatchObject({ has: { kind: 'machine' }, tried: [{ does: 'again', came: 'no' }] })
    well = true; await one.step(T0 + 9 * MINUTE); expect(await one.wrong(T0 + 9 * MINUTE)).toEqual([]); expect(one.theirs).toEqual([])
    await one.watch.round(T0 + 20 * MINUTE); await one.watch.job(fails('feeds'), T0 + DAY); expect((await one.wrong(T0 + DAY))[0]).toMatchObject({ tried: [], before: { tried: 2 } })
  })
  it('one that cannot be mended is somebody\'s by name, told once', async () => {
    const one = await bench(); await one.watch.job(fails('feeds'), T0); for (let n = 0; n < 60; n++) await one.step(T0 + n * MINUTE)
    expect(one.asked).toEqual(['feeds', 'feeds', 'feeds']); expect(one.theirs).toEqual(['ann job.feeds 4']); expect((await one.wrong(T0 + HOUR))[0]!.has).toEqual({ kind: 'person', who: 'ann' })
  })
  it('goes to whoever is named for that kind', async () => { const one = await bench(); one.box.patch('house', 'house', { mends: { jobs: 'bob' } }); await one.watch.job(fails('gone'), T0); await one.step(T0 + 3 * MINUTE); expect(one.theirs).toEqual(['bob job.gone 1']) })
  it('by night only what may ring is given to a person', async () => {
    const one = await bench(), night = Date.UTC(2026, 11, 1, 23); await one.watch.job(fails('gone'), night); await one.step(night + 3 * MINUTE); expect((await one.wrong(night + 3 * MINUTE))[0]!.has).toEqual({ kind: 'machine' })
    await one.step(night + 9 * HOUR); expect((await one.wrong(night + 9 * HOUR))[0]!.has).toEqual({ kind: 'person', who: 'ann' })
  })
  it('a server that stopped in the middle of a step goes on from the next one, and does not begin anew', async () => {
    const one = await bench({ again: () => new Promise(() => {}) }); await one.watch.job(fails('feeds'), T0); void one.watch.mend(T0 + 3 * MINUTE); await one.watch.shown()
    const next = await one.start({ every: () => HOUR, again: async (id) => { one.asked.push(`${id} anew`); return false }, hasAgent: () => false, person: async () => {} })
    await one.step(T0 + 10 * MINUTE, next); expect((await one.wrong(T0 + 10 * MINUTE, next))[0]!.tried).toMatchObject([{ does: 'again', came: 'late' }]); await one.step(T0 + 16 * MINUTE, next); expect(one.asked).toEqual(['feeds', 'feeds anew'])
  })
  it('two looks at once do not do a step twice, and one that hangs holds up no other', async () => {
    let free = () => {}; const one = await bench({ again: (id) => (id === 'feeds' ? new Promise<boolean>((done) => { free = () => { done(false) } }) : Promise.resolve(false)) })
    await one.watch.job(fails('feeds'), T0); await one.watch.job(fails('lists'), T0); const [a, b] = await Promise.all([one.watch.mend(T0 + 3 * MINUTE), one.watch.mend(T0 + 3 * MINUTE)]); await a![1]; expect(one.asked).toEqual(['feeds', 'lists']); expect(b).toEqual([])
    await one.step(T0 + 9 * MINUTE); expect(one.asked).toEqual(['feeds', 'lists', 'lists']); free(); await a![0]
  })
  it('stands back while somebody has it', async () => { const one = await bench(); await one.watch.job(fails('feeds'), T0); await one.watch.seen(['job.feeds'], 'ann', T0 + MINUTE); for (let n = 2; n < 40; n++) await one.step(T0 + n * MINUTE); expect(one.asked).toEqual([]); expect((await one.wrong(T0 + HOUR))[0]!.has).toEqual({ kind: 'person', who: 'ann' }) })
  it('an agent gets it only when one is named, and before a person', async () => {
    const one = await bench({ agent: async () => ({ who: 'scout', job: 'j1' }) }); await one.watch.job(fails('gone'), T0); await one.step(T0 + 3 * MINUTE); expect((await one.wrong(T0 + 3 * MINUTE))[0]).toMatchObject({ has: { kind: 'agent', who: 'scout' }, tried: [{ does: 'agent', job: 'j1' }] }); expect(one.theirs).toEqual([])
  })
})

describe('what is seen from outside', () => {
  const says = (text: () => string): Reach => async (address) => (address === 'https://shop.example/' ? Promise.reject(new Error('gone')) : { bytes: new TextEncoder().encode(text()), type: 'application/json', at: address })
  it('an address that is down out there is wrong here, asked about from here, and let go when it is up', async () => {
    let state = 'down'; const one = await bench({ given: 'https://watch.example/beat/abc', reach: says(() => answer({ parts: [{ id: 'shop', name: ['The shop', 'Cửa hàng'], state, since: T0 - 5 * MINUTE, bars: '0', address: 'https://shop.example/' }] })) })
    await one.watch.call(T0); await one.watch.round(T0); expect(await one.wrong(T0)).toMatchObject([{ id: 'out.shop', kind: 'customers', name: ['The shop', 'Cửa hàng'], since: T0 - 5 * MINUTE }]); await one.step(T0); expect((await one.wrong(T0))[0]!.tried).toMatchObject([{ does: 'ask', came: 'no' }])
    state = 'blind'; await one.watch.call(T0 + MINUTE); await one.watch.round(T0 + MINUTE); expect(await one.wrong(T0 + MINUTE)).toEqual([])
  })
  it('one that answers and has not looked for long is asleep, and that is heard', async () => { const one = await bench({ given: 'https://watch.example/beat/abc', reach: says(() => answer({ looked: T0 - HOUR })) }); await expect(one.watch.call(T0)).rejects.toThrow('not looked'); expect((await one.watch.shown(T0)).outside).toMatchObject({ ok: false, why: 'asleep' }) })
  it('any other uptime service goes on as before, and nothing strange gets in', () => {
    const read = (text: string) => readSaw(new TextEncoder().encode(text)); expect(read('OK')).toBeUndefined(); expect(read('{"looked":1,"parts":[]}')).toBeUndefined(); expect(read(answer())!.parts[0]).toMatchObject({ id: 'shop', state: 'up', share: 100 })
    const odd = read(answer({ page: 'javascript:alert(1)', parts: [{ id: '<b>', name: ['x'], state: 'up', since: 1 }, { id: 'a', name: ['A'], state: 'well', since: 1 }, { id: 'b', name: ['B'.repeat(900)], state: 'up', since: 1, bars: '<script>', share: 900, address: 'http://10.0.0.1/' }] }))!; expect(odd.page).toBeUndefined(); expect(odd.parts).toEqual([{ id: 'b', name: ['B'.repeat(60), 'B'.repeat(60)], state: 'up', since: 1, bars: ' '.repeat(90) }])
  })
})
