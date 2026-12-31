// origin: siso build. The board's and the ordered list's entries in the bank's catalogue. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

const files = (id: string) => [`bos/src/moves/${id}.tsx`, 'bos/src/moves/lift.ts', 'bos/src/moves/moves.css']
export const MOVES_ENTRIES: BankEntry[] = [
  { id: 'stage-board', name: 'StageBoard', job: 'operations', summary: 'Work standing in its stages side by side, with each stage\'s count, limit and sum. Carry a card with a mouse, a held finger or the keys, or send it from its menu; a stage that will not take it says why.',
    use_when: ['Deals, jobs, orders, repairs, applications: anything that moves through three to seven stages.', 'Seeing where work piles up.'], avoid_when: ['Stages nobody moves by hand: StageFlow.', 'Work with dates: CalendarBoard.'],
    origin: 'siso build; the usual kanban shape (kibo-ui kanban read for its cases, MIT), engine written new without a drag library', files: files('stage-board') },
  { id: 'sort-list', name: 'SortList', job: 'operations', summary: 'A list whose order means something. Take a row by its grip, or focus the grip and use the keys; the new order comes back whole.',
    use_when: ['What to do first, what stands on top of the shop, the steps of a job, the columns of a table.'], avoid_when: ['An order the figures decide: sort a DataTable.'],
    origin: 'the shape of a hand-picked sortable list (idea only, written from its picture)', files: files('sort-list') },
]
