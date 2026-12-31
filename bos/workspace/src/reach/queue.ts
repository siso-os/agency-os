// origin: siso build. Unified outreach desk queue, aging, finder-to-closer handover, won conversion, and "What works" stats.
// Joins existing `row`, `thread`, `turn`, `call`, `day`, `buyer`, `route` records — never a second list of leads.
import type { Box } from '../base/box.ts'
import { newId, type Chase, type Day, type Optout, type Person, type ReachLead, type ReachChannel, type ReachPitch, type ReachWonAs, type Stay, type Thread } from '../base/model.ts'
import { DAY } from '../calendar/times.ts'
import { buyersOf, peopleTables } from '../customers/who.ts'
import { stepsFor } from '../people/ways-in.ts'
import { note as threadNote, turnsOf } from '../inbox/threads.ts'
import { findOptout, optoutKeys, rowContact } from './check.ts'
import { callClockState, guessZone, isQuietThere, type CallState } from './clock.ts'
import { firstSentence, nextStepOf, type NextStepState } from './steps.ts'

export type TurnBucket =
  | 'replied'
  | 'outcome'
  | 'due'
  | 'quiet_7'
  | 'quiet_3'
  | 'waiting'
  | 'booked'
  | 'won'
  | 'lost'
  | 'stopped'

export interface DeskItem {
  id: string
  name: string
  phone?: string
  email?: string
  handle?: string
  source: string
  note?: string
  reach: ReachLead
  thread?: Thread
  chase?: Chase
  bucket: TurnBucket
  /** Priority rank (lower stands first). */
  rank: number
  lastWords: string
  lastAt: number
  lastChannel: ReachChannel
  /** Days silent since our last send (when waiting for them). */
  quietDays: number
  /** Local zone & sleep status. */
  zone?: string
  zoneAmbiguous: boolean
  zoneConfirmed: boolean
  asleep: boolean
  nextStep?: NextStepState
  callState?: CallState
  optout?: Optout
}

const BUCKET_RANK: Record<TurnBucket, number> = {
  replied: 1,
  outcome: 2,
  due: 3,
  quiet_7: 4,
  quiet_3: 5,
  waiting: 6,
  booked: 7,
  won: 8,
  lost: 9,
  stopped: 10,
}

const CLOSED: ReadonlySet<TurnBucket> = new Set(['won', 'lost', 'stopped'])
export const isClosedBucket = (bucket: TurnBucket) => CLOSED.has(bucket)

/** Build the unified queue from existing rows, threads, calls, reaches, chases, and opt-outs. */
export function buildDesk(box: Box, now = Date.now()): DeskItem[] {
  const chases = new Map(box.all('chase').map((c) => [c.id, c]))
  const reaches = new Map(box.all('reach').map((r) => [r.id, r]))
  const threadsByRow = new Map<string, Thread>()
  for (const th of box.all('thread')) {
    if (!th.row) continue
    const prev = threadsByRow.get(th.row)
    if (!prev || th.at > prev.at) threadsByRow.set(th.row, th)
  }
  const allTurns = box.all('turn')
  const items: DeskItem[] = []
  // Include every row that has a reach record (no second list of leads).
  for (const reach of reaches.values()) {
    const row = box.one('row', reach.id)
    if (!row || row.bin) continue
    const contact = rowContact(box, reach.id)
    const thread = threadsByRow.get(reach.id)
    const phone = contact.phone ?? (thread?.who.phone ? `+${thread.who.phone}` : undefined)
    const email = contact.email
    const handle = contact.handle ?? thread?.who.handle
    const optout = findOptout(box, { row: reach.id, phone, email, handle })
    const zoneGuess = guessZone(phone, reach.zone ?? thread?.who.zone)
    const zone = zoneGuess.zone
    const asleep = !!zone && isQuietThere(now, zone, reach.quietFrom, reach.quietUntil)
    const chase = reach.chase ? chases.get(reach.chase) : undefined
    const nextStep = !optout ? nextStepOf(reach, chase, zone ?? '', now) : undefined
    const callState = callClockState(reach.callAt, reach.callEnd, !!reach.callDone, now)

    // Merge latest words from reach.log and linked inbox thread turns.
    const sortedLog = [...reach.log].sort((a, z) => z.at - a.at)
    const latestLog = sortedLog.find((e) => e.status === 'sent' || e.status === 'reply' || e.status === 'note')
    const latestTurn = thread ? turnsOf(allTurns, thread.id).findLast((t) => t.way !== 'note' && t.words) : undefined
    const useTurn = latestTurn && (!latestLog || latestTurn.at > latestLog.at)
    const lastWords = (useTurn ? latestTurn.words : latestLog?.words ?? '')
    const lastAt = (useTurn ? latestTurn.at : latestLog?.at ?? reach.at)
    const lastChannel: ReachChannel = useTurn ? 'whatsapp' : latestLog?.channel ?? chase?.channel ?? 'email'

    const lastSent = sortedLog.find((e) => e.status === 'sent')
    const lastReply = sortedLog.find((e) => e.status === 'reply')
    const turnIn = thread ? turnsOf(allTurns, thread.id).findLast((t) => t.way === 'in') : undefined
    const latestReplyAt = Math.max(lastReply?.at ?? 0, turnIn?.at ?? 0)
    const latestSentAt = Math.max(lastSent?.at ?? 0, latestTurn?.way === 'out' ? latestTurn.at : 0)
    const theyWaitOnUs = latestReplyAt > 0 && latestReplyAt > latestSentAt
    const quietDays = latestSentAt > 0 && !theyWaitOnUs ? Math.floor((now - latestSentAt) / DAY) : 0

    let bucket: TurnBucket
    if (optout || reach.state === 'stopped') bucket = 'stopped'
    else if (reach.state === 'won') bucket = 'won'
    else if (reach.state === 'lost') bucket = 'lost'
    else if (callState === 'needs_outcome') bucket = 'outcome'
    else if (callState === 'ahead' || callState === 'now') bucket = 'booked'
    else if (theyWaitOnUs || reach.paused === 'replied') bucket = 'replied'
    else if (nextStep?.dueNow) bucket = 'due'
    else if (latestSentAt > 0 && quietDays >= 7) bucket = 'quiet_7'
    else if (latestSentAt > 0 && quietDays >= 3) bucket = 'quiet_3'
    else if (latestSentAt > 0) bucket = 'waiting'
    else bucket = 'due'

    const source =
      reach.source ||
      contact.source ||
      thread?.came?.first.campaign ||
      row.came?.first.campaign ||
      thread?.came?.first.net ||
      row.came?.first.net ||
      'Direct'

    items.push({
      id: reach.id,
      name: contact.name || thread?.who.name || 'Unnamed',
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      ...(handle ? { handle } : {}),
      source,
      ...(reach.handed?.note ? { note: reach.handed.note } : {}),
      reach,
      ...(thread ? { thread } : {}),
      ...(chase ? { chase } : {}),
      bucket,
      rank: BUCKET_RANK[bucket],
      lastWords,
      lastAt,
      lastChannel,
      quietDays,
      ...(zone ? { zone } : {}),
      zoneAmbiguous: zoneGuess.ambiguous,
      zoneConfirmed: !!reach.zoneConfirmed,
      asleep,
      ...(nextStep ? { nextStep } : {}),
      ...(callState ? { callState } : {}),
      ...(optout ? { optout } : {}),
    })
  }
  return items.sort((a, z) => a.rank - z.rank || z.lastAt - a.lastAt || a.name.localeCompare(z.name))
}

/** Add an existing customer row to Outreach without duplicating the row. */
export function startReach(box: Box, rowId: string, opts: { source?: string; chaseId?: string; finder?: string } = {}): ReachLead {
  const had = box.one('reach', rowId)
  if (had) return had
  const contact = rowContact(box, rowId)
  const guessed = guessZone(contact.phone)
  const now = Date.now()
  return box.put('reach', {
    id: rowId,
    state: 'open',
    whose: opts.finder ?? box.me,
    finder: opts.finder ?? box.me,
    ...(opts.source || contact.source ? { source: opts.source || contact.source } : {}),
    ...(guessed.zone ? { zone: guessed.zone, zoneConfirmed: false } : {}),
    ...(opts.chaseId ? { chase: opts.chaseId, stepAt: 0 } : {}),
    log: [],
    ver: 1,
    by: box.me,
    at: now,
  } as ReachLead)
}

/** Finder -> Closer handover carrying what was said, sent, and watched. */
export function handOver(box: Box, reachId: string, toId: string, noteText: string): ReachLead | undefined {
  const reach = box.one('reach', reachId)
  if (!reach) return undefined
  const now = Date.now()
  const from = reach.whose ?? reach.finder ?? box.me
  const fromName = box.one('person', from)?.name ?? from
  const toName = box.one('person', toId)?.name ?? toId
  const sent = reach.log.filter((e) => e.status === 'sent').length
  const replies = reach.log.filter((e) => e.status === 'reply').length
  const summary = [
    noteText.trim(),
    `${sent} sent, ${replies} ${replies === 1 ? 'reply' : 'replies'}${reach.pitchWatched ? ', pitch watched' : reach.pitchSent ? ', pitch sent' : ''}.`,
  ].filter(Boolean).join(' ')
  return box.together(() => {
    const entry: ReachPitch = {
      id: newId(),
      at: now,
      by: box.me,
      channel: 'dm',
      opener: '',
      words: `Handed from ${fromName} to ${toName}: ${summary}`,
      status: 'note',
    }
    box.patch('reach', reachId, {
      whose: toId,
      finder: reach.finder ?? from,
      handed: { from, to: toId, at: now, note: summary },
      log: [...reach.log, entry],
      ver: (reach.ver ?? 0) + 1,
      at: now,
    })
    const thread = box.all('thread').find((t) => t.row === reachId)
    if (thread) threadNote(box, thread, `Handed over to ${toName}: ${summary}`)
    return box.one('reach', reachId)
  })
}

/** Book a discovery call in the shared Calendar (`day`) and link it on `reach`. Pauses sequence automatically. */
export function bookCall(
  box: Box,
  reachId: string,
  start: number,
  end: number,
  title: string,
  noteText?: string,
): Day | undefined {
  const reach = box.one('reach', reachId)
  if (!reach) return undefined
  const now = Date.now()
  return box.together(() => {
    const day = box.put('day', {
      id: newId(),
      title,
      start,
      end,
      people: [...new Set([box.me, ...(reach.whose ? [reach.whose] : [])])],
      tone: 'action',
      ...(noteText ? { about: noteText } : {}),
      by: box.me,
      at: now,
    } as Day)
    box.patch('reach', reachId, {
      state: 'booked',
      paused: 'booked',
      callDay: day.id,
      callAt: start,
      callEnd: end,
      callDone: undefined,
      ver: (reach.ver ?? 0) + 1,
      at: now,
    })
    return day
  })
}

/** Toggle video pitch sent/watched safely: `watched` needs `sent`, clearing `sent` clears `watched`. */
export function togglePitch(box: Box, reachId: string, which: 'sent' | 'watched', on: boolean): ReachLead | undefined {
  const reach = box.one('reach', reachId)
  if (!reach) return undefined
  const now = Date.now()
  if (which === 'sent') {
    box.patch('reach', reachId, {
      pitchSent: on ? (reach.pitchSent ?? now) : undefined,
      pitchWatched: on ? reach.pitchWatched : undefined,
      ver: (reach.ver ?? 0) + 1,
      at: now,
    })
    return box.one('reach', reachId)
  }
  if (!reach.pitchSent) return reach
  box.patch('reach', reachId, {
    pitchWatched: on ? now : undefined,
    ver: (reach.ver ?? 0) + 1,
    at: now,
  })
  return box.one('reach', reachId)
}

/** Record an opt-out across all channels. Also marks linked threads with `stop`. */
export function stopOutreach(box: Box, reachId: string, reason = ''): Optout | undefined {
  const reach = box.one('reach', reachId)
  if (!reach) return undefined
  const contact = rowContact(box, reachId)
  const now = Date.now()
  const thread = box.all('thread').find((t) => t.row === reachId)
  const keys = optoutKeys({
    row: reachId,
    phone: contact.phone ?? thread?.who.phone,
    email: contact.email,
    handle: contact.handle ?? thread?.who.handle,
  })
  return box.together(() => {
    const out = box.put('optout', {
      id: newId(),
      keys,
      row: reachId,
      name: contact.name || thread?.who.name || 'Unknown',
      channel: 'any',
      reason: reason.trim(),
      by: box.me,
      at: now,
    })
    box.patch('reach', reachId, {
      state: 'stopped',
      paused: 'stopped',
      ver: (reach.ver ?? 0) + 1,
      at: now,
    })
    if (thread && !thread.stop) box.patch('thread', thread.id, { stop: now })
    return out
  })
}

/** One-press Won conversion: customer, talent, or colleague, with start list and nothing typed twice. */
export function convertWon(box: Box, reachId: string, as: ReachWonAs): { refId: string; as: ReachWonAs } | undefined {
  const reach = box.one('reach', reachId)
  const row = box.one('row', reachId)
  if (!reach || !row) return undefined
  const house = box.one('house', 'house')!
  const contact = rowContact(box, reachId)
  const now = Date.now()
  return box.together(() => {
    let refId = reachId
    if (as === 'customer') {
      // Ensure a trade buyer record exists if none yet.
      if (!box.one('buyer', reachId)) {
        box.put('buyer', {
          id: reachId,
          code: `C${reachId.slice(0, 5).toUpperCase()}`,
          by: box.me,
          at: now,
        })
      }
      // Mark ok choice field on the row if one exists.
      const table = box.one('table', row.table)
      const stageField = table?.fields.find((f) => f.type === 'choice' && f.options?.some((o) => o.tone === 'ok'))
      const okOpt = stageField?.options?.find((o) => o.tone === 'ok')
      if (stageField && okOpt) {
        box.patch('row', reachId, { values: { ...row.values, [stageField.id]: okOpt.id }, by: box.me, at: now })
      }
    } else {
      // Talent or new colleague: create a Person + Stay start list (guides, papers to sign, first steps).
      const pid = newId()
      refId = pid
      const person: Person = {
        id: pid,
        name: contact.name || 'New person',
        role: as === 'talent' ? (house.lang === 'vi' ? 'Nghệ sĩ mới' : 'Talent') : (house.lang === 'vi' ? 'Thành viên mới' : 'Team member'),
        team: as === 'talent' ? (house.lang === 'vi' ? 'Nghệ sĩ' : 'Talent') : (house.lang === 'vi' ? 'Mới vào' : 'Team'),
        email: contact.email ?? '',
        ...(contact.phone ? { phone: contact.phone } : {}),
        ...(reach.zone ? { zone: reach.zone } : {}),
        access: 'member',
        boss: reach.whose ?? box.me,
      }
      box.put('person', person)
      const stay: Stay = {
        id: pid,
        steps: stepsFor(house),
        trail: [],
        by: box.me,
        at: now,
      }
      box.put('stay', stay)
    }
    box.patch('reach', reachId, {
      state: 'won',
      paused: 'won',
      won: { as, at: now, by: box.me, refId },
      ver: (reach.ver ?? 0) + 1,
      at: now,
    })
    return { refId, as }
  })
}

export interface StatLine {
  key: string
  label: string
  written: number
  answered: number
  calls: number
  won: number
  /** Integer percentage (0..100) of written leads that answered. */
  rate: number
  /** True when written < 10 so UI marks small samples quietly once per group. */
  small: boolean
}

export interface ReachStats {
  overall: { written: number; answered: number; calls: number; won: number; rate: number }
  bySource: StatLine[]
  bySender: StatLine[]
  byOpener: StatLine[]
}

const SMALL_THRESHOLD = 10

const bump = (map: Map<string, StatLine>, key: string, label: string, part: 'written' | 'answered' | 'calls' | 'won') => {
  const cur = map.get(key) ?? { key, label, written: 0, answered: 0, calls: 0, won: 0, rate: 0, small: true }
  cur[part] += 1
  cur.small = cur.written < SMALL_THRESHOLD
  cur.rate = cur.written > 0 ? Math.round((cur.answered / cur.written) * 100) : 0
  map.set(key, cur)
}

const sortStats = (map: Map<string, StatLine>): StatLine[] =>
  [...map.values()].sort((a, z) => z.rate - a.rate || z.answered - a.answered || z.won - a.won || z.written - a.written || a.label.localeCompare(z.label))

/** What works: counts by source, sender, and first sentence, sorted by answer rate. */
export function statsOf(items: DeskItem[], people: Map<string, Person>): ReachStats {
  const bySource = new Map<string, StatLine>()
  const bySender = new Map<string, StatLine>()
  const byOpener = new Map<string, StatLine>()
  let written = 0, answered = 0, calls = 0, wonTotal = 0
  for (const item of items) {
    const sends = item.reach.log.filter((e) => e.status === 'sent')
    const replied = item.reach.log.some((e) => e.status === 'reply') || item.bucket === 'replied'
    const hadCall = !!item.reach.callAt || !!item.reach.callDone || item.bucket === 'booked'
    const won = item.reach.state === 'won'
    const src = item.source || 'Direct'
    if (sends.length) {
      written += 1
      if (replied) answered += 1
      if (hadCall) calls += 1
      if (won) wonTotal += 1
      bump(bySource, src, src, 'written')
      if (replied) bump(bySource, src, src, 'answered')
      if (hadCall) bump(bySource, src, src, 'calls')
      if (won) bump(bySource, src, src, 'won')
    }
    const senders = new Set(sends.map((s) => s.by).filter(Boolean))
    for (const sid of senders) {
      const label = people.get(sid)?.name ?? sid
      bump(bySender, sid, label, 'written')
      if (replied) bump(bySender, sid, label, 'answered')
      if (hadCall) bump(bySender, sid, label, 'calls')
      if (won) bump(bySender, sid, label, 'won')
    }
    const first = [...sends].sort((a, z) => a.at - z.at)[0]
    const opener = first ? (first.opener || firstSentence(first.words)) : ''
    if (opener) {
      bump(byOpener, opener.toLowerCase(), opener, 'written')
      if (replied) bump(byOpener, opener.toLowerCase(), opener, 'answered')
      if (hadCall) bump(byOpener, opener.toLowerCase(), opener, 'calls')
      if (won) bump(byOpener, opener.toLowerCase(), opener, 'won')
    }
  }
  return {
    overall: { written, answered, calls, won: wonTotal, rate: written > 0 ? Math.round((answered / written) * 100) : 0 },
    bySource: sortStats(bySource),
    bySender: sortStats(bySender),
    byOpener: sortStats(byOpener),
  }
}

/** Next upcoming lead when nobody is waiting for a reply right now. */
export function nextUpOf(items: DeskItem[]): { item: DeskItem; at?: number } | undefined {
  const open = items.filter((i) => !isClosedBucket(i.bucket))
  const callSoon = open.filter((i) => i.reach.callAt && !i.reach.callDone).sort((a, z) => (a.reach.callAt ?? 0) - (z.reach.callAt ?? 0))[0]
  const due = open.find((i) => i.bucket === 'outcome' || i.bucket === 'due' || i.bucket === 'quiet_7' || i.bucket === 'quiet_3')
  if (due) return { item: due, at: due.nextStep?.dueAt }
  if (callSoon) return { item: callSoon, at: callSoon.reach.callAt }
  const waiting = open.find((i) => i.bucket === 'waiting')
  return waiting ? { item: waiting, at: waiting.nextStep?.dueAt ?? waiting.reach.snooze } : undefined
}

/** Existing rows not yet in Outreach, for quick "add existing person" picker. */
export function unreachedBuyers(box: Box) {
  const inReach = new Set(box.all('reach').map((r) => r.id))
  const tables = new Set(peopleTables(box).map((t) => t.id))
  return buyersOf(box).filter((b) => tables.has(b.row.table) && !inReach.has(b.id))
}
