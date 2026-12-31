// origin: siso build. Which call this window is in, if any. This small part stands in the first page; the call itself is fetched when
// somebody joins one.
import { useMemo, useSyncExternalStore } from 'react'
import { useBox, type Box } from '../base/box.ts'
import { MOST_IN_CALL } from '../base/model.ts'
import { liveOf, useCalls, type Caller } from '../live/live.ts'
import { isQuiet } from '../talk/room-read.ts'
import type { Call, Leaves } from './call.ts'

/** Why you are not in it, said once. */
export type Note = Leaves | 'failed'
export class Voice {
  call: Call | null = null
  /** The room you are on your way into. */
  coming: string | null = null
  note: { why: Note; room: string } | null = null
  /** Calls you would rather not take, by room and by who calls. */
  private no = new Set<string>()
  private n = 0
  private hears = new Set<() => void>()
  private box: Box
  constructor(box: Box) { this.box = box }
  shot = () => this.n
  hear = (run: () => void) => { this.hears.add(run); return () => { this.hears.delete(run) } }
  private tell() { this.n++; for (const run of this.hears) run() }
  /** Whether anybody can be talked to here. */
  get able() { const live = liveOf(this.box); return !!(live.between || live.plays) }
  in = (room: string) => this.call?.room === room
  async join(room: string) {
    if (!this.able || this.in(room) || this.coming === room) return
    this.leave(); this.note = null
    const live = liveOf(this.box)
    if (live.calls.filter((one) => one.call.room === room).length >= MOST_IN_CALL) { this.say('full', room); return }
    this.coming = room; this.tell()
    try {
      const all = await import('./call.ts')
      // Changed your mind meanwhile.
      if (this.coming !== room) return
      const call = this.call = new all.Call(this.box, live, room, (why) => { if (this.call === call) { this.leave(); this.say(why, room) } })
      this.coming = null; this.tell(); await call.come()
    } catch (error) { console.error(error); if (this.coming === room) { this.coming = null; this.say('failed', room) } }
  }
  leave() { const { call } = this; this.coming = null; this.call = null; call?.leave(); this.tell() }
  private say(why: Note, room: string) { this.note = { why, room }; this.tell() }
  hush() { this.note = null; this.tell() }
  refuse(one: Caller) { this.no.add(`${one.call.room} ${one.who} ${one.call.at}`); this.tell() }
  refused = (one: Caller) => this.no.has(`${one.call.room} ${one.who} ${one.call.at}`)
}
const all = new WeakMap<Box, Voice>()
export function voiceOf(box: Box): Voice { let one = all.get(box); if (!one) all.set(box, one = new Voice(box)); return one }
export function useVoice(): Voice { const voice = voiceOf(useBox()); useSyncExternalStore(voice.hear, voice.shot); return voice }

/** Somebody who calls you, just you or the few of you: what a room between people has in place of a bell. */
export function useRing(): Caller | null {
  const box = useBox(), voice = useVoice(), calls = useCalls()
  return calls.find((one) => { const room = box.one('room', one.call.room); return room?.kind === 'direct' && room.people.includes(box.me) && !isQuiet(room, box.me) && !voice.in(room.id) && voice.coming !== room.id && !voice.refused(one) }) ?? null
}
/** Who talks in this room, you not counted. */
export function useIn(room: string): readonly Caller[] { const calls = useCalls(); return useMemo(() => calls.filter((one) => one.call.room === room), [calls, room]) }
