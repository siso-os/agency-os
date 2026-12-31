// origin: siso build. Commands on a task use the table's fields and the same edits as its record page.
import { CalendarDays, CircleDot, UserRound } from 'lucide-react'
import type { Box } from '../base/box.ts'
import { hrefOf } from '../base/links.ts'
import { same } from '../base/merge.ts'
import type { Change, Field, Row, Table } from '../base/model.ts'
import { doneOf, empty, isDay, list, onDay, say, setValue } from '../fields/api.ts'
import { copyLink } from '../find-link.ts'
import type { FindAction, FindResult } from '../modules.tsx'
import { limitsOf, pageOn, stopped } from '../roles/api.ts'
import { canUndo } from './undo.ts'
import { dueOf, tasksTable, whoOf } from './work.ts'

export function taskActions(box: Box, row: Row, table: Table, lang: 'en' | 'vi'): FindAction[] {
  const me = box.one('person', box.me), vi = lang === 'vi', id = row.id
  const t = (en: string, vn: string) => vi ? vn : en
  const changed = t('Task changed. Check it again.', 'Việc đã thay đổi. Hãy kiểm tra lại.')
  const visible = () => {
    if (!me || box.me !== me.id || row.bin || row.erased) return false
    const actor = box.one('person', me.id)
    return !!actor && !actor.left && pageOn(box, 'tables') && same(box.one('row', id), row) &&
      same(box.one('table', row.table), table) && tasksTable(box.all('table'))?.id === table.id
  }
  if (!me || !visible()) return []
  const copy = copyLink(hrefOf(box, { of: 'row', id }), vi, () => !!visible())
  if (box.still || me.access === 'guest') return [copy]
  const allowed = (field: Field, value: string) => {
    const now = { ...row, by: box.me, values: { ...row.values, [field.id]: value } }
    const actor = box.one('person', box.me)
    return actor && !actor.left && actor.access !== 'guest' && !stopped(box, actor, limitsOf(box, actor), 'row', row, now, () => true)
  }
  const rule = table.assignment, due = dueOf(table), state = doneOf(table)?.field
  const owner = rule ? table.fields.find(one => one.type === 'person' && one.id === rule.field) : whoOf(table)
  const available = (who: string) => { const person = box.one('person', who); return person && !person.left && !person.agent && person.access !== 'guest' }
  async function edit(field: Field, value: string, words: string): Promise<FindResult> {
    if (box.still || !visible() || !allowed(field, value) || (field === owner && !available(value))) throw Error(changed)
    const step: Change[] = [], off = box.heed(changes => step.push(...changes))
    // Only capture this synchronous edit (including a repeat). Other saves may finish while we wait.
    try { setValue(box, row, field.id, value) } finally { off() }
    const saved = await box.settled()
    if (saved.state === 'refused') throw Error(saved.why)
    if (!step.length || box.one('row', id)?.values[field.id] !== value) throw Error(changed)
    return { words: saved.state === 'waiting' ? t('Waiting for connection', 'Đang chờ kết nối') : words, undo: async () => {
      const actor = box.one('person', box.me), current = box.one('row', id)
      if (!actor || actor.left || actor.access === 'guest' || actor.id !== me?.id || box.still || !pageOn(box, 'tables') || current?.values[field.id] !== value) throw Error(changed)
      const before = { ...current, values: { ...current.values, [field.id]: row.values[field.id] } }
      if (stopped(box, actor, limitsOf(box, actor), 'row', current, before, () => true)) throw Error(t('You can no longer edit this task', 'Bạn không còn quyền sửa việc này'))
      // Completing a recurring task can also create the next one. Never undo half a repeat.
      if (!canUndo(box, step)) throw Error(changed)
      const back = box.takeBack(step), result = await box.settled()
      if (result.state === 'refused') throw Error(result.why)
      if (back.length !== step.length) throw Error(changed)
      return result.state === 'waiting' ? t('Waiting for connection', 'Đang chờ kết nối') : t('Undone', 'Đã hoàn tác')
    } }
  }
  // Nobody has to open the task to see what it is now.
  const now = (field: Field) => empty(row.values[field.id]) ? undefined : say(box, table, row, field)
  const actions: FindAction[] = []
  if (owner && empty(row.values[owner.id]) && allowed(owner, me.id) && available(me.id)) {
    actions.push({ id: 'claim', icon: UserRound, label: t('Assign to me', 'Nhận việc'), primary: true, run: () => edit(owner, me.id, t('Assigned to you', 'Đã giao cho bạn')) })
  }
  if (state) {
    const choices = (state.options ?? []).filter(one => one.id !== row.values[state.id] && allowed(state, one.id))
      .map(one => ({ id: one.id, label: one.label, run: () => edit(state, one.id, one.label) }))
    if (choices.length) actions.push({ id: 'status', icon: CircleDot, detail: now(state), label: t('Change status', 'Đổi trạng thái'), choices: () => choices })
  }
  if (owner) {
    const had = list(row.values[owner.id]), can = (who: string) => !had.includes(who) && available(who) && allowed(owner, who)
    if (box.all('person').some(one => can(one.id))) actions.push({ id: 'assign', icon: UserRound, detail: now(owner), label: t('Assign to…', 'Giao cho…'),
      choices: () => box.all('person').filter(one => can(one.id)).map(one => ({ id: one.id, who: one.id, label: one.name, detail: one.role, run: () => edit(owner, one.id, t('Assigned to ', 'Đã giao cho ') + one.name) })) })
  }
  // Ask about a changed cell, even when the current day is already filled in.
  if (due && allowed(due, String(row.values[due.id] ?? '') + ' ')) {
    actions.push({ id: 'due', icon: CalendarDays, detail: now(due), label: t('Due date', 'Hạn chót'), date: String(row.values[due.id] ?? '').slice(0, 10), run: async day => {
      if (!isDay(day)) throw Error(t('Choose a valid date', 'Chọn ngày hợp lệ'))
      return edit(due, onDay(row.values[due.id], day), t('Due date updated', 'Đã đổi hạn chót'))
    } })
  }
  return [...actions, copy]
}
