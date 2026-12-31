// origin: siso build. The one place that keeps how long somebody was in the app: a row for each day, with its minutes, its first and its
// last moment. No page, no key, no word of what they did. There is no way in here to ask for more than one person at a time, so no list of
// people by hours can be made of it, for an owner either.
import { KEPT, firstKept, type ActiveDay, type MyDays } from '../days/days.ts'
import type { Keep, Run } from './sql.ts'

/** A minute is counted once, however many windows say it: the next one has to be this much later. */
const APART = 50_000
export const layDays = (run: Run) => {
  run('CREATE TABLE IF NOT EXISTS active_day (person TEXT NOT NULL, day TEXT NOT NULL, minutes INTEGER NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, PRIMARY KEY (person, day)) WITHOUT ROWID')
  run('CREATE TABLE IF NOT EXISTS active_share (person TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID')
}
const rows = (run: Run, person: string): ActiveDay[] => [...run('SELECT day, minutes, first_at, last_at FROM active_day WHERE person = ? ORDER BY day DESC LIMIT ?', person, KEPT)].reverse().map((one) => ({ day: String(one.day), minutes: Number(one.minutes), first: Number(one.first_at), last: Number(one.last_at) }))
const sharedAt = (run: Run, person: string) => { for (const one of run('SELECT at FROM active_share WHERE person = ?', person)) return Number(one.at); return null }
export const wipeDays = (run: Run, person: string) => { run('DELETE FROM active_day WHERE person = ?', person); run('DELETE FROM active_share WHERE person = ?', person) }

export function openDays(keep: Pick<Keep, 'beside'>) {
  return {
    /** `today`: the day it is where they are. */
    beat: (person: string, today: string, now: number) => keep.beside((run) => {
      let had = false; for (const _ of run('SELECT 1 FROM active_day WHERE person = ? AND day = ?', person, today)) had = true
      // A minute that began before midnight was counted then: the new day waits for its own.
      if (!had) { for (const one of run('SELECT MAX(last_at) AS at FROM active_day WHERE person = ?', person)) if (one.at !== null && now - Number(one.at) < APART) return; run('INSERT INTO active_day (person, day, minutes, first_at, last_at) VALUES (?, ?, 1, ?, ?)', person, today, now, now); run('DELETE FROM active_day WHERE day < ?', firstKept(today)); return }
      run('UPDATE active_day SET minutes = MIN(minutes + 1, 1440), last_at = ? WHERE person = ? AND day = ? AND ? - last_at >= ?', now, person, today, now, APART)
    }),
    mine: (person: string): Promise<MyDays> => keep.beside((run) => ({ days: rows(run, person), shared: sharedAt(run, person) })),
    /** Null when they do not share it, and when there is nobody of that name: it says the same. */
    of: (person: string): Promise<ActiveDay[] | null> => keep.beside((run) => (sharedAt(run, person) === null ? null : rows(run, person))),
    share: (person: string, on: boolean, now: number) => keep.beside((run) => { if (on) run('INSERT INTO active_share (person, at) VALUES (?, ?) ON CONFLICT(person) DO NOTHING', person, now); else run('DELETE FROM active_share WHERE person = ?', person) }),
    /** Whoever is gone takes all of it with them. */
    wipe: (people: Iterable<string>) => keep.beside((run) => { for (const one of people) wipeDays(run, one) }),
  }
}
