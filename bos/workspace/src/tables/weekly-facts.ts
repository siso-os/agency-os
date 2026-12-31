// origin: siso build. Only dated completions, currently overdue tasks, recorded time and a recorded budget.
import type { Box } from '../base/box.ts'
import { hm } from '../time/hours.ts'
import { dayIn, MINUTE, zoneOf } from '../base/clock.ts'
import { rowName } from '../base/links.ts'
import type { Row } from '../base/model.ts'
import { to } from '../base/words.ts'
import { doneOf, figureWords, isDone, reach } from '../fields/api.ts'
import { dueOf, tasksTable } from '../mine/api.ts'
import { allows, limitsOf, seesCell } from '../roles/api.ts'
import type { Project } from './weekly.ts'

export type Fact = { key: string; line: string; sources: { title: string; href: string }[] }
const link = (box: Box, row: Row, title = rowName(box, row.id)) => ({ title, href: to('tables', row.table, 'row', row.id) })
export function weeklyFacts(box: Box, project: Project, now: number, vi: boolean): Fact[] {
  const { row, latest } = project, table = box.one('table', row.table), since = latest?.at ?? row.made
  if (!table || !project.lead) return []
  const limits = limitsOf(box, box.one('person', box.me)), today = dayIn(now, zoneOf(box)), facts: Fact[] = []
  const visible = (one: Row, key: string) => seesCell(box, limits, one.table, key, one)
  const tasks = tasksTable(box.all('table')), due = tasks && dueOf(tasks), state = tasks && doneOf(tasks)
  const finished: Row[] = [], late: Row[] = []
  if (tasks && state) {
    const links = tasks.fields.filter(f => f.type === 'link' && f.to === table.id)
    for (const task of box.all('row')) {
      if (task.table !== tasks.id || task.bin || task.erased || !allows(box, limits, 'row', task, (of, item) => !!box.one(of, item.id))) continue
      if (!visible(task, state.field.id) || !links.some(f => { const ids = task.values[f.id]; return Array.isArray(ids) && ids.includes(row.id) && visible(task, f.id) })) continue
      const date = due && task.values[due.id]
      if (isDone(tasks, task)) {
        if (task.done && task.done > since && task.done <= now) finished.push(task)
      } else if (due && visible(task, due.id) && typeof date === 'string' && /^\d{4}-\d\d-\d\d/.test(date) && date.slice(0, 10) < today) late.push(task)
    }
  }
  for (const [key, list, english, vn] of [['finished', finished, 'finished', 'đã xong'], ['late', late, 'overdue', 'quá hạn']] as const) {
    if (!list.length) continue
    const line = list.length + (vi ? ' việc ' + vn : (list.length === 1 ? ' task ' : ' tasks ') + english)
    facts.push({ key, line, sources: list.map(task => link(box, task)) })
  }
  const ids = reach(box, row.id)
  let elapsed = 0
  for (const shift of box.all('shift')) {
    if (!shift.on || !ids.has(shift.on) || !shift.end || shift.end > now || shift.end <= since) continue
    // No time of day for a break. A shift crossing the boundary with a break cannot be apportioned.
    if (shift.start < since && shift.rest) continue
    elapsed += Math.max(0, shift.end - Math.max(shift.start, since) - (shift.rest ?? 0) * MINUTE)
  }
  if (elapsed >= MINUTE) {
    const hours = hm(Math.floor(elapsed / MINUTE))
    const line = vi ? 'Đã ghi ' + hours : hours + ' clocked'
    facts.push({ key: 'hours', line, sources: [link(box, row, project.name + ' · ' + line)] })
  }
  const money = (id: string) => table.fields.find(f => f.type === 'money' && f.id === id && visible(row, f.id))
  const spent = money('spent'), budget = money('budget'), currency = box.one('house', 'house')?.currency
  const a = row.values.spent, b = row.values.budget
  if (spent && budget && (spent.currency ?? currency) === (budget.currency ?? currency) && typeof a === 'number' && Number.isFinite(a) && typeof b === 'number' && Number.isFinite(b)) {
    const amount = figureWords(box, spent, a), limit = figureWords(box, budget, b)
    facts.push({ key: 'budget', line: vi ? 'Đã chi đến nay ' + amount + ' / ' + limit : 'Spent to date ' + amount + ' of ' + limit,
      sources: [link(box, row, spent.name + ' · ' + amount), link(box, row, budget.name + ' · ' + limit)] })
  }
  return facts
}
