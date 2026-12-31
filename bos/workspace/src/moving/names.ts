// origin: siso build. What the page and the server say to each other about moving a business in. Nothing in here needs a server.
import type { WentBack } from './back.ts'
import type { Report } from './move.ts'
import type { Undone } from './undo.ts'

export type MoveDoes = 'look' | 'copy' | 'in' | 'undo' | 'back' | 'changes'
/** What a look would do. Only what was looked at and was right may be done after it. */
export type Looked =
  | { what: 'in'; at: number; ok: boolean; words?: string; /** Lines the owner said may stay out: "order/1041". */ leave: string[]; report?: Report }
  | { what: 'undo'; at: number; ok: boolean; words?: string; /** What is used here stays. */ keep: boolean; undone?: Undone }
export interface Did { what: 'in' | 'undo' | 'back'; at: number; ok: boolean; words?: string; /** The server was stopped in the middle, so nobody saw how it ended. */ stopped?: boolean; /** The copy of just before it. */ copy?: string; report?: Report; undone?: Undone }
export interface MovingNow {
  file: { name: string; mark: string; bytes: number; size: number } | null
  doing: { what: MoveDoes; since: number } | null
  look: Looked | null
  last: Did | null
  /** What was brought in last and not taken back since. */ came: { source: string; at: number } | null
  /** Copies made here before something was written, the newest first. */ copies: { name: string; at: number }[]
  /** Everything that is new here since, for the system it came from. */ changes: { at: number; bytes: number; words?: string; back?: WentBack } | null
}
export interface MovingSource {
  /** `null`: this server has no such desk, or it is not yours. */ look(): Promise<MovingNow | null>
  /** One piece of the file. `at` nought begins a new one. */ piece(of: { name: string; mark: string; size: number }, at: number, bytes: Blob): Promise<MovingNow>
  drop(): Promise<MovingNow>
  would(what: 'in' | 'undo', how: { leave?: string[]; keep?: boolean }): Promise<MovingNow>
  does(what: 'in' | 'undo' | 'back', copy?: string): Promise<MovingNow>
  changes(): Promise<MovingNow>
  /** Where the file of changes lies. */ readonly file: string
}
/** A file goes up in pieces, because a proxy in front may refuse a large one. */
export const PIECE = 8 * 1024 * 1024
/** The server steps aside for a moment while a business comes in: this is what it says meanwhile. */
export interface Aside { moving: true; why: string }
