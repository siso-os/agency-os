// origin: siso build. Debounced single-sound arbiter: when several Studio cues arrive together,
// only the highest-priority sound plays, never two at once.

export type SoundCue = 'approved' | 'changes' | 'uploaded' | 'pop' | 'whoosh' | 'ding' | 'click' | 'boom' | 'hit'

const PRIORITY: readonly SoundCue[] = ['approved', 'changes', 'uploaded', 'boom', 'hit', 'ding', 'whoosh', 'pop', 'click']

export interface ChimeState { seen: Set<string>; lastAt: number }

export const createChimeState = (initialIds: readonly string[] = []): ChimeState => ({
  seen: new Set(initialIds),
  lastAt: 0,
})

/** Pick at most one sound from a burst of cues, ignoring anything already seen or inside the cooldown window. */
export function pickCue(state: ChimeState, events: readonly { id: string; cue: SoundCue }[], now: number, cooldownMs = 220): SoundCue | null {
  const fresh: SoundCue[] = []
  for (const ev of events) {
    if (state.seen.has(ev.id)) continue
    state.seen.add(ev.id)
    fresh.push(ev.cue)
  }
  if (!fresh.length || now - state.lastAt < cooldownMs) return null
  const best = PRIORITY.find((c) => fresh.includes(c)) ?? null
  if (best) state.lastAt = now
  return best
}

/** Simple one-at-a-time gate for manual SFX buttons and preview playback. */
export function canRing(state: { lastAt: number }, now: number, cooldownMs = 120): boolean {
  if (now - state.lastAt < cooldownMs) return false
  state.lastAt = now
  return true
}
