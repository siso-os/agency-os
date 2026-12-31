// origin: siso build. The front door of my day: which table holds the tasks, and the list that asks before it adds them.
import { late } from '../base/late.ts'
export { dueOf, jot, tasksTable, whoOf } from './work.ts'
export { dayFrom } from './batch.ts'

/** Comes when somebody first asks for tasks from a message, so a page that only counts tasks stays light. */
export const MessageReview = late(() => import('./speak.tsx').then((all) => ({ default: all.MessageReview })), 'large')
