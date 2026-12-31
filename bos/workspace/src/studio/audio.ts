// origin: siso build. Licence-free synthesized Web Audio cues for Studio (pop, whoosh, ding, click,
// boom, hit, approved, changes, uploaded). Single AudioContext unlocked on first gesture, never two sounds at once.
import { canRing, type SoundCue } from './chime.ts'

export const SFX_NAMES: readonly { id: SoundCue; label: string; vi: string }[] = [
  { id: 'pop', label: 'Pop', vi: 'Bật nhẹ' },
  { id: 'whoosh', label: 'Whoosh', vi: 'Lướt nhanh' },
  { id: 'ding', label: 'Ding', vi: 'Chuông sáng' },
  { id: 'click', label: 'Click', vi: 'Tách nhẹ' },
  { id: 'boom', label: 'Boom', vi: 'Trầm mạnh' },
  { id: 'hit', label: 'Hit', vi: 'Nhấn nhịp' },
]

let ctx: AudioContext | null = null
const gate = { lastAt: 0 }

function audioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) ctx = new Ctor()
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  return ctx
}

/** Play one crisp synthesized cue. Respects mute, volume, and the single-sound gate. */
export function playCue(cue: SoundCue, volume = 0.6, muted = false): boolean {
  if (muted || volume <= 0 || !canRing(gate, Date.now(), cue === 'click' ? 90 : 180)) return false
  const c = audioCtx()
  if (!c) return false
  const now = c.currentTime
  const gain = c.createGain()
  const osc = c.createOscillator()
  const vol = Math.min(1, Math.max(0, volume)) * 0.25
  osc.connect(gain)
  gain.connect(c.destination)

  if (cue === 'pop' || cue === 'uploaded') {
    osc.type = 'sine'
    osc.frequency.setValueAtTime(320, now)
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.08)
    gain.gain.setValueAtTime(vol, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14)
    osc.start(now); osc.stop(now + 0.15)
  } else if (cue === 'ding' || cue === 'approved') {
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(880, now)
    osc.frequency.setValueAtTime(1174, now + 0.07)
    gain.gain.setValueAtTime(vol, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38)
    osc.start(now); osc.stop(now + 0.4)
  } else if (cue === 'whoosh') {
    osc.type = 'sine'
    osc.frequency.setValueAtTime(160, now)
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14)
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.28)
    gain.gain.setValueAtTime(vol * 0.8, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3)
    osc.start(now); osc.stop(now + 0.32)
  } else if (cue === 'boom' || cue === 'hit') {
    osc.type = 'sine'
    osc.frequency.setValueAtTime(cue === 'boom' ? 120 : 200, now)
    osc.frequency.exponentialRampToValueAtTime(42, now + (cue === 'boom' ? 0.32 : 0.14))
    gain.gain.setValueAtTime(vol * 1.2, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + (cue === 'boom' ? 0.36 : 0.16))
    osc.start(now); osc.stop(now + 0.38)
  } else {
    osc.type = cue === 'changes' ? 'sawtooth' : 'square'
    osc.frequency.setValueAtTime(cue === 'changes' ? 300 : 1200, now)
    if (cue === 'changes') osc.frequency.setValueAtTime(240, now + 0.08)
    gain.gain.setValueAtTime(vol * 0.45, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + (cue === 'changes' ? 0.22 : 0.05))
    osc.start(now); osc.stop(now + 0.24)
  }
  return true
}
