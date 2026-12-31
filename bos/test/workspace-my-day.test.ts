// origin: siso build. Personal plans share neither deadlines nor visibility with the assigned work.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Away, type Held, type Person, type Source } from '../workspace/src/base/model.ts'
import { onto, slim, stands } from '../workspace/src/base/merge.ts'
import { asSeen, mayWrite, told } from '../workspace/src/server/sight.ts'
import { changePlan, pickOf, rowTarget } from '../workspace/src/mine/plan.ts'
import { keepWords, readLine, type Known } from '../workspace/src/mine/read.ts'
import { agendaOf, finish, handTo, heapsOf, jot, suggestions, workOf } from '../workspace/src/mine/work.ts'

const day = '2026-12-23'
const person: Person = { id: 'sam', access: 'member', name: 'Sam', role: '', team: '', email: '' }
function setup() {
  vi.useFakeTimers().setSystemTime(new Date(day + 'T12:00:00'))
  const held = bare({ zone: 'UTC' }, { id: 'me' })
  const box = new Box(memorySource(), { ...held, person: [...held.person!, person] })
  const add = (text: string) => jot(box, readLine(text, { day, minute: 600 }))!
  const row = add('Draft Friday'), pick = rowTarget(row.id), who = () => box.one('person', 'me')!
  const today = (when = day) => heapsOf(workOf(box, 'me'), when, who().sort, who().dayPlan).get('today')!
  return { box, add, row, pick, who, today }
}
afterEach(() => vi.useRealTimers())
describe('planning', () => {
  it('carries to tomorrow without a booking, a second copy or a changed Friday deadline', () => {
    const { box, who, row, pick, today } = setup()
    const eventCount = box.all('day').length
    const planned = changePlan(box, pick, true, undefined)!
    expect(today().map(one => one.key)).toEqual([row.id])
    expect(today('2026-12-24')[0]).toMatchObject({ late: false, due: '2026-12-25' })
    expect(today('2026-12-25')).toHaveLength(1)
    expect(box.all('day')).toHaveLength(eventCount)
    expect(box.one('row', row.id)).toBe(row)
    expect(planned.back()).toBe(true)
    expect(who().dayPlan).toEqual([])
    expect(today('2026-12-25')).toHaveLength(1)
  })
  it('keeps plans out of another account, even an owner, and out of shared defaults', () => {
    const { box, pick, who } = setup()
    const was = who()
    changePlan(box, pick, true, undefined)
    expect(mayWrite(box, box.me, { of: 'person', was, now: who() })).toBe(true)
    expect(asSeen(box, 'sam', 'person', who())).not.toHaveProperty('dayPlan')
    expect(told(box, 'sam', 'person', who(), { dayPlan: who().dayPlan })).toEqual({})
    const other = { ...person, dayPlan: who().dayPlan }
    expect(asSeen(box, box.me, 'person', other)).not.toHaveProperty('dayPlan')
    expect(mayWrite(box, box.me, { of: 'person', was: person, now: other })).not.toBe(true)
    const house = box.one('house', 'house')!
    expect(mayWrite(box, box.me, { of: 'house', was: house, now: Object.assign({}, house, { dayPlan: who().dayPlan }) })).not.toBe(true)
  })
  it('merges independent first picks and reverses only the matching edit', () => {
    const { add, box, pick, who } = setup(), was = who(), other = rowTarget(add('Send Friday').id)
    const a = changePlan(box, pick, true, undefined)!, one = who()
    const b = { ...was, dayPlan: [{ ...other, token: 'phone' }] }, both = onto(was, one, b)!
    expect(both.dayPlan).toHaveLength(2)
    const edit = slim(was, one)
    expect(stands(edit.was, edit.now, both)).toBe(true)
    expect(onto(edit.now, edit.was, both)?.dayPlan).toEqual(b.dayPlan)
    changePlan(box, pick, false, a.added)
    changePlan(box, pick, true, undefined)
    expect(a.back()).toBe(false)
    expect(pickOf(who(), pick.id)).toBeDefined()
  })
  it('respects earliest starts, revoked work, handoffs and completion', () => {
    const { box, row, pick, who, today } = setup()
    box.patch('row', row.id, { notBefore: '2026-12-24' })
    expect(changePlan(box, pick, true, undefined)).toBeUndefined()
    box.patch('row', row.id, { notBefore: undefined })
    changePlan(box, pick, true, undefined)
    handTo(box, today()[0]!, box.me, 'sam')
    expect(who().dayPlan).toEqual([])
    expect(changePlan(box, pick, true, undefined)).toBeUndefined()
    handTo(box, workOf(box, 'sam')[0]!, 'sam', box.me)
    changePlan(box, pick, true, undefined)
    finish(box, today()[0]!)
    expect(who().dayPlan).toEqual([])
    box.drop('row', row.id)
    expect(changePlan(box, pick, true, undefined)).toBeUndefined()
    expect(today()).toEqual([])
  })
  it('reconnects and rolls a refused edit back without erasing another pick', async () => {
    const setupBox = setup(), { pick, add } = setupBox, other = rowTarget(add('Read Friday').id)
    const held: Held = { house: setupBox.box.all('house'), person: setupBox.box.all('person'), table: setupBox.box.all('table'), row: setupBox.box.all('row') }
    let online = false
    const source: Source = { ...memorySource(), write: async step => {
      if (!online) throw new Away()
      if ((step[0]?.now as Person).dayPlan?.length === 1) throw new Error('refused')
    } }
    const box = new Box(source, held)
    changePlan(box, pick, true, undefined)
    expect((await box.settled()).state).toBe('waiting')
    changePlan(box, other, true, undefined)
    await box.settled()
    online = true
    box.retry()
    await box.settled()
    expect(box.one('person', 'me')?.dayPlan?.map(one => one.id)).toEqual([other.id])
    box.dispose()
  })
})

it('merges two independent sessions on the SQLite server and cleans up a pick after another user hands it over', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path')
  const { serve } = await import('../workspace/src/server/server.ts'), { sqliteKeep } = await import('../workspace/src/server/keep.ts')
  const dir = mkdtempSync(join(tmpdir(), 'my-day-'))
  const start = bare({ zone: 'UTC' }, { id: 'me' }), box = new Box(memorySource(), start)
  const rows = ['First', 'Second'].map(name => jot(box, readLine(name + ' Friday', { day, minute: 600 }))!)
  const os = await serve({ keep: sqliteKeep(dir), first: () => ({ ...start, person: [...start.person!, { ...person, access: 'owner' as const }], row: rows }) })
  try {
    const session = async (who: string) => {
      const origin = 'http://agency.test'
      let cookie = ''
      const request = async (path: string, body?: unknown) => {
        const res = await os.fetch(new Request(origin + path, { method: body ? 'POST' : 'GET', headers: { cookie, origin }, body: JSON.stringify(body) }))
        cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
        return res
      }
      expect((await request('/api/door', { link: (await os.link(who)).split('/').at(-1) })).status).toBe(200)
      const read = async () => ((await (await request('/api/all')).json()) as { held: Held }).held.person!.find(one => one.id === 'me')!
      const write = async (of: string, was: { id: string }, now: unknown) => request('/api/changes', { changes: [{ of, item: was.id, id: crypto.randomUUID(), by: who, at: 1, was, now }] })
      return { read, write }
    }
    const phone = await session('me'), desk = await session('me'), owner = await session('sam')
    const me = await desk.read(), first = { ...rowTarget(rows[0]!.id), token: 'phone' }, second = { ...rowTarget(rows[1]!.id), token: 'desk' }
    expect((await phone.write('person', me, { ...me, dayPlan: [first] })).status).toBe(200)
    expect((await desk.write('person', me, { ...me, dayPlan: [second] })).status).toBe(200)
    expect((await phone.read()).dayPlan).toEqual([first, second])
    expect(await owner.read()).not.toHaveProperty('dayPlan')
    expect((await owner.write('person', me, { ...me, dayPlan: [first] })).status).toBeGreaterThanOrEqual(400)
    const row = rows[0]!
    expect((await owner.write('row', row, { ...row, values: { ...row.values, who: ['sam'] } })).status).toBe(200)
    expect((await desk.read()).dayPlan).toEqual([second])
    const status = box.one('table', row.table)!.fields[1]!
    const stale = { ...row, done: Date.now(), values: { ...row.values, [status.id]: status.options!.at(-1)!.id } }
    expect((await phone.write('row', row, stale)).status).toBe(409)
    expect((await phone.write('person', me, { ...me, dayPlan: [first] })).status).toBeGreaterThanOrEqual(400)
  } finally {
    await os.close()
    rmSync(dir, { recursive: true, force: true })
  }
}, 30000)

describe('task completion', () => {
  it('restores the actual prior status and the pick, preserving edits to this and other rows', async () => {
    const { complete, reopen } = await import('../workspace/src/mine/completion.ts')
    const { box, row, add, today, pick } = setup(), other = add('Other Friday')
    const table = box.one('table', row.table)!, field = table.fields[1]!, prior = field.options![1]!.id
    box.patch('row', row.id, { values: { ...row.values, [field.id]: prior } })
    changePlan(box, pick, true, undefined)
    const receipt = complete(box, today()[0]!)!
    expect(today()).toEqual([])
    const done = box.one('row', row.id)!
    box.patch('row', row.id, { values: { ...done.values, name: 'A better title' } })
    box.patch('row', other.id, { values: { ...other.values, name: 'Keep this' } })
    expect(await reopen(box, table, box.one('row', row.id)!)).toBe(true)
    expect(box.one('row', row.id)?.values).toMatchObject({ [field.id]: prior, name: 'A better title' })
    expect(box.one('row', other.id)?.values.name).toBe('Keep this')
    expect(today()).toHaveLength(1)
    expect(receipt.back()).toBe(false)
  })
  it.each([false, true])('only removes an untouched repeat (edited = %s)', async edited => {
    const { complete } = await import('../workspace/src/mine/completion.ts')
    const { box, add } = setup(), row = add('Write every Friday')
    const action = complete(box, workOf(box, box.me).find(one => one.id === row.id)!)!
    expect(action.next).toBe('2027-01-01')
    const next = box.all('row').find(candidate => candidate.id.startsWith(row.id + '.'))!
    if (edited) box.patch('row', next.id, { values: { ...next.values, name: 'Edited repeat' } })
    expect(action.back()).toBe(true)
    expect(box.one('row', next.id)?.values.name).toBe(edited ? 'Edited repeat' : undefined)
    expect(!!box.one('row', row.id)?.again).toBe(!edited)
    expect(workOf(box, box.me).some(one => one.id === row.id)).toBe(true)
  })
  it('cannot undo over a reassignment, or resurrect a revoked task', async () => {
    const { complete } = await import('../workspace/src/mine/completion.ts')
    const { box, row } = setup(), action = complete(box, workOf(box, box.me)[0]!)!
    box.patch('row', row.id, { values: { ...box.one('row', row.id)!.values, who: ['sam'] } })
    expect(action.back()).toBe(false)
    box.drop('row', row.id)
    expect(action.back()).toBe(false)
    expect(box.one('row', row.id)).toBeUndefined()
  })
})

describe('keeping a date as words', () => {
  const now = { day, minute: 600 }
  it('keeps a band name and still reads the other date, person and priority', () => {
    const line = 'Play Sunday Friday @Sam !high'
    const known: Known[] = [{ words: 'Sam', is: 'who', value: 'sam' }, { words: 'high', is: 'choice', field: 'priority', value: 'high' }]
    const date = readLine(line, now, known).marks.find(mark => mark.is === 'day')!
    expect(line.slice(date.from, date.until)).toBe('Sunday')
    expect(readLine(line, now, known, false, [date])).toMatchObject({ title: 'Play Sunday', day: '2026-12-25', who: ['sam'], values: { priority: 'high' } })
  })
  it('preserves only the selected occurrence through editing before or after it', () => {
    const line = 'Listen to Sunday', literal = readLine(line, now).marks, prefix = '🎵 '
    const more = prefix + line, kept = keepWords(line, more, literal)
    expect(readLine(more, now, [], false, kept).day).toBeUndefined()
    const twice = more + ' Sunday'
    expect(readLine(twice, now, [], false, keepWords(more, twice, kept))).toMatchObject({ title: more, day: '2026-12-27' })
    expect(keepWords(line, 'Listen to Monday', literal)).toEqual([])
  })
  it('keeps Vietnamese words and a separately recognized earliest start', () => {
    const line = 'Nghe Chủ nhật', marks = readLine(line, now).marks
    expect(marks).toHaveLength(1)
    expect(readLine(line, now, [], false, marks).title).toBe(line)
    const both = 'Play Sunday not before Thursday', date = readLine(both, now).marks.find(mark => mark.from === 5)!
    expect(readLine(both, now, [], false, [date])).toMatchObject({ title: 'Play Sunday', notBefore: '2026-12-24' })
  })
})

describe('a day before it starts and after it ends', () => {
  it('shows four times in order, then the next three with an accurate remainder on longer days', () => {
    const times = [15, 10, 6, 13, 14].map(start => ({ start, end: start + 1 }))
    const four = agendaOf(times.slice(0, 4), 8, false)
    expect(four.items.map(one => one.start)).toEqual([6, 10, 13, 15])
    expect(four.next?.start).toBe(10)
    const five = agendaOf(times, 8, false)
    expect(five.items.map(one => one.start)).toEqual([10, 13, 14])
    expect(five.more).toBe(2)
    expect(agendaOf(times, 8, true).items).toHaveLength(5)
  })
  it('suggests the nearest available work, then the longest waiting, without planning any of it', () => {
    const { box, add, today, row } = setup()
    const old = add('Older')
    vi.advanceTimersByTime(1000)
    add('Newer')
    const near = add('Near tomorrow')
    add('Not ready Friday not before Thursday')
    const options = suggestions(heapsOf(workOf(box, box.me), day), day)
    expect(options.map(one => one.id)).toEqual([near.id, row.id, old.id])
    expect(today()).toEqual([])
  })
})
