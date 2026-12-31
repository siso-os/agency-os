// origin: siso build (x50-bank). The shared contract of every Agency OS bank component: one status prop that tells the
// truth about the data (house rule 9), read-only, and the fixed list of edge cases every component ships a demo for.
import type { ComponentType } from 'react'
import { getLocale } from '@siso-blocks/ui'

/** What the data behind a component is doing. `stale` keeps the content and says why; the rest replace it. */
export type BosStatus = 'ready' | 'loading' | 'empty' | 'error' | 'stale' | 'offline' | 'forbidden'

/** Props every bank component takes. */
export interface BosCommon {
  /** What the data is doing (default ready). */
  status?: BosStatus
  /** One line on why: the empty reason, the error, how old stale data is, who can grant access. */
  why?: string
  /** Shown as Thử lại on error and offline. */
  onRetry?: () => void
  /** Shows values only: no inputs, no buttons that change anything. */
  readOnly?: boolean
  className?: string
}

export { EDGE_CASES, type EdgeCase } from './entry.ts'
import type { EdgeCase } from './entry.ts'

/** A component's demo: the component and one props object per edge case. `rtl` is drawn inside dir="rtl", `narrow`
 *  inside a 390 px frame. `Live` (optional) wraps it with state so the gallery can type into it. */
export interface BankDemo<P> {
  id: string
  Component: ComponentType<P>
  /** Called at render time, so words in the demo data follow the page language. */
  cases: () => Record<EdgeCase, P>
  Live?: ComponentType<{ base: P }>
  /** Fills the window (a sign-in page, a board): the showroom draws it edge to edge. */
  page?: boolean
}

export function defineDemo<P>(demo: BankDemo<P>): BankDemo<P> {
  return demo
}

/** Demo words in both languages, read when the demo renders. */
export const w = (vi: string, en: string): string => (getLocale() === 'en' ? en : vi)

export { BANK_JOBS, type BankJob, type BankEntry } from './entry.ts'
