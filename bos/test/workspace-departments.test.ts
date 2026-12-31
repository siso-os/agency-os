// Unit tests for the pure departments engine: membership, agent inheritance, lens ordering, single-dept landing, home cards, room state, presets, and pulse.
import { describe, expect, it } from 'vitest'
import type { Department, Duty, Person, Row, Spot, Table, Thanks } from '../workspace/src/base/model.ts'
import {
  activeHomeCards,
  asksForDept,
  companyPulse,
  deptOfPerson,
  deptsForPerson,
  formatCount,
  formatDelta,
  lateInDept,
  membersOfDept,
  menuForDept,
  moveItem,
  onNowInDept,
  presetDrafts,
  roomStateOf,
  singleDept,
  sortedDepts,
  winsForDept,
} from '../workspace/src/departments/engine.ts'

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id,
  name: id[0]!.toUpperCase() + id.slice(1),
  role: '',
  team: '',
  email: `${id}@example.test`,
  access: 'member',
  ...part,
})

const dept = (id: string, part: Partial<Department> = {}): Department => ({
  id,
  name: id[0]!.toUpperCase() + id.slice(1),
  mark: 'home',
  tone: 'action',
  teams: [],
  people: [],
  menu: [],
  home: ['figure', 'on', 'asks', 'late', 'goals', 'wins'],
  room: 'sales',
  order: 1,
  by: 'iris',
  at: 1,
  ...part,
})

describe('membership and agent inheritance', () => {
  const iris = person('iris', { access: 'owner', team: 'Office', dept: 'office' })
  const mateo = person('mateo', { team: 'Shows' })
  const june = person('june', { team: 'Shows', boss: 'mateo' })
  const rosa = person('rosa', { team: 'Chat desk', dept: 'desk' })
  const cue = person('cue', { agent: true, boss: 'mateo' })
  const extra = person('extra', { team: '' })
  const gone = person('gone', { team: 'Shows', left: 100 })
  const all = [iris, mateo, june, rosa, cue, extra, gone]

  const shows = dept('shows', { order: 1, head: 'mateo', teams: ['Shows'], people: ['extra'] })
  const desk = dept('desk', { order: 2, head: 'rosa', teams: ['Chat desk'] })
  const office = dept('office', { order: 3, head: 'iris', teams: ['Office'] })
  const depts = [office, desk, shows]

  it('sorts departments by order then name', () => {
    expect(sortedDepts(depts).map((d) => d.id)).toEqual(['shows', 'desk', 'office'])
  })

  it('resolves direct dept, listed people, team name, and agent boss', () => {
    expect(deptOfPerson(depts, rosa, all)?.id).toBe('desk')
    expect(deptOfPerson(depts, extra, all)?.id).toBe('shows')
    expect(deptOfPerson(depts, mateo, all)?.id).toBe('shows')
    expect(deptOfPerson(depts, cue, all)?.id).toBe('shows')
    expect(deptOfPerson(depts, gone, all)).toBeUndefined()
  })

  it('lists head first, then people before agents, excluding leavers', () => {
    expect(membersOfDept(shows, all, depts).map((p) => p.id)).toEqual(['mateo', 'extra', 'june', 'cue'])
  })

  it('shows owners every department and gives single-dept members direct landing', () => {
    expect(deptsForPerson(depts, iris, all).map((d) => d.id)).toEqual(['shows', 'desk', 'office'])
    expect(singleDept(depts, iris, all)).toBeUndefined()
    expect(singleDept(depts, june, all)?.id).toBe('shows')
    const both = dept('both', { order: 4, people: ['june'] })
    expect(singleDept([...depts, both], june, all)).toBeUndefined()
  })
})

describe('menu lens and home cards', () => {
  const mods: { id: string; label: string; aside?: boolean; part?: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'rota', label: 'Rota' },
    { id: 'money', label: 'Money' },
    { id: 'talk', label: 'Chat' },
    { id: 'docs', label: 'Docs' },
    { id: 'files', label: 'Files' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'checks', label: 'Checklists' },
    { id: 'settings', label: 'Settings', aside: true },
  ]
  const shows = dept('shows', { name: 'Shows', menu: [{ id: 'rota', label: 'Show times' }, { id: 'checks' }] })

  it('orders dept modules first with custom labels, keeps shared, puts rest under More, never drops allowed pages', () => {
    const out = menuForDept(mods, shows, { shared: 'Shared', more: 'More' })
    expect(out.map((m) => m.id)).toEqual(['rota', 'checks', 'home', 'talk', 'docs', 'files', 'calendar', 'money', 'settings'])
    expect(out[0]!.label).toBe('Show times')
    expect(out[0]!.part).toBe('Shows')
    expect(out[2]!.part).toBe('Shared')
    expect(out[7]!.part).toBe('More')
    expect(out.length).toBe(mods.length)
  })

  it('drops cards whose backing module is off or disallowed without holes', () => {
    expect(activeHomeCards(shows, new Set(['home', 'talk']))).toEqual(['asks', 'late'])
    expect(activeHomeCards(shows, new Set(['home', 'rota', 'numbers']))).toEqual(['figure', 'on', 'asks', 'late', 'goals'])
    expect(activeHomeCards(shows, new Set(['home']), true)).toEqual(['on', 'asks', 'late'])
  })
})

describe('live status, late tasks, asks, wins, and figures', () => {
  const now = Date.parse('2026-12-25T10:00:00Z')
  const mateo = person('mateo', { presence: 'here' })
  const june = person('june', { presence: 'away' })
  const rosa = person('rosa', { presence: 'here' })
  const members = [mateo, june]
  const duties: Duty[] = [{ id: 'd1', who: 'june', start: now - 3600_000, end: now + 3600_000, by: 'mateo', at: 1 }]
  const spots: Spot[] = [{ who: 'mateo', tab: 't1', path: 'rota', at: now }, { who: 'rosa', tab: 't2', path: 'inbox', at: now }]

  it('identifies who is on shift or live right now in the department', () => {
    const on = onNowInDept(members, duties, spots, now)
    expect(on.map((e) => [e.person.id, e.kind])).toEqual([['mateo', 'live'], ['june', 'shift']])
  })

  it('counts overdue open tasks only for department members', () => {
    const table: Table = {
      id: 'tasks',
      name: 'Tasks',
      one: 'Task',
      icon: 'ListTodo',
      order: 1,
      by: 'iris',
      at: 1,
      views: [],
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'state', name: 'State', type: 'choice', options: [{ id: 'todo', label: 'To do', tone: 'neutral' }, { id: 'done', label: 'Done', tone: 'ok' }] },
        { id: 'who', name: 'Who', type: 'person' },
        { id: 'due', name: 'Due', type: 'date', due: true },
      ],
    }
    const rows: Row[] = [
      { id: 'r1', table: 'tasks', order: 1, by: 'iris', at: 1, made: 1, values: { name: 'Late', state: 'todo', who: ['mateo'], due: '2026-12-23' } },
      { id: 'r2', table: 'tasks', order: 2, by: 'iris', at: 1, made: 1, values: { name: 'Done', state: 'done', who: ['mateo'], due: '2026-12-20' } },
      { id: 'r3', table: 'tasks', order: 3, by: 'iris', at: 1, made: 1, values: { name: 'Other', state: 'todo', who: ['rosa'], due: '2026-12-20' } },
    ]
    const late = lateInDept([table], rows, members, now)
    expect(late.map((l) => [l.row.id, l.daysLate])).toEqual([['r1', 2]])
    // Non-task tables (e.g. weekly output with a date field but no `due: true`) must never appear as late tasks.
    const logTable: Table = {
      id: 'log',
      name: 'Weekly output',
      one: 'Entry',
      icon: 'ChartNoAxesCombined',
      order: 2,
      by: 'iris',
      at: 1,
      views: [],
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'who', name: 'Who', type: 'person' },
        { id: 'on', name: 'Date', type: 'date' },
      ],
    }
    const logRows: Row[] = [
      { id: 'l1', table: 'log', order: 1, by: 'mateo', at: 1, made: 1, values: { name: 'Shows held', who: ['mateo'], on: '2026-11-20' } },
    ]
    expect(lateInDept([logTable], logRows, members, now)).toEqual([])
  })

  it('filters asks by dept menu and members, and wins by dept members', () => {
    const shows = dept('shows', { menu: [{ id: 'rota' }, { id: 'checks' }] })
    expect(asksForDept(shows, [{ id: 'a1', of: 'rota' }, { id: 'a2', of: 'money' }]).map((a) => a.id)).toEqual(['a1'])
    const allIds = new Set(['mateo', 'rosa'])
    expect(asksForDept(shows, [
      { id: 'a1', of: 'time', by: 'mateo' },
      { id: 'a2', of: 'time', by: 'rosa' },
      { id: 'a3', of: 'rota' },
    ], members, allIds).map((a) => a.id)).toEqual(['a1', 'a3'])
    const thanks: Thanks[] = [
      { id: 'w1', by: 'iris', to: ['mateo'], mark: 'heart', words: 'Great show', at: 10 },
      { id: 'w2', by: 'iris', to: ['rosa'], mark: 'heart', words: 'Fast reply', at: 20 },
    ]
    expect(winsForDept(thanks, members).map((w) => w.id)).toEqual(['w1'])
  })

  it('formats missing figures as dash, never fake zero', () => {
    expect(formatCount(null)).toBe('—')
    expect(formatCount(0)).toBe('0')
    expect(formatDelta(12, 10)).toEqual({ text: '+20%', trend: 'up' })
    expect(formatDelta(8, 10)).toEqual({ text: '-20%', trend: 'down' })
    // Waiting: the less the better.
    expect([formatDelta(12, 10, true), formatDelta(8, 10, true), formatDelta(10, 10, true)]).toEqual([{ text: '+20%', trend: 'down' }, { text: '-20%', trend: 'up' }, { text: '0%', trend: 'flat' }])
    expect(formatDelta(null, 10)).toBeUndefined()
    expect(formatDelta(5, 0)).toBeUndefined()
  })
})

describe('reordering, room states, pulse, and presets', () => {
  it('moves items cleanly without mutating the source array', () => {
    const src = ['a', 'b', 'c']
    expect(moveItem(src, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(src, 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveItem(src, 1, 1)).toEqual(['a', 'b', 'c'])
    expect(src).toEqual(['a', 'b', 'c'])
  })

  it('computes room state and company pulse totals', () => {
    expect(roomStateOf({ onNow: 0, waiting: 0, late: 0, members: 0 })).toBe('closed')
    expect(roomStateOf({ onNow: 0, waiting: 0, late: 0, members: 3 })).toBe('quiet')
    expect(roomStateOf({ onNow: 2, waiting: 1, late: 0, members: 3 })).toBe('busy')
    expect(roomStateOf({ onNow: 2, waiting: 0, late: 1, members: 3 })).toBe('needs')
    const pulse = companyPulse([
      { dept: dept('a'), members: 3, onNow: 2, waiting: 1, late: 0, openTasks: 4, hasHead: true, figure: '4', state: 'busy' },
      { dept: dept('b'), members: 2, onNow: 1, waiting: 3, late: 1, openTasks: 2, hasHead: false, figure: '—', state: 'needs' },
    ])
    expect(pulse).toEqual({ totalDepts: 2, totalOnNow: 3, totalWaiting: 4, totalLate: 1, issueCount: 1 })
  })

  it('provides clean English and Vietnamese presets', () => {
    expect(presetDrafts('agency', 'en').map((d) => d.name)).toEqual(['Shows', 'Outreach', 'Chat desk', 'Content', 'Talent care', 'Money and people'])
    expect(presetDrafts('agency', 'vi').map((d) => d.name)).toEqual(['Buổi diễn', 'Tìm người mới', 'Bàn trả lời', 'Nội dung', 'Chăm sóc nghệ sĩ', 'Tiền và nhân sự'])
    expect(presetDrafts('shop', 'en').length).toBe(5)
    expect(presetDrafts('workshop', 'en').length).toBe(4)
  })
})
