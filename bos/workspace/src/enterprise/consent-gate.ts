// A message or a job waits in a queue, and the person says no in the meantime. So the yes is asked for again at the last
// moment, from where it is kept, and never read from the job.
import { clock, idOf, must } from './refusal.ts'

/** What a place asks for at the least, from nothing special to not at all. */
const LEVELS = ['notice', 'opt_in', 'double_opt_in', 'blocked'] as const
export type Level = (typeof LEVELS)[number]
/** Region code to the least it asks for. A region that is not in here is blocked. */
export type GeoFloor = Readonly<Record<string, Level>>

/** The person's standing now. `revokedAt` stays when they say yes again later. */
export type Consent = Readonly<{ level: Exclude<Level, 'blocked'>; purposes: readonly string[]; givenAt: number; revokedAt?: number; expiresAt?: number }>
export type GatedJob = Readonly<{ id: string; person: string; purpose: string; queuedAt: number }>
export type Live = Readonly<{
  /** Both read the store of record at the moment of asking. No cache. */
  consent(person: string): Promise<Consent | null>
  region(person: string): Promise<string | null>
  now(): number
}>

export type Why = 'no_consent' | 'revoked' | 'expired' | 'wrong_purpose' | 'given_after_queue' | 'region_unknown' | 'region_blocked' | 'below_floor' | 'unreadable'
export type Verdict = Readonly<{ go: true } | { go: false; why: Why; /** Try again later: nobody said no, we could not find out. */ retry: boolean }>

const no = (why: Why, retry = false): Verdict => ({ go: false, why, retry })
const rank = (level: Level) => LEVELS.indexOf(level)

/** The rule itself, on facts that were just read. */
export function judge(job: GatedJob, facts: { consent: Consent | null; region: string | null; now: number }, floor: GeoFloor): Verdict {
  const { consent, region, now } = facts
  if (!region) return no('region_unknown')
  const least = Object.hasOwn(floor, region) ? floor[region]! : 'blocked'
  if (least === 'blocked' || rank(least) < 0) return no('region_blocked')
  if (!consent) return no('no_consent')
  if (consent.revokedAt !== undefined && consent.revokedAt >= consent.givenAt) return no('revoked')
  // They said no while this waited, and yes again later. The new yes is for what comes after it, not for this one.
  if (consent.revokedAt !== undefined && consent.revokedAt >= job.queuedAt) return no('revoked')
  if (consent.givenAt > job.queuedAt) return no('given_after_queue')
  if (consent.expiresAt !== undefined && now >= consent.expiresAt) return no('expired')
  if (!consent.purposes.includes(job.purpose)) return no('wrong_purpose')
  return rank(consent.level) < rank(least) ? no('below_floor') : { go: true }
}

export async function recheck(job: GatedJob, live: Live, floor: GeoFloor): Promise<Verdict> {
  idOf(job.id, 'job'); idOf(job.person, 'person'); clock(job.queuedAt, 'queuedAt')
  try {
    // The region first and the consent last, so the yes is the freshest thing known.
    const region = await live.region(job.person), consent = await live.consent(job.person)
    return judge(job, { region, consent, now: clock(live.now()) }, floor)
  } catch { return no('unreadable', true) }
}

export type Outcome = Readonly<{ job: string; state: 'done'; steps: number } | { job: string; state: 'aborted'; why: Why; retry: boolean; /** Steps that had run by then. */ steps: number }>

/** Runs a job's steps (one message each, say) and asks again before every one. A no stops it there; what has gone out is said.
 *  An error of a step itself is thrown as it is: that is no matter of consent. */
export async function runGated(job: GatedJob, steps: readonly (() => Promise<void>)[], live: Live, floor: GeoFloor): Promise<Outcome> {
  must(steps.length > 0, 'NOTHING_TO_DO', 'A job without steps')
  let done = 0
  for (const step of steps) {
    const verdict = await recheck(job, live, floor)
    if (!verdict.go) return { job: job.id, state: 'aborted', why: verdict.why, retry: verdict.retry, steps: done }
    await step()
    done += 1
  }
  return { job: job.id, state: 'done', steps: done }
}
