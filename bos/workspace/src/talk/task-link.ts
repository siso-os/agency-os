// A task stores just the id of the source. Always resolve words and files with the current reader's access.
import type { Box } from '../base/box.ts'
import type { Kind, Kinds, Row } from '../base/model.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { to } from '../base/words.ts'
import { putAway } from '../care/acts.ts'
import { dayAt, isDone, list } from '../fields/api.ts'
import { dueOf, tasksTable, whoOf } from '../mine/api.ts'
import { allows, limitsOf, pageOn } from '../roles/api.ts'
import { say, upFirst } from '../calendar/say.ts'
import { seesRoom } from './room-read.ts'

export type TaskLink = NonNullable<Row['fromMessage']>
export function original(box: Box, link: TaskLink) {
  const me = box.one('person', box.me)
  if (!me || me.left || me.access === 'guest') return
  const limits = limitsOf(box, me)
  const reads = (of: Kind, item: Kinds[Kind]): boolean => allows(box, limits, of, item, reads)
  if (link.of === 'message') {
    const message = box.one('message', link.id), room = message && box.one('room', message.room)
    if (!message || !room || !seesRoom(room, box.me) || !pageOn(box, 'talk') || !reads('room', room) || !reads('message', message)) return
    return { item: message, href: hrefOf(box, { of: 'room', id: room.id, at: message.id }), name: room.name, by: box.one('person', message.by)?.name ?? room.name, words: message.words, files: message.files }
  }
  const turn = box.one('turn', link.id), thread = turn && box.one('thread', turn.thread)
  if (!turn || turn.way !== 'in' || !thread || putAway(box, thread.id).has(turn.id) || me.may?.customers === 'never' || !pageOn(box, 'inbox') || !reads('thread', thread) || !reads('turn', turn)) return
  return { item: turn, href: to('inbox', thread.id, 'at', turn.id), name: thread.who.name, by: thread.who.name, words: [turn.words, turn.quoted].filter(Boolean).join('\n\n'), files: turn.files }
}

export function mayMakeTask(box: Box) {
  const me = box.one('person', box.me)
  return !!me && !me.left && me.access !== 'guest' && !box.still && pageOn(box, 'tables', me) && !!tasksTable(box.all('table'))
}

// One index per immutable row list, shared by all visible messages.
const linked = new WeakMap<Row[], Map<string, Row[]>>()
export function tasksFor(box: Box, rows: Row[], link: TaskLink) {
  let index = linked.get(rows)
  if (!index) {
    index = new Map()
    for (const row of rows) {
      if (!row.fromMessage || row.bin || row.erased) continue
      const key = row.fromMessage.of + '/' + row.fromMessage.id
      const entries = index.get(key) ?? []; entries.push(row); index.set(key, entries)
    }
    linked.set(rows, index)
  }
  const found = index.get(link.of + '/' + link.id)
  if (!found || !pageOn(box, 'tables')) return []
  return found.flatMap(row => {
    const table = box.one('table', row.table)
    if (!table) return []
    const person = whoOf(table), due = dueOf(table), day = due && row.values[due.id]
    const who = person && list(row.values[person.id]).map(id => box.one('person', id)?.name).filter(Boolean).join(', ')
    const when = typeof day === 'string' && day ? upFirst(say(dayAt(day), { weekday: 'long' })) : ''
    return [{ id: row.id, href: hrefOf(box, { of: 'row', id: row.id }), title: rowName(box, row.id), who, when, done: isDone(table, row) }]
  })
}
