// origin: siso build. What a page is told of how the server stands: what is wrong now, when anything was last looked at, and what else is watched.
import type { Two } from '../keys/services.ts'
import type { CopySaid } from './copies.ts'
import type { OffsiteSaid } from './offsite.ts'
import type { Before, Tried } from './ladder.ts'
import type { Saw } from './saw.ts'
import type { Alarm, Level } from './level.ts'

/** Something that is wrong as long as it stands here. `job`: which of the jobs it is, `thing`: which of the things that report here. */
export interface Wrong { id: string; kind: Alarm; level: Level; name: Two; line: Two; page: string; since: number; job?: string; thing?: string; /** When it was said, how often, and when it is said again. */ told?: number; times: number; next: number; /** Somebody has seen it: it is left alone for a day, for everybody. */ seen?: Seen
  /** What was tried, the oldest first (`ladder.ts`). */ tried?: Tried[]; /** Who has it now. */ has?: { kind: 'machine' | 'agent' | 'person'; who?: string }; /** What helped the last time. */ before?: Before }
export interface Seen { by: string; at: number }
/** Something elsewhere that has to report here every so often: `address` is what it calls. */
export interface Thing { id: string; name: string; every: number; last?: number; late: boolean; address: string }
/** Who hears it when the whole machine is off. Never its address: a word that opens it may stand in there. */
export interface Outside { /** This server can call one at all. */ can: boolean; on: boolean; host?: string; last?: number; ok?: boolean; /** `asleep`: it answers, and has not looked for long. */ why?: 'quiet' | 'asleep'; /** What it sees, when it is ours. */ saw?: Saw }
/** `now`: the clock of the server when it said so. `looked`: when anything was last looked at. */
export interface Watching { now: number; looked: number; wrong: Wrong[]; things: Thing[]; copies: CopySaid; offsite?: OffsiteSaid; outside: Outside; /** What an uptime service may ask, from anywhere. */ alive?: string }
export interface WatchSource {
  look(): Promise<Watching>
  /** Whom to call; nobody, with nothing in it. It is called at once, and kept when it answers. */
  outside(address: string): Promise<Watching>
  try(): Promise<Watching>
  add(name: string, every: number): Promise<Watching>
  end(id: string): Promise<Watching>
  /** Somebody has seen these: nobody is told again for a day. */
  seen(ids: string[]): Promise<Watching>
  /** The server makes a backup, looks at it and says how all stands. */
  copy(): Promise<Watching>
}
/** How often something may be said to report. */
export const OFTENS = [900_000, 3_600_000, 21_600_000, 86_400_000, 604_800_000] as const
export const MOST_THINGS = 40
