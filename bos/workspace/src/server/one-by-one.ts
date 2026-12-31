// origin: siso build. Morning papers, reports and alarms go to one person after another. What somebody gets is worked out beside everybody's
// saves, out of what they may see just then. Only what comes of it is written in a turn, and between two people the server is free.
import type { Box } from '../base/box.ts'
import type { Alarm, Digest, Kind, Person } from '../base/model.ts'
import { runReports, type OutMail } from '../numbers/send.ts'
import { bring, comesNow } from '../paper/boy.ts'
import { isBigKind, type BigKind } from './big-tables.ts'
import { patiently } from './their-box.ts'

type Write = (on: Box) => void
/** The business to read. What is written to it is noted down, to be done in a turn. `lists`: these instead of its own. */
export function noting(box: Box, lists: Partial<Record<Kind, () => readonly unknown[]>> = {}): { box: Box; writes: Write[] } {
  const writes: Write[] = []
  let into = writes
  const group = (how: 'together' | 'quietly') => <T>(run: () => T): T => {
    const was = into, mine: Write[] = into = []
    try { return run() } finally { into = was; if (mine.length) was.push((on) => { on[how](() => { for (const one of mine) one(on) }) }) }
  }
  const own = Object.create(box, Object.fromEntries(Object.entries({
    all: ((of: Kind) => lists[of]?.() ?? box.all(of)) as Box['all'],
    put: ((of, item) => { into.push((on) => { on.put(of, item) }); return item }) as Box['put'],
    patch: ((of, id, part) => { into.push((on) => { on.patch(of, id, part) }) }) as Box['patch'],
    drop: ((of, id) => { into.push((on) => { on.drop(of, id) }) }) as Box['drop'],
    together: group('together'),
    quietly: group('quietly'),
  }).map(([name, value]) => [name, { value }]))) as Box
  return { box: own, writes }
}

/** Something that is another one as soon as anything of a long list was written. An alarm asks only that of the whole business. Who looks into it gets an error and no empty list. */
export function longMarks() {
  const shut = () => { throw new Error('A long list of the whole business is not read for a report.') }
  const mark = () => new Proxy([] as unknown[], { get: shut, has: shut, ownKeys: shut, getOwnPropertyDescriptor: shut }), marks = new Map<BigKind, unknown[]>()
  return {
    wrote(step: readonly { of: Kind }[]) { for (const { of } of step) if (isBigKind(of)) marks.delete(of) },
    of(kind: BigKind) { let had = marks.get(kind); if (!had) marks.set(kind, had = mark()); return had },
  }
}

export interface Round {
  box: Box
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  /** The business as this person sees it now. Nothing for who is gone. */
  eyesOf: (who: string) => Box | null
}
const breath = () => new Promise<void>((done) => { setImmediate(done) })

export async function papersRound({ box, inTurn, eyesOf }: Round, now = () => Date.now()): Promise<number> {
  const due = box.all('person').filter((one) => comesNow(box, one, now()))
  for (const one of due) {
    const writes = await patiently(() => { const theirs = eyesOf(one.id), noted = noting(box); if (theirs) bring(noted.box, one, theirs, now()); return noted.writes })
    await inTurn(async () => { const still = box.one('person', one.id); if (still && comesNow(box, still, now())) for (const write of writes) write(box); await box.settled() })
    await breath()
  }
  return due.length
}

export interface ReportRound extends Round { marks?: ReturnType<typeof longMarks>; add: (mail: OutMail) => Promise<unknown> | unknown; goes: boolean; looked: Map<string, string> }
export async function reportsRound({ box, inTurn, eyesOf, marks, add, goes, looked }: ReportRound, now = () => Date.now()): Promise<number> {
  const work = (digests: readonly Digest[], alarms: readonly Alarm[]) => patiently(async () => {
    const long = marks ? { order: () => marks.of('order'), bill: () => marks.of('bill'), payment: () => marks.of('payment'), row: () => marks.of('row') } : {}
    const mails: OutMail[] = [], views = new Map<string, Box | null>(), seen = new Map(looked), noted = noting(box, { ...long, digest: () => digests, alarm: () => alarms })
    const n = await runReports(noted.box, { now: now(), goes, looked: seen, enqueue: (mail) => { mails.push(mail) }, viewOf: (who) => { if (!views.has(who)) views.set(who, eyesOf(who)); return views.get(who)! } })
    return { n, mails, seen, writes: noted.writes }
  })
  let sent = 0
  for (const digest of goes ? [...box.all('digest')] : []) {
    let last: Write[] = []
    // A report is ticked off when the last of them has it. Until then it is begun again after a stop, and nobody gets it twice (`once`).
    for (const who of digest.to.length ? digest.to : [undefined]) {
      const { mails, writes } = await work([{ ...digest, to: who ? [who] : [] }], [])
      last = writes
      if (!writes.length) break
      await inTurn(async () => { if (box.one('digest', digest.id) === digest) for (const mail of mails) if (mayStill(box, mail)) { await add(mail); sent += 1 } })
      await breath()
    }
    if (last.length) await inTurn(async () => { if (box.one('digest', digest.id) === digest) for (const write of last) write(box); await box.settled() })
  }
  for (const alarm of [...box.all('alarm')]) {
    if (!alarm.on) continue
    const { n, mails, seen, writes } = await work([], [alarm])
    await inTurn(async () => {
      // Somebody changed it meanwhile: it is looked at anew the next time.
      if (box.one('alarm', alarm.id) !== alarm) return
      for (const mail of mails) if (mayStill(box, mail)) await add(mail)
      for (const write of writes) write(box)
      const tag = seen.get(alarm.id)
      if (tag === undefined) looked.delete(alarm.id); else looked.set(alarm.id, tag)
      sent += n
      await box.settled()
    })
    await breath()
  }
  return sent
}
const mayStill = (box: Box, mail: OutMail) => box.all('person').some((one: Person) => !one.left && one.email === mail.to)
