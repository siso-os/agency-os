// origin: workspace. Who is here, on the server. Every window says where it is, an agent is where its last tool took it, and each
// hears of the others only what they may open. Nothing of it is written down. Who talks in which room is part of where they are; their
// voices go from browser to browser and never come here, only what the two browsers need to find each other does.
import { KINDS, MOST_IN_CALL, type InCall, type Kind, type Place, type Spot, type Table, type Word } from '../base/model.ts'
import { fives } from './fives.ts'
import { evaluateQuietHours } from '../bell/quiet.ts'
import { teaRounds } from './tea.ts'
import { asSeen, sees, type Here } from './sight.ts'

/** Ephemeral typing indicator broadcast in memory only (never persisted to SQLite). */
export interface TypingEvent { thread: string; who: string; writes: boolean; at: number }
export interface Listener { who: string; tab?: string; here?(spots: Spot[]): void; word?(word: Word): void; typing?(event: TypingEvent): void }
/** A call that is over: when it was, who began it and who was in it. */
export interface Talked { from: number; to: number; by: string; who: string[] }
/** So long an agent is "here" after the last thing it did. It has no window to close. */
const STAYS = 45_000
/** Ephemeral typing indicator TTL before automatic expiry. */
export const TYPING_TTL = 12_000
/** Changes that come together are told together; a window that reloads is not gone. */
const SOON = 90, BACK = 4_000
/** So many words one window may send in ten seconds: far more than eight browsers need to find each other. */
const WORDS = 600, SPAN = 10_000
const isId = (one: unknown, most = 200): one is string => typeof one === 'string' && one.length > 0 && one.length <= most

/** What a page says of itself, or null when that is no place. */
export function readPlace(given: Record<string, unknown>): Place | null {
  const { path, of, item, on, does, call } = given
  if (typeof path !== 'string' || path.length > 300) return null
  return { path, ...(KINDS.includes(of as Kind) && isId(item) ? { of: of as Kind, item } : {}), ...(isId(on) ? { on } : {}), ...(does === 'writes' ? { does } : {}), ...(readCall(call)) }
}
function readCall(call: unknown): { call?: InCall } {
  const { room, mic, face, screen, hand } = (call && typeof call === 'object' ? call : {}) as Record<string, unknown>
  return isId(room) ? { call: { room, at: 0, ...(mic === true ? { mic } : {}), ...(face === true ? { face } : {}), ...(screen === true ? { screen } : {}), ...(hand === true ? { hand } : {}) } } : {}
}
const hears = (here: Here, who: string, id: string) => { const room = here.one('room', id); return !!room && sees(here, who, 'room', room) }
/** Where somebody is, as this person may know it: the page itself, or only that they are in. */
export function spotFor(here: Here, who: string, spot: Spot): Spot | null {
  const person = here.one('person', spot.who), { tab, at, call } = spot, only: Spot = { who: spot.who, tab, at, path: '', ...(call && hears(here, who, call.room) ? { call } : {}) }
  if (spot.who === who || !person || person.left || !sees(here, who, 'person', person)) return null
  if (!spot.of || !spot.item) return { ...only, path: spot.path.split('/')[0]! }
  const thing = here.one(spot.of, spot.item)
  if (!thing || !sees(here, who, spot.of, thing)) return only
  // One row of a table can be closed to somebody who sees the table.
  const id = spot.of === 'table' ? spot.on?.split('/')[0] : undefined, row = id ? here.one('row', id) : undefined
  if (id && !(row && sees(here, who, 'row', row))) return { ...only, path: `tables/${spot.item}`, of: spot.of, item: spot.item }
  const seen = call && !only.call ? { ...spot, call: undefined } : spot, field = row && spot.on?.split('/')[1]
  return field && !((asSeen(here, who, 'table', thing) as Table).fields.some((one) => one.id === field)) ? { ...seen, on: row.id } : seen
}

export function openAir(here: Here, ears: ReadonlySet<Listener>, over: (room: string, call: Talked) => void = () => {}, typingTtl = TYPING_TTL) {
  const calls = new Map<string, { from: number; by: string; who: Set<string> }>(), sent = new Map<string, { n: number; until: number }>()
  /** Ephemeral per-thread typing state in memory only (`thread\0who`), auto-expiring after `typingTtl`. */
  const typings = new Map<string, { thread: string; who: string; at: number; timer: ReturnType<typeof setTimeout> }>()
  const earOf = (spot: Pick<Spot, 'who' | 'tab'>) => [...ears].find((ear) => ear.word && ear.who === spot.who && ear.tab === spot.tab) ?? [...ears].find((ear) => ear.word && ear.who === spot.who)
  /** Out of the call, and told why: it is full, they came in somewhere else, or the room is not theirs any more. */
  const out = (key: string, spot: Spot, why: 'full' | 'elsewhere' | 'closed') => { spots.set(key, { ...spot, call: undefined }); earOf(spot)?.word!({ tab: '', who: '', room: spot.call!.room, data: { out: why } }) }
  const came = ({ who, call }: Spot) => { const one = calls.get(call!.room) ?? { from: call!.at, by: who, who: new Set<string>() }; one.who.add(who); calls.set(call!.room, one) }
  /** Which call is over. */
  const count = (now: number) => {
    const open = new Set<string>()
    for (const [key, one] of spots) {
      if (!one.call) continue
      const { room } = one.call
      if (!hears(here, one.who, room)) { out(key, one, 'closed'); continue }
      open.add(room)
    }
    for (const [room, { from, by, who }] of calls) if (!open.has(room)) { calls.delete(room); if (here.one('room', room)) over(room, { from, to: now, by, who: [...who] }) }
  }
  const spots = new Map<string, Spot>(), told = new WeakMap<Listener, string>(), /** When its window went. */ left = new Map<string, number>()
  const hands = fives()
  const available = (id:string) => {
    const person = here.one('person',id), windows = [...spots.values()].filter(s=>s.who===id)
    return !!person && !person.left && !person.agent && !windows.some(s=>s.call) && windows.some(s=>!!s.tab && !!s.path && !!earOf(s))
      && !evaluateQuietHours(Date.now(), {person, house:here.one('house','house')}).quiet
  }
  const kettle = teaRounds(here, spots, (a, b) => {
    const one = here.one('person', a), other = here.one('person', b)
    return !!one && !!other && sees(here, a, 'person', other) && sees(here, b, 'person', one)
  })
  let soon: ReturnType<typeof setTimeout> | undefined, later: ReturnType<typeof setTimeout> | undefined
  const tell = () => {
    soon = undefined
    const now = Date.now(), openTabs = new Set([...ears].map((one) => one.tab)), openWho = new Set([...ears].map((one) => one.who))
    let next = Infinity
    for (const [key, one] of spots) {
      // A follower tab sharing a multiplexed leader SSE keeps its user present while the leader's ear is open.
      if (one.tab && (openTabs.has(one.tab) || (openWho.has(one.who) && now - one.at < STAYS))) { left.delete(key); continue }
      if (one.tab && !left.has(key)) left.set(key, now)
      const ends = one.tab ? left.get(key)! + BACK : one.at + STAYS
      if (ends <= now) { spots.delete(key); left.delete(key) } else next = Math.min(next, ends)
    }
    count(now)
    next = Math.min(next, hands.trim(now,available))
    const tea = kettle.views(now)
    next = Math.min(next, tea.next)
    clearTimeout(later)
    if (next < Infinity) { later = setTimeout(tell, next - now); (later as { unref?: () => void }).unref?.() }
    for (const ear of ears) {
      if (!ear.here) continue
      const mine = [...spots.values()].flatMap((one) => spotFor(here, ear.who, one) ?? []).map(one => hands.show(ear.who, one))
      // A private projection for this listener, never part of another person's public spot.
      const round = tea.result.get(ear.who)
      if (round) mine.push({ who: ear.who, tab: '', at: round.id, path: '', tea: round })
      const words = JSON.stringify(mine)
      if ((told.get(ear) ?? '[]') !== words) { told.set(ear, words); ear.here(mine) }
    }
  }
  /** Somebody came, went or moved. */
  const look = () => { soon ??= setTimeout(tell, SOON); (soon as { unref?: () => void }).unref?.() }
  const broadcastTyping = (event: TypingEvent) => {
    const thread = here.one('thread', event.thread)
    if (!thread) return
    for (const ear of ears) {
      if (!ear.typing || ear.who === event.who) continue
      if (sees(here, ear.who, 'thread', thread)) ear.typing(event)
    }
  }
  return {
    five(who:string, tab:string, to:string, reply?:number) {
      const from = spots.get(`${who} ${tab}`), other = [...spots.values()].find(s=>s.who===to)
      if (!from || !other || !spotFor(here,who,other) || !spotFor(here,to,from) || !available(who) || !available(to)) return
      const now = Date.now()
      hands.trim(now,available)
      hands.ask(who,to,reply,now)
      look()
    },
    brew(who: string, request: unknown) {
      const accepted = kettle.act(who, request)
      if (accepted) look()
      return accepted
    },
    /** `tab` is null for an agent. */
    say(who: string, tab: string | null, place: Place) {
      const key = tab ? `${who} ${tab}` : who, now = Date.now(), was = spots.get(key), room = tab ? place.call?.room : undefined
      // Somebody else's window has that name already.
      if (tab && [...spots.values()].some((one) => one.tab === tab && one.who !== who)) return
      const { call: _, ...rest } = place, spot: Spot = { ...rest, who, tab: tab ?? '', at: now }
      if (room && was?.call?.room === room) spot.call = { ...place.call!, at: was.call.at }
      else if (room && hears(here, who, room)) {
        spot.call = { ...place.call!, at: now }
        for (const [other, one] of spots) if (one.who === who && one.call && other !== key) out(other, one, 'elsewhere')
        if ([...spots.values()].filter((one) => one.call?.room === room && one.who !== who).length >= MOST_IN_CALL) { out(key, spot, 'full'); look(); return }
      }
      if (tab && !place.path && !spot.call) spots.delete(key); else spots.set(key, spot)
      if (spot.call) came(spot)
      look()
    },
    /** Ephemeral inbox typing pub/sub with automatic TTL expiry (zero SQLite writes). */
    type(who: string, threadId: string, writes: boolean, now = Date.now()): boolean {
      const thread = here.one('thread', threadId)
      if (!thread || !sees(here, who, 'thread', thread)) return false
      const key = `${threadId}\0${who}`, prev = typings.get(key)
      if (prev) clearTimeout(prev.timer)
      if (writes) {
        const timer = setTimeout(() => {
          const cur = typings.get(key)
          if (cur && cur.timer === timer) {
            typings.delete(key)
            broadcastTyping({ thread: threadId, who, writes: false, at: Date.now() })
          }
        }, typingTtl)
        ;(timer as { unref?: () => void }).unref?.()
        typings.set(key, { thread: threadId, who, at: now, timer })
        broadcastTyping({ thread: threadId, who, writes: true, at: now })
      } else {
        typings.delete(key)
        if (prev) broadcastTyping({ thread: threadId, who, writes: false, at: now })
      }
      return true
    },
    /** Currently active ephemeral typers in a thread visible to `who`. */
    typingIn(who: string, threadId: string, now = Date.now()): string[] {
      const thread = here.one('thread', threadId)
      if (!thread || !sees(here, who, 'thread', thread)) return []
      const out: string[] = []
      for (const entry of typings.values()) {
        if (entry.thread === threadId && entry.who !== who && now - entry.at < typingTtl) out.push(entry.who)
      }
      return out
    },
    /** Has a window open and is looking at it, or is in a call there. One that was shut a moment ago looks at nothing. */
    inFront: (who: string) => [...spots.values()].some((one) => one.who === who && !!one.tab && (!!one.path || !!one.call) && !!earOf(one)),
    /** What one window of a call has to tell another one of it. False when either is not in it. */
    pass(who: string, tab: string, to: string, room: string, data: unknown): boolean {
      const from = spots.get(`${who} ${tab}`), other = [...spots.values()].find((one) => one.tab === to), now = Date.now()
      if (from?.call?.room !== room || other?.call?.room !== room || !hears(here, who, room) || !hears(here, other.who, room)) return false
      const many = sent.get(tab), next = many && many.until > now ? many : { n: 0, until: now + SPAN }
      sent.set(tab, next)
      if (sent.size > 500) for (const [one, { until }] of sent) if (until <= now) sent.delete(one)
      const ear = ++next.n <= WORDS ? earOf(other) : undefined
      ear?.word!({ tab, who, room, data })
      return !!ear
    },
    /** Who talks in which room, as far as this person may know. */
    talking(who: string): { room: string; who: string[] }[] { return [...calls.keys()].filter((room) => hears(here, who, room)).map((room) => ({ room, who: [...new Set([...spots.values()].filter((one) => one.call?.room === room).map((one) => one.who))] })).filter((one) => one.who.length) },
    /** Release all timers held by ephemeral air state. */
    stop() {
      clearTimeout(soon); clearTimeout(later)
      for (const entry of typings.values()) clearTimeout(entry.timer)
      typings.clear()
    },
    look,
  }
}
