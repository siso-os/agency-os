// origin: siso build. Catalogue entry for RecordGrid. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

export const GRID_ENTRIES: BankEntry[] = [
  {
    id: 'record-grid',
    name: 'RecordGrid',
    job: 'stock',
    summary: 'An editable spreadsheet grid for 100,000 rows and 60 columns: type straight into cells, copy and paste blocks from spreadsheets, undo 100 steps safely, group with totals, and edit as a clean form on a phone.',
    use_when: [
      'A stock list, price sheet, time log or ledger where staff edit many cells in a row without opening dialogs.',
      'Large tables with pinned leading columns, keyboard speed, copy/paste from spreadsheets, and conflict-safe saves.',
    ],
    avoid_when: [
      'Read-only list screens with no inline editing: DataTable or WorkList.',
      'Single record forms with a few fields: a form page.',
    ],
    origin: 'siso build (virtualized prefix-sum grid, pure keyboard state machine, safe undo, ordered optimistic save queue; DataTable visual tokens)',
    files: [
      'bos/src/grid/record-grid.tsx',
      'bos/src/grid/cell-render.tsx',
      'bos/src/grid/keyboard.ts',
      'bos/src/grid/virtualizer.ts',
      'bos/src/grid/history.ts',
      'bos/src/grid/clipboard.ts',
      'bos/src/grid/saving.ts',
      'bos/src/grid/types.ts',
      'bos/src/grid/grid.css',
    ],
  },
]
