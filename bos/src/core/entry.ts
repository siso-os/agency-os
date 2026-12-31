// origin: siso build (x50-bank). The bank's catalogue shapes, with no imports, so node scripts and the root tsc read
// the catalogue without pulling React in.

/** Every edge case a component demonstrates (docs/BANK.md). The bank test fails if one is missing. */
export const EDGE_CASES = [
  'ready', 'loading', 'empty', 'error', 'stale', 'offline', 'forbidden', 'readOnly',
  'longText', 'huge', 'negative', 'zero', 'manyItems', 'rtl', 'narrow',
] as const
export type EdgeCase = (typeof EDGE_CASES)[number]

/** The business jobs the bank is grouped by. */
export const BANK_JOBS = ['money', 'documents', 'stock', 'people', 'customers', 'operations', 'analytics', 'charts', 'ai', 'game', 'pages', 'access', 'profile', 'backdrops', 'boards', 'together', 'account', 'shop', 'forms', 'control'] as const
export type BankJob = (typeof BANK_JOBS)[number]

/** One bank entry (bos/docs/bank.json). Props are read from the component's `<Name>Props` interface by
 *  bos/bin/bank-json.mjs, so they never drift from the code. */
export interface BankEntry {
  /** kebab-case id; the UI Hub id is `siso:bos-<id>`, the gallery anchor `/bank#<id>`. */
  id: string
  /** The exported component name. */
  name: string
  job: BankJob
  /** One sentence: what it shows and does. */
  summary: string
  use_when: string[]
  avoid_when: string[]
  /** Where the idea came from: UI Hub ids, product paths, Evil Charts, a partner's ERP. */
  origin: string
  /** Source files, repo-relative. */
  files: string[]
}

/** One prop of a screen part, for the catalogue. */
export interface PropDoc { name: string; type: string; required?: boolean; note?: string }

/** A screen part (`src/parts`): what screens are put together from. It takes words and data as props and has no demo of
 *  every edge case, so it is listed apart from the bank. */
export interface PartEntry extends Omit<BankEntry, 'job'> {
  import: string
  props: PropDoc[]
  states: string[]
}
