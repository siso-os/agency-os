// origin: siso build. Business dates, real source rows and staff-only delivery.
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { DAY, HOUR } from '../workspace/src/base/clock.ts'
import { KINDS, type Held, type ProjectHealth, type Remark, type Row, type Table } from '../workspace/src/base/model.ts'
import { when } from '../workspace/src/base/words.ts'
import { weeklyFacts } from '../workspace/src/tables/weekly-facts.ts'
import { canShare, messageFor, sendWeek } from '../workspace/src/tables/weekly-share.ts'
import { projects, weeklyAsks } from '../workspace/src/tables/weekly.ts'
import { came, edit, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const friday = Date.parse('2026-12-31T17:00:00Z')
const row = (id: string, values: Row['values'] = {}, table = 'projects'): Row => ({
  id, table, by: 'ann', made: friday - 28 * DAY, at: friday - DAY, order: 1, values: { name: id, who: ['ann', 'bob'], ...values },
})
const update = (id: string, health: ProjectHealth, at: number): Remark => ({ id: 'u-' + id, health, by: 'ann', words: 'Waiting for approval', at, on: { of: 'row', id } })
function first(): Held {
  const data = team()
  const table: Table = { id: 'projects', by: 'ann', at: 1, name: 'Projects', one: 'Project', icon: '', order: 1, views: [], fields: [
    { id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' },
    { id: 'state', name: 'State', type: 'choice', options: [{ id: 'done', label: 'Done', tone: 'ok' }] },
    { id: 'budget', name: 'Budget', type: 'money' }, { id: 'spent', name: 'Spent', type: 'money' },
  ] }
  return { ...data, house: [{ ...data.house![0]!, zone: 'Asia/Ho_Chi_Minh' }], table: [table, { ...table, id: 'tasks', use: 'tasks', fields: [...table.fields,
    { id: 'due', name: 'Due', type: 'date', due: true }, { id: 'project', name: 'Project', type: 'link', to: 'projects' },
  ] }], row: [row('site', { budget: 900, spent: 450 }), row('done', { state: 'done' }), { ...row('bin'), bin: 1 }] }
}
function start(me = 'ann', data = first()) {
  data.house![0]!.me = me
  return new Box(memorySource(data), data)
}
describe('weekly project ask', () => {
  it('asks only the first project lead on Friday in the business zone, once until a post', () => {
    const box = start()
    expect(weeklyAsks(box, 'en', friday - 1)).toEqual([])
    const asks = weeklyAsks(box, 'en', friday)
    expect(asks).toHaveLength(1)
    expect(asks[0]?.choices?.map(c => c.label)).toEqual(['On track', 'At risk', 'Off track'])
    expect(weeklyAsks(box, 'vi', friday + DAY - 1)[0]?.id).toBe(asks[0]?.id)
    expect(weeklyAsks(box, 'en', friday + DAY)).toEqual([])
    expect(weeklyAsks(start('bob'), 'en', friday)).toEqual([])
    box.put('remark', update('site', 'at-risk', friday))
    expect(weeklyAsks(box, 'en', friday + 100)).toEqual([])
    expect(weeklyAsks(box, 'en', friday + 7 * DAY)).toHaveLength(1)
  })
  it('obeys the weekday and pause switch and excludes guests, agents and read-only leads', () => {
    const box = start()
    box.patch('house', 'house', { projectAsk: { day: 6, off: false } })
    expect(weeklyAsks(box, 'en', friday)).toEqual([])
    expect(weeklyAsks(box, 'en', friday + DAY)).toHaveLength(1)
    box.patch('house', 'house', { projectAsk: { day: 6, off: true } })
    expect(weeklyAsks(box, 'en', friday + DAY)).toEqual([])
    for (const id of ['gus', 'scout']) expect(projects(start(id), friday)).toEqual([])
    const data = first()
    data.person!.find(p => p.id === 'bob')!.roles = ['read']
    data.role = [{ id: 'read', name: 'Read', by: 'ann', at: 1, order: 1, icon: '', opens: ['tables'], parts: {}, tables: { projects: { sees: 'all' } } }]
    data.row![0]!.values.who = ['bob']
    expect(weeklyAsks(start('bob', data), 'en', friday)).toEqual([])
  })
  it('keeps the most recent reason, pulls stale projects out of health groups after 14 days and never infers a state', () => {
    const data = first()
    data.row!.push(row('risk'), row('late'), row('old'), row('silent'), { ...row('new'), made: friday })
    data.remark = [update('site', 'on-track', friday - 14 * DAY), update('late', 'off-track', friday), update('risk', 'at-risk', friday), update('old', 'off-track', friday - 14 * DAY - 1)]
    const all = projects(start('bob', data), friday)
    expect(all.map(p => p.group)).toEqual(['off-track', 'at-risk', 'on-track', 'stale', 'stale', 'new'])
    expect(all[3]?.latest?.words).toBe('Waiting for approval')
    expect(all[4]?.latest).toBeUndefined()
    const preview = messageFor(all, 'en')
    expect(preview.match(/No word for over 14 days/g)).toHaveLength(1)
    expect(preview).toContain('No word for over 14 days: old, silent')
    expect(preview).toContain('Off track\n• late — Waiting for approval')
  })
  it('counts real completions and overdue tasks, subtracts breaks, ignores estimates, and links every fact', () => {
    const data = first(), task = (id: string, done?: number): Row => ({ ...row(id, { state: done ? 'done' : 'open', project: ['site'], due: '2026-12-31', hours: 620 }, 'tasks'), done })
    data.row!.push(task('late'), task('finished', friday - 1), task('before', friday - DAY), { ...task('trashed'), bin: 1 })
    data.remark = [update('site', 'on-track', friday - DAY)]
    data.shift = [{ id: 's', who: 'bob', start: friday - 3 * HOUR, end: friday - HOUR, rest: 30, on: 'finished' }, { id: 's2', who: 'ann', start: friday - HOUR, end: friday, on: 'site' }]
    const box = start('ann', data), facts = weeklyFacts(box, projects(box, friday)[0]!, friday, false)
    expect(facts.map(f => f.line)).toEqual(['1 task finished', '1 task overdue', '2:30 clocked', expect.stringMatching(/Spent to date .*450.*900/)])
    expect(facts.every(f => f.sources.length && f.sources.every(s => s.href.startsWith('#/tables/')))).toBe(true)
    expect(JSON.stringify(facts)).not.toContain('bob')
    data.row![0]!.values = { who: ['ann'] }
    const empty = start()
    expect(weeklyFacts(empty, { ...projects(empty, friday)[0]!, row: data.row![0]! }, friday, false)).toEqual([])
  })
  it('requires one explicit send to a staff member and rejects a changed preview', () => {
    const box = start(), all = projects(box, Date.now()), preview = messageFor(all, 'en')
    expect(canShare(box, box.one('person', 'gus'), all)).toBe(false)
    expect(sendWeek(box, 'gus', preview, 'en')).toBeUndefined()
    expect(sendWeek(box, 'bob', preview + '!', 'en')).toBeUndefined()
    expect(box.all('message')).toHaveLength(0)
    expect(sendWeek(box, 'bob', preview, 'en')?.words).toBe(preview)
    expect(box.all('message')).toHaveLength(1)
  })
  it('keeps a relative day lowercase inside a Vietnamese sentence', () => {
    expect(when(Date.now() - DAY, 'vi')).toBe('hôm qua')
  })
  it('keeps a guest’s chat, replacing the summary, preview and linked quotation in live changes and exports', async () => {
    const os = await open(undefined, { first }), guest = await came(os, 'gus')
    const room = { id: 'pair', kind: 'direct' as const, name: '', order: 1, read: {}, people: ['ann', 'gus'] }
    await os.write('ann', [edit('room', null, room)])
    const from = (await guest.say<{ at: number }>('GET', '/api/all')).at
    const stream = (await guest.ask('GET', '/api/follow?from=' + from)).body!.pipeThrough(new TextDecoderStream()).getReader()
    let heard = ''
    const read = (async () => { for (;;) { const part = await stream.read(); if (part.done) return; heard += part.value } })()
    const normal = { id: 'normal', room: room.id, by: 'ann', at: 1, marks: {}, words: 'See you on Monday' }
    const week = { ...normal, id: 'week', at: 2, projectWeek: ['site'], words: 'Confidential weekly reason' }
    const on = { of: 'room' as const, id: room.id, at: week.id }
    const house = os.box.one('house', 'house')!
    try {
      await os.write('ann', [edit('house', house, { ...house, projectAsk: { day: 3, off: false } })])
      await os.write('ann', [edit('message', null, normal), edit('message', null, week)])
      await os.write('ann', [edit('message', null, { ...normal, id: 'quote', under: week.id, words: '> ' + week.words + '\nI’ll check.' }),
        edit('notice', null, { id: 'bell', to: 'gus', by: 'ann', at: 3, on, words: week.words })])
      await os.write('ann', [edit('message', week, { ...week, words: 'Changed confidential weekly reason', edited: 5 })])
    } finally { await stream.cancel(); await read }
    const line = 'This week’s projects, for the team'
    expect(heard).toContain(line)
    expect(heard).toContain(normal.words)
    expect(heard).not.toMatch(/projectWeek|projectAsk|confidential weekly/i)
    const { held } = await guest.say<{ held: Held }>('GET', '/api/all')
    const box = start('gus', held)
    expect(box.one('message', 'week')?.words).toBe(line)
    expect(box.one('message', 'quote')?.words).toBe('> ' + line + '\nI’ll check.')
    expect(box.one('message', 'normal')).toEqual(normal)
    expect(box.one('notice', 'bell')?.words).toBe(line)
    expect(box.all('message').filter(m => m.words.includes('Confidential'))).toEqual([])
    const exported = Object.fromEntries(KINDS.map(kind => [kind, box.all(kind)]))
    expect(JSON.stringify(exported)).not.toMatch(/projectWeek|projectAsk|confidential weekly/i)
    expect(JSON.stringify(await guest.say('GET', '/api/find?q=confidential'))).not.toMatch(/confidential weekly/i)
  })
  it('masks only the summary when a colleague becomes a guest, and restores it on return', async () => {
    const os = await open(undefined, { first }), reader = await came(os, 'bob')
    const room = { id: 'pair', kind: 'direct' as const, name: '', order: 1, read: {}, people: ['ann', 'bob'] }
    const normal = { id: 'normal', room: room.id, by: 'ann', at: 1, marks: {}, words: 'Let’s meet later.' }
    const week = { ...normal, id: 'week', at: 2, projectWeek: ['site'], words: 'Confidential weekly summary' }
    await os.write('ann', [edit('room', null, room)])
    await os.write('ann', [edit('message', null, normal), edit('message', null, week)])
    const snapshot = async () => {
      const { held } = await reader.say<{ held: Held }>('GET', '/api/all')
      expect(held.room?.some(r => r.id === room.id)).toBe(true)
      expect(held.message?.find(m => m.id === normal.id)).toEqual(normal)
      return held.message?.find(m => m.id === week.id)
    }
    expect(await snapshot()).toEqual(week)
    const bob = os.box.one('person', 'bob')!, guest = { ...bob, access: 'guest' as const }
    await os.write('ann', [edit('person', bob, guest)])
    const hidden = await snapshot()
    expect(hidden?.words).toBe('This week’s projects, for the team')
    expect(hidden?.projectWeek).toBeUndefined()
    await os.write('ann', [edit('person', guest, bob)])
    expect(await snapshot()).toEqual(week)
  })
  it('keeps a hidden Spent field out of history, previews and earlier chat messages without losing the written reason', async () => {
    const data = first()
    data.person!.find(p => p.id === 'bob')!.roles = ['hidden']
    data.role = [{ id: 'hidden', name: 'Hidden', by: 'ann', at: 1, order: 1, icon: '', opens: ['tables', 'talk'], parts: {}, tables: { projects: { sees: 'all', columns: { spent: 'hidden' } } } }]
    const at = Date.now(), spent = 'Spent to date $450 of $900', lines = ['2:30 clocked']
    const one = { ...update('site', 'at-risk', at), projectFacts: { only: false, lines, spent } }
    data.remark = [one, { ...one, id: 'older', at: at - DAY }]
    const box = start('ann', data), list = projects(box, at)
    expect(messageFor(list, 'en')).toContain(one.words + '\n  2:30 clocked · ' + spent)
    expect(canShare(box, box.one('person', 'bob'), list)).toBe(false)
    expect(canShare(box, box.one('person', 'cy'), list)).toBe(true)
    const os = await open(undefined, { first: () => data }), bob = await came(os, 'bob'), cy = await came(os, 'cy')
    const room = { id: 'pair', kind: 'direct' as const, name: '', order: 1, read: {}, people: ['ann', 'bob'] }
    await os.write('ann', [edit('room', null, room)])
    await os.write('ann', [edit('message', null, { id: 'week', by: 'ann', at, room: room.id, projectWeek: ['site'], projectSpend: ['site'], words: messageFor(list, 'en'), marks: {} })])
    const { held } = await bob.say<{ held: Held }>('GET', '/api/all')
    expect(held.row!.find(r => r.id === 'site')!.values.spent).toBeUndefined()
    expect(held.remark).toHaveLength(2)
    for (const entry of held.remark!) {
      expect(entry.words).toBe(one.words)
      expect(entry.projectFacts).toEqual({ only: false, lines })
    }
    expect(held.message?.[0]?.words).toBe('This week’s projects, for the team')
    expect(JSON.stringify(held)).not.toContain(spent)
    expect((await cy.say<{ held: Held }>('GET', '/api/all')).held.remark?.[0]?.projectFacts?.spent).toBe(spent)
  })
  it('only the owner can change the schedule, and the guest never receives it', async () => {
    const os = await open(undefined, { first }), ann = await came(os, 'ann'), gus = await came(os, 'gus')
    const house = (await ann.say<{ held: Held }>('GET', '/api/all')).held.house![0]!
    const change = edit('house', house, { ...house, projectAsk: { day: 1, off: true } })
    await expect(os.write('bob', [change])).rejects.toThrow()
    await os.write('ann', [change])
    expect((await gus.say<{ held: Held }>('GET', '/api/all')).held.house![0]?.projectAsk).toBeUndefined()
  })
})
