// origin: workspace. What the inbox does by itself: marks what was read, says that you are writing, listens to its keys, and turns a
// voice note into a row of bars.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useBox } from '../base/box.ts'
import { newId, type Thread, type Turn } from '../base/model.ts'
import { emitTyping, onTyping, type EphemeralTyping } from '../base/stream.ts'
import { TYPING, isFresh } from './threads.ts'
import { further, plays } from '../wires/pretend.ts'

/** Read up to its last word, as long as it stands open and somebody looks. */
/** The line you answer on, once it is drawn. */
export const toLine = () => { requestAnimationFrame(() => document.getElementById('ws-answer')?.focus()) }
/** `on` says the talk was opened; on a phone the list lies over it until then, and nothing is read. */
export function useRead(thread: Thread | undefined, on: boolean) {
  const box = useBox(), fresh = !!thread && isFresh(thread, box.me), id = thread?.id
  useEffect(() => {
    if (!fresh || !id) return
    const see = () => { const now = box.one('thread', id); if (now && !document.querySelector('.ws-tour[data-place="inbox"]') && document.querySelector('.ws-inbox-talk')?.checkVisibility() && document.visibilityState !== 'hidden') box.quietly(() => box.patch('thread', id, { read: { ...now.read, [box.me]: Date.now() } })) }
    const timer = setTimeout(see, 700)
    document.addEventListener('visibilitychange', see)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', see) }
  }, [box, on, fresh, id])
  // Bridge ephemeral SSE typing events into the local in-memory thread view without writing to SQLite.
  useEffect(() => {
    if (!id) return
    const apply = (event: EphemeralTyping) => {
      if (event.thread !== id) return
      const current = box.one('thread', id)
      if (!current) return
      const { [event.who]: _prev, ...rest } = current.typing ?? {}
      const typing = event.writes ? { ...rest, [event.who]: event.at } : rest
      const next: Thread = { ...current, ...(Object.keys(typing).length ? { typing } : { typing: undefined }) }
      box.hear([{ id: newId(), of: 'thread', item: id, was: current, now: next, by: event.who, at: event.at }], true)
    }
    return onTyping(box.source, apply)
  }, [box, id])
}
/** Ephemeral typing publisher: sends via `/api/typing` (`air.ts` in-memory pub/sub) with zero SQLite WAL writes. */
export function useTyping(thread: string): (writes: boolean) => void {
  const box = useBox(), last = useRef(0)
  const say = useCallback((writes: boolean) => {
    const now = Date.now(), one = box.one('thread', thread)
    if (!one || (writes ? now - last.current < TYPING / 2 : !last.current)) return
    last.current = writes ? now : 0
    void emitTyping(box.source, thread, writes)
  }, [box, thread])
  useEffect(() => () => say(false), [say])
  return say
}
/** Live list of teammates currently typing in `thread`, backed by ephemeral SSE events with TTL expiry. */
export function useWriting(thread: string): string[] {
  const box = useBox(), [active, setActive] = useState<Record<string, number>>({})
  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    const stop = onTyping(box.source, (event) => {
      if (event.thread !== thread || event.who === box.me) return
      const prev = timers.get(event.who)
      if (prev) clearTimeout(prev)
      if (event.writes) {
        setActive((had) => ({ ...had, [event.who]: event.at }))
        timers.set(event.who, setTimeout(() => {
          timers.delete(event.who)
          setActive((had) => { const { [event.who]: _gone, ...rest } = had; return rest })
        }, TYPING))
      } else {
        timers.delete(event.who)
        setActive((had) => { const { [event.who]: _gone, ...rest } = had; return rest })
      }
    })
    return () => { stop(); for (const t of timers.values()) clearTimeout(t); timers.clear() }
  }, [box.source, box.me, thread])
  const now = Date.now()
  return Object.entries(active).filter(([, at]) => now - at < TYPING).map(([who]) => who)
}
/** The drawn phone lies open in somebody's hand: what we wrote is read there, a moment after it came. */
export function useHeld(thread: Thread, turns: Turn[]) {
  const box = useBox(), news = turns.filter((one) => one.way === 'out' && one.state === 'delivered').map((one) => one.id).join()
  useEffect(() => {
    if (!news || !plays(box, thread)) return
    const timer = setTimeout(() => further(box, box.all('turn').filter((one) => news.split(',').includes(one.id)), 'read'), 900)
    return () => clearTimeout(timer)
  }, [box, thread, news])
}
export const BARS = 42
const heard = new Map<string, Promise<{ bars: number[]; long: number } | null>>()
async function barsOf(url: string): Promise<{ bars: number[]; long: number } | null> {
  try {
    const bytes = await (await fetch(url)).arrayBuffer(), sound = await new OfflineAudioContext(1, 1, 16_000).decodeAudioData(bytes), all = sound.getChannelData(0), step = Math.max(1, Math.floor(all.length / BARS))
    const loud = Array.from({ length: BARS }, (_, n) => { let sum = 0; for (let at = n * step; at < (n + 1) * step; at += 1) sum += (all[at] ?? 0) ** 2; return Math.sqrt(sum / step) }), most = Math.max(...loud, 1e-6)
    return { bars: loud.map((one) => one / most), long: sound.duration }
  } catch { return null }
}
/** The bars of a voice note, and playing it. Only one plays at a time. */
let playing: HTMLAudioElement | null = null
export function useVoice(url: string | null) {
  const [seen, setSeen] = useState<{ bars: number[]; long: number } | null>(null), [at, setAt] = useState(0), [on, setOn] = useState(false), audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    if (!url) return
    let gone = false
    if (!heard.has(url)) heard.set(url, barsOf(url))
    void heard.get(url)!.then((one) => { if (!gone) setSeen(one) })
    const sound = audio.current = new Audio(url)
    sound.preload = 'metadata'
    let frame = 0
    const move = () => { setAt(sound.duration ? sound.currentTime / sound.duration : 0); if (!sound.paused) frame = requestAnimationFrame(move) }
    sound.onplay = () => { if (playing && playing !== sound) playing.pause(); playing = sound; setOn(true); move() }
    sound.onpause = () => setOn(false)
    sound.onended = () => { sound.currentTime = 0; setOn(false); setAt(0) }
    return () => { gone = true; cancelAnimationFrame(frame); sound.pause(); if (playing === sound) playing = null }
  }, [url])
  const turn = () => { const sound = audio.current; if (sound) { if (sound.paused) void sound.play().catch(() => setOn(false)); else sound.pause() } }
  const jump = (part: number) => { const sound = audio.current; if (sound?.duration) { sound.currentTime = Math.min(.999, Math.max(0, part)) * sound.duration; setAt(part) } }
  return { bars: seen?.bars, long: seen?.long ?? 0, at, on, turn, jump }
}
