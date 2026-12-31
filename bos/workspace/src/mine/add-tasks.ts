import type { Box } from '../base/box.ts'
import type { Change, Row } from '../base/model.ts'
import type { Read } from './read.ts'
import { canUndo } from './undo.ts'
import { jot, tasksTable } from './work.ts'

declare module '../base/kind.ts' {
  interface RowFields {
    /** A reference only. The original words and attachments stay with the conversation. */
    fromMessage?: { of: 'message' | 'turn'; id: string }
  }
}

export interface MessageOrigin { link: NonNullable<Row['fromMessage']>; available: () => boolean }

/** Take back just this addition, even if something unrelated was done while it was saving. */
export async function addTasks(box: Box, tasks: Read[], changed: string, origin?: MessageOrigin) {
  const actor = box.me, available = (id: string) => {
    const person = box.one('person', id)
    return person && !person.left && person.access !== 'guest'
  }
  if (origin && !origin.available()) throw Error(changed)
  if (box.still || !available(actor) || !tasksTable(box.all('table')) || !tasks.length ||
    tasks.some(one => !one.title.trim() || one.which || (!one.day && one.time !== undefined) || !one.who.every(available))) throw Error(changed)
  const rows: Row[] = [], step: Change[] = [], off = box.heed(changes => step.push(...changes))
  try {
    box.together(() => {
      for (const task of tasks) {
        const row = jot(box, { ...task, title: task.title.trim() })!
        if (origin) box.patch('row', row.id, { fromMessage: origin.link })
        rows.push(row)
      }
    })
  } finally { off() }
  const saved = await box.settled()
  if (saved.state === 'refused') throw Error(saved.why)
  if (!step.length) throw Error(changed)
  return { rows, waiting: saved.state === 'waiting', undo: async () => {
    if (box.still || box.me !== actor || !available(actor) || !canUndo(box, step)) throw Error(changed)
    const taken = box.takeBack(step), result = await box.settled()
    if (result.state === 'refused') throw Error(result.why)
    if (taken.length !== step.length) throw Error(changed)
    return result.state
  } }
}

export type SavedTasks = Awaited<ReturnType<typeof addTasks>>
