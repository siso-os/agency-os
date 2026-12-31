// origin: siso build. Training belongs to the host workspace, including the identities behind receipts.
import type { Person } from '../base/model.ts'

export type Member = Person
export interface Track {
  code: string
  title: string
  summary: string
}
export interface Lesson extends Track {
  track: string
  version: number
  steps: readonly string[]
  role?: string
  team?: string
  required: boolean
  acknowledgment: boolean
}
export interface Attempt {
  staff: string
  lesson: string
  version: number
  startedAt: number
  checked: readonly number[]
  completedAt?: number
  acknowledgedVersion?: number
}
export interface Training {
  tracks: readonly Track[]
  lessons: readonly Lesson[]
  attempts: readonly Attempt[]
}

type Revision = Pick<Lesson, 'code' | 'version'>
export type Action =
  | { type: 'track'; track: Track }
  | { type: 'publish'; lesson: Lesson }
  | ({ type: 'step'; index: number; checked: boolean } & Revision)
  | ({ type: 'finish'; acknowledged: boolean } & Revision)

export const emptyTraining = (): Training => ({ tracks: [], lessons: [], attempts: [] })
