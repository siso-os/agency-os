// origin: siso build. What people agreed in a page and who does it: unfinished lines that name somebody become tasks, once.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { dayFrom, jot, tasksTable, whoOf } from '../mine/api.ts'
import { limitsOf, pageOn, tableLot } from '../roles/api.ts'
import { linesOf, type Block } from './write.ts'

export interface Agreement { block: string; title: string; who: string[]; day?: string; from?: string }
export function agreements(blocks: Block[], today: string): Agreement[] {
  const result: Agreement[] = []
  let from: string | undefined, decisions = false
  for (const block of blocks) {
    if (!Array.isArray(block.content)) continue
    if (block.type === 'callout') {
      const first = block.content[0]
      if (first?.type === 'link' && first.href.startsWith('#/calendar/')) {
        try { from = decodeURIComponent(first.href.slice('#/calendar/'.length)) } catch { from = undefined }
      }
    }
    if (block.type === 'heading') decisions = /^(Decided|Đã chốt|Who does what|Ai làm gì|We said we would|Đã hứa với nhau)$/i.test(linesOf([block])[0]!.text)
    if (!(block.type === 'checkListItem' || (decisions && block.type === 'bulletListItem')) || block.props?.checked) continue
    const ids: string[] = []
    for (const bit of block.content) if (bit.type === 'mention' && bit.props.of === 'person') ids.push(bit.props.id)
    if (!ids.length || block.content.some(bit => bit.type === 'mention' && bit.props.of === 'row')) continue
    const title = linesOf([block])[0]!.text.replace(/^[\s:–—-]+|[\s:–—-]+$/g, '').trim()
    if (title) result.push({ block: block.id, ...dayFrom(title, { day: today, minute: 0 }), who: [...new Set(ids)], from })
  }
  return result
}

/** What is agreed on this page with people who still work here. */
export const agreedIn = (box: Box, blocks: Block[]) => agreements(blocks, dayIn(Date.now(), zoneOf(box))).filter((item) => item.who.every((id) => { const person = box.one('person', id); return !!person && !person.left && person.access !== 'guest' }))

export function canAssign(box: Box) {
  const me = box.one('person', box.me), table = tasksTable(box.all('table'))
  return !!me && !me.left && me.access !== 'guest' && !me.talent && !box.still && pageOn(box, 'tables') && !!table && !!whoOf(table) &&
    limitsOf(box, me).every(({ roles, withheld }) => !withheld?.includes('tables.' + table.id + '.add') &&
      roles.some(role => { const lot = tableLot(role, table.id); return lot.sees !== 'none' && lot.add }))
}

export function createTasks(box: Box, items: Agreement[]) {
  const table = tasksTable(box.all('table')), owner = table && whoOf(table)
  if (!table || !owner || !canAssign(box) || !items.length) return []
  const created: { block: string; row: string }[] = []
  box.together(() => {
    for (const item of items) {
      const people = item.who.map(id => box.one('person', id))
      if (!people.length || people.some(person => !person || person.left || person.access === 'guest')) continue
      const previous = item.from && box.all('row').find(row => !row.bin && row.table === table.id && row.from === item.from &&
        rowName(box, row.id) === item.title && JSON.stringify(row.values[owner.id]) === JSON.stringify(item.who))
      const row = previous || jot(box, { title: item.title, who: item.who, day: item.day, table: table.id, values: {}, marks: [] }, { from: item.from })
      if (row) created.push({ block: item.block, row: row.id })
    }
  })
  return created
}
