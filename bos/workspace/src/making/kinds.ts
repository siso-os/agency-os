// origin: siso build. Kinds and menu metadata for Making (`make`). Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

export type MakeState = 'wait' | 'on' | 'done' | 'off'
/** One part in a production run: planned total `n`, actual `used`, broken/wasted `lost`, and whole-cent cost `cents`. */
export interface MakePartRun { row: string; n: number; used?: number; lost?: number; cents?: number }
/** One step in a production run's history. */
export interface MakeStep { to: MakeState; by: string; at: number; why?: string }
/** A production run: waiting, being made, done, or called off / taken back. */
export interface Make {
  id: string
  number: string
  /** The finished product row being made. */
  row: string
  /** Planned number of finished units. */
  n: number
  /** Actual good units finished. */
  done?: number
  /** Units broken or wasted during the run. */
  broken?: number
  note?: string
  /** Day it is wanted by ("YYYY-MM-DD"). */
  due?: string
  /** Person assigned to make it. */
  who?: string
  /** Store where parts come from and finished goods go (empty = main store). */
  store?: string
  state: MakeState
  parts: MakePartRun[]
  /** Total labour minutes for this run. */
  minutes?: number
  /** Labour cost in whole cents (hidden from roles without cost access). */
  labour?: number
  /** Total batch cost (parts + labour) in whole cents (hidden from roles without cost access). Omitted when any part cost is unknown. */
  cost?: number
  /** Part row ids that had no known cost when this run finished. */
  unknown?: string[]
  /** Finished batch id written on completion. */
  batch?: string
  steps: MakeStep[]
  by: string
  at: number
}

export const making = defineModuleKinds({
  id: 'making',
  page: { few: true, group: 'shelf', sideGroup: 'shelf', after: 'stock' },
  kinds: {
    make: kind<Make>('rows', { href: (id) => to('making', id), name: (one) => one.number }),
  },
})
