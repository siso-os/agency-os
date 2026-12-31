// origin: siso build
// Twelve short CC0 interface sounds (Kenney Interface Sounds 1.0): off by default, one voice at a time, loaded lazily on first play.

export const SOUNDS = [
  'click',
  'tick',
  'toggle-on',
  'toggle-off',
  'switch',
  'select',
  'open',
  'close',
  'drop',
  'confirm',
  'goal',
  'error',
] as const

export type SoundName = (typeof SOUNDS)[number]

const SOUND_URLS: Readonly<Record<SoundName, () => string>> = {
  click: () => new URL('./clips/click.mp3', import.meta.url).href,
  tick: () => new URL('./clips/tick.mp3', import.meta.url).href,
  'toggle-on': () => new URL('./clips/toggle-on.mp3', import.meta.url).href,
  'toggle-off': () => new URL('./clips/toggle-off.mp3', import.meta.url).href,
  switch: () => new URL('./clips/switch.mp3', import.meta.url).href,
  select: () => new URL('./clips/select.mp3', import.meta.url).href,
  open: () => new URL('./clips/open.mp3', import.meta.url).href,
  close: () => new URL('./clips/close.mp3', import.meta.url).href,
  drop: () => new URL('./clips/drop.mp3', import.meta.url).href,
  confirm: () => new URL('./clips/confirm.mp3', import.meta.url).href,
  goal: () => new URL('./clips/goal.mp3', import.meta.url).href,
  error: () => new URL('./clips/error.mp3', import.meta.url).href,
}

let enabled = false
let activeVoice: { pause(): void; currentTime: number } | null = null
const cache = new Map<SoundName, HTMLAudioElement>()

/** Sounds stay off by default until the house turns them on in Settings -> Look. */
export function setSoundsEnabled(on: boolean): void {
  enabled = on
  if (!on && activeVoice) {
    activeVoice.pause()
    activeVoice.currentTime = 0
    activeVoice = null
  }
}

export function soundsEnabled(): boolean {
  return enabled
}

export function soundUrl(name: SoundName): string {
  return SOUND_URLS[name]()
}

/** Play one short cue, stopping any previous voice so sounds never overlap. No-op when off or unsupported. */
export function playSound(name: SoundName, volume = 0.35): void {
  if (!enabled || typeof Audio === 'undefined') return
  if (activeVoice) {
    activeVoice.pause()
    activeVoice.currentTime = 0
    activeVoice = null
  }
  let audio = cache.get(name)
  if (!audio) {
    audio = new Audio(soundUrl(name))
    audio.preload = 'auto'
    cache.set(name, audio)
  }
  audio.volume = Math.max(0, Math.min(1, volume))
  audio.currentTime = 0
  activeVoice = audio
  void audio.play().catch(() => {
    if (activeVoice === audio) activeVoice = null
  })
}

export function isSound(value: string): value is SoundName {
  return (SOUNDS as readonly string[]).includes(value)
}
