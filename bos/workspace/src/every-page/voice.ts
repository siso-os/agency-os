// origin: siso build. The voice of the round: a recording says what the card of the page says. It is found by the very words on the card, so words that were
// changed since have no voice, never a wrong one. One player for the whole round: a phone lets a page make sound only from a player that somebody's press began.
import { useEffect, useSyncExternalStore } from 'react'

/** `clips.json` in the folder of a voice: what is said in each of its files. */
export interface Clips { clips: { text: string; file: string }[] }

const KEPT = 'ws-walk-voice'
const off = () => { try { return localStorage.getItem(KEPT) === 'off' } catch { return false } }
interface Now { /** Somebody turned it off. */ hushed: boolean; talks: boolean; /** What was last said to its end. It is not said again by itself. */ heard: string; /** Said again when it goes up. */ asks: number; files: ReadonlyMap<string, string> }
let now: Now = { hushed: off(), talks: false, heard: '', asks: 0, files: new Map() }
const hears = new Set<() => void>(), put = (part: Partial<Now>) => { now = { ...now, ...part }; for (const run of [...hears]) run() }
export const useVoice = () => useSyncExternalStore((run) => { hears.add(run); return () => { hears.delete(run) } }, () => now, () => now)
export const talks = () => now.talks, state = () => now
/** What is said in which file of this folder. */
export const voiceOf = (folder: string, clips: Clips['clips']) => put({ files: new Map(clips.map((one) => [one.text, folder + one.file])) })

let player: HTMLAudioElement | undefined, awake = false, turn = 0
const KINDS: Record<string, string> = { m4a: 'audio/mp4', mp3: 'audio/mpeg' }, came = new Map<string, Promise<string>>()
/** Fetched whole, once. A file that does not come in time is asked for again the next time. */
function fetched(file: string): Promise<string> {
  const had = came.get(file); if (had) return had
  const one = fetch(file, { signal: AbortSignal.timeout(8_000) }).then(async (got) => { if (!got.ok) throw new Error(String(got.status)); return URL.createObjectURL(new Blob([await got.arrayBuffer()], { type: KINDS[file.split('.').at(-1)!] ?? 'audio/mpeg' })) })
  came.set(file, one); one.catch(() => came.delete(file)); return one
}
/** A twentieth of a second of nothing. */
const nothing = () => { const n = 400, text = (said: string) => [...said].map((one) => one.charCodeAt(0)), four = (is: number) => [is & 255, (is >> 8) & 255, (is >> 16) & 255, is >> 24]; return `data:audio/wav;base64,${btoa(String.fromCharCode(...text('RIFF'), ...four(36 + n), ...text('WAVEfmt '), ...four(16), 1, 0, 1, 0, ...four(8_000), ...four(8_000), 1, 0, 8, 0, ...text('data'), ...four(n), ...Array<number>(n).fill(128)))}` }
/** On a press, and only then: from here on the player may speak by itself. */
export function wake() {
  if (awake || (player && !player.paused)) return
  const one = (player ??= new Audio()); one.onended = one.onpause = one.onerror = null; one.src = nothing()
  // Broken off because something is said already: then it may.
  one.play().then(() => { awake = true }, (wrong: Error) => { awake = wrong.name === 'AbortError' })
}
const through = (file: string) => new Promise<void>((done, fail) => {
  const one = (player ??= new Audio()); one.onended = () => done(); one.onerror = fail; one.onpause = () => { if (!one.ended) fail() }
  one.src = file; one.play().catch(fail)
})
/** These words, one after another. Whatever was being said is broken off. */
export async function say(words: readonly string[]): Promise<void> {
  hush(); const mine = turn; put({ talks: true, heard: '' })
  try {
    for (const word of words) { const file = now.files.get(word); if (!file) continue; const is = await fetched(file); if (mine !== turn) return; await through(is) }
    if (mine === turn) put({ talks: false, heard: words.join(' ') })
  } catch { if (mine === turn) put({ talks: false }) }
}
/** Quiet, at once. */
export function hush() { turn++; player?.pause(); if (now.talks) put({ talks: false }) }
/** Said before it is asked for. */
export const ahead = (words: readonly string[]) => { if (!now.hushed) for (const word of words) { const file = now.files.get(word); if (file) void fetched(file).catch(() => {}) } }
export function keepQuiet(hushed: boolean) { if (hushed) hush(); try { localStorage.setItem(KEPT, hushed ? 'off' : 'on') } catch { /* A private window goes without. */ } put({ hushed, heard: '' }) }
/** Said once more, from the beginning. */
export function again() { if (now.hushed) keepQuiet(false); put({ heard: '', asks: now.asks + 1 }) }

/** Where it was broken off, from the beginning of the card. */
export const goOn = () => { if (!now.hushed && !now.talks && !now.heard) put({ asks: now.asks + 1 }) }

/** The voice in this folder, for as long as the round is there. */
export function useVoiceIn(folder: string | undefined) {
  useEffect(() => {
    if (!folder) return
    let here = true
    void fetch(`${folder}clips.json`, { cache: 'no-cache' }).then(async (got) => { const all = got.ok ? (await got.json() as Clips).clips : []; if (here) voiceOf(folder, all) }).catch(() => {})
    // The press that begins the round, or any before it. Whoever turns to something else has it quiet.
    const left = () => { if (document.hidden) hush() }
    addEventListener('click', wake, true); document.addEventListener('visibilitychange', left); addEventListener('pagehide', hush)
    return () => { here = false; hush(); put({ files: new Map() }); removeEventListener('click', wake, true); document.removeEventListener('visibilitychange', left); removeEventListener('pagehide', hush) }
  }, [folder])
}
