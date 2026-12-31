// The page of every way in, and what the helper is told of the page beside it.
import { describe, expect, it } from 'vitest'
import { isIdle, shutAll, shutOne, waysOf } from '../workspace/src/agents/door.ts'
import type { AgentKey, Held, Row } from '../workspace/src/base/model.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Linked } from '../workspace/src/apps/names.ts'
import { MOST_ROWS, nearOf, toldOf } from '../workspace/src/chat/around.ts'
import { bare } from '../workspace/src/bare.ts'

const DAY = 86_400_000, key = (id: string, used?: number): AgentKey => ({ id, agent: 'scout', name: 'Desk', end: '1234', by: 'ann', at: 10 * DAY, used }), app = (id: string, part: Partial<Linked> = {}): Linked => ({ id, person: 'bob', kind: 'app', for: 'app', name: 'Claude', reads: true, at: 5 * DAY, until: 90 * DAY, ...part })
const source = (broken: string[] = []) => { const shut: string[] = [], end = async (id: string) => { if (broken.includes(id)) throw new Error('late'); shut.push(id) }; return { shut, keys: { list: async () => [], make: async () => { throw new Error() }, end }, apps: { end, endAll: async (who: string | null) => { if (broken.includes('apps')) throw new Error('late'); shut.push(`all:${who}`) } } as never } }

describe('ways into the house', () => {
  it('stand in one list, the last one used first, each with whose it is', () => { expect(waysOf([key('k1', 40 * DAY), key('k2')], [app('a1', { used: 60 * DAY })]).map((one) => [one.id, one.is, one.who])).toEqual([['a1', 'app', 'bob'], ['k1', 'agent', 'scout'], ['k2', 'agent', 'scout']]) })
  it('one that nobody used for a month says so, counted from the day it was made where it never was', () => { const [one] = waysOf([key('k')], []); expect(isIdle(one!, 41 * DAY)).toBe(true); expect(isIdle(one!, 39 * DAY)).toBe(false) })
  it('shut alone, or all at once, and what did not shut is given back', async () => {
    const all = waysOf([key('k1'), key('k2')], [app('a1'), app('a2', { kind: 'key' })]), one = source(); await shutOne(one, all.find((each) => each.id === 'a2')!); expect(one.shut).toEqual(['a2'])
    const every = source(); expect(await shutAll(every, all)).toEqual([]); expect(every.shut.sort()).toEqual(['all:null', 'k1', 'k2']); const half = source(['k1']); expect((await shutAll(half, all)).map((each) => each.id)).toEqual(['k1']); expect(half.shut).toContain('all:null')
  })
})
describe('what the helper sees', () => {
  const ROW = (id: string, state: string): Row => ({ id, table: 'jobs', order: 1, values: { name: id, state }, by: 'ann', at: 1, made: 1 }), says = { picked: (n: number) => `${n} picked`, filter: () => 'is' }, HREF = '#/tables/jobs'
  const open = (rows: Row[]) => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }), all: Held = { ...held, table: [{ id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [{ id: 'late', name: 'Late', kind: 'grid', hidden: [], tests: [{ field: 'state', is: 'is', value: 'late' }], sort: [] }], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'late', label: 'Late', tone: 'crit' }, { id: 'done', label: 'Done', tone: 'ok' }] }] }], row: rows }; return Box.open(memorySource(all), () => all) }
  it('names the page, what is ticked and what the filters say, and tells the rows they leave', async () => {
    const box = await open([ROW('roof', 'late'), ROW('door', 'late'), ROW('old', 'done')]), path = ['tables', 'jobs', 'late'], picked = { table: 'jobs', ids: new Set(['roof']) }, all = nearOf(box, path, 'Tables', picked, says); expect(all.map((one) => one.words)).toEqual(['Jobs', 'roof', 'State is Late'])
    const told = (gone: string[]) => [...toldOf(box, path, all, new Set(gone), picked, HREF).rows]; expect(told([])).toEqual(['roof']); expect(told(['picked']).sort()).toEqual(['door', 'roof']); expect(told(['picked', all[2]!.id]).length).toBe(3); expect(toldOf(box, path, all, new Set(['page']), picked, HREF)).toEqual({ found: [], rows: new Set() })
  })
  it('ticks on another table are none of this one, and it is told no more than a page', async () => {
    const box = await open(Array.from({ length: 200 }, (_, n) => ROW(`r${n}`, 'late'))), path = ['tables', 'jobs'], other = { table: 'else', ids: new Set(['r1']) }, all = nearOf(box, path, 'Tables', other, says); expect(all.map((one) => one.is)).toEqual(['page', 'filter']); expect(toldOf(box, path, all, new Set(), other, HREF).found[0]!.words.split('\n').length).toBe(MOST_ROWS + 1)
  })
  it('a row and a page are told by what stands on them', async () => {
    const box = await open([ROW('roof', 'late')]), path = ['tables', 'jobs', 'row', 'roof'], all = nearOf(box, path, 'Tables', undefined, says); expect(all.map((one) => one.words)).toEqual(['roof']); expect(toldOf(box, path, all, new Set(), undefined, HREF).found[0]!.words).toBe('Name: roof · State: Late')
  })
})
