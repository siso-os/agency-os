// origin: siso build. The kinds of data Whiteboards keeps (`board`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** A whiteboard. Each thing drawn has its own key, so two people draw on one board and both keep their work. */
export interface Board { id: string; title: string; icon?: string; by: string; at: number; made: number; drawn: Record<string, Record<string, unknown>>; /** Pictures put on it: `kept:<id>` in the source's files, or an address. */ pictures?: Record<string, { type: string; url: string; at: number }>
  /** Who drew on it, and when they last did. */
  hands?: Record<string, number>; star?: boolean; locked?: boolean; bin?: number; /** Optional cover key (`ground:<name>` or picture address). */ cover?: string }

export const boards = defineModuleKinds({
  id: 'boards',
  page: { part: 'boards', group: 'keep', after: 'tables' },
  finds: true,
  kinds: {
    board: kind<Board>('boards', { href: (id) => to('boards', id) }),
  },
})
