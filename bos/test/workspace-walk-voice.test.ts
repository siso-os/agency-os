// The voice of the walk: it says the very words of the card, one press lets it speak, and it is quiet the moment it should be.
import { existsSync, readFileSync } from 'node:fs'
import { beforeEach, expect, it, vi } from 'vitest'
import dutyVi from '../workspace/src/every-page/duty-vi.ts'
import { SAYS } from '../workspace/src/every-page/may.ts'

// The list stays with us: the kit goes out without the showroom.
const at = new URL('../../showroom/walk-voice.vi.json', import.meta.url)

it.skipIf(!existsSync(at))('has recordings of what the cards say today, each in a file of its own', () => {
  const list = (JSON.parse(readFileSync(at, 'utf8')) as { clips: { text: string; file: string }[] }).clips
  const said = new Set([...Object.values(dutyVi).flat(), ...Object.values(SAYS.vi)])
  expect(list.filter((one) => !said.has(one.text)).map((one) => `${one.file}: ${one.text}`)).toEqual([])
  expect(new Set(list.map((one) => one.file)).size).toBe(list.length); expect(new Set(list.map((one) => one.text)).size).toBe(list.length)
})

/** A player as a phone has it: without a press it refuses, and it tells when it is done or held. */
let allowed = true
const played: string[] = []
class Player {
  src = ''; paused = true; ended = false; onended?: (() => void) | null; onpause?: (() => void) | null; onerror?: (() => void) | null
  constructor() { player = this }
  play() { if (!allowed) return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); this.paused = false; this.ended = false; if (!this.src.startsWith('data:')) played.push(this.src); return Promise.resolve() }
  pause() { if (this.paused) return; this.paused = true; this.onpause?.() }
  finish() { this.paused = true; this.ended = true; this.onpause?.(); this.onended?.() }
}
let player: Player | undefined, voice: typeof import('../workspace/src/every-page/voice.ts')
const settled = () => new Promise((run) => setTimeout(run, 5)), kept = new Map<string, string>()

beforeEach(async () => {
  played.length = 0; allowed = true; player = undefined; kept.clear(); vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, is: string) => { kept.set(key, is) } }); vi.stubGlobal('Audio', Player)
  vi.stubGlobal('fetch', async (file: string) => (file.includes('gone') ? new Response('', { status: 404 }) : new Response(file)))
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => `${(blob as Blob).size}`)
  voice = await import('../workspace/src/every-page/voice.ts'); voice.voiceOf('/v/', [{ text: 'One.', file: 'a.m4a' }, { text: 'And two.', file: 'bcd.m4a' }, { text: 'Lost.', file: 'gone.m4a' }])
})

it('says one after another, and tells when it is through', async () => {
  void voice.say(['One.', 'Has no recording.', 'And two.']); expect(voice.talks()).toBe(true)
  await settled(); expect(played).toEqual(['8']); player!.finish(); await settled(); expect(played).toEqual(['8', '10']); expect(voice.talks()).toBe(true)
  player!.finish(); await settled(); expect(voice.talks()).toBe(false); expect(voice.state().heard).toBe('One. Has no recording. And two.')
})
it('is quiet at once, and what was broken off does not go on', async () => {
  void voice.say(['One.', 'And two.']); await settled(); voice.hush(); expect(player!.paused).toBe(true); expect(voice.talks()).toBe(false); await settled(); expect(played).toEqual(['8'])
  void voice.say(['One.']); voice.hush(); await settled(); expect(played).toEqual(['8'])
  void voice.say(['One.']); void voice.say(['And two.']); await settled(); expect(played).toEqual(['8', '10'])
})
it('keeps in mind that the sound is off, and turns it on for whoever asks to hear it', () => {
  voice.keepQuiet(true); expect([voice.state().hushed, kept.get('ws-walk-voice')]).toEqual([true, 'off']); const { asks } = voice.state(); voice.goOn(); expect(voice.state().asks).toBe(asks)
  voice.again(); expect([voice.state().hushed, kept.get('ws-walk-voice'), voice.state().asks]).toEqual([false, 'on', asks + 1])
})
it('never holds up the walk: not where a phone wants a press first, not where a file is gone', async () => {
  allowed = false; void voice.say(['One.']); await settled(); expect(voice.talks()).toBe(false)
  allowed = true; voice.wake(); await settled(); void voice.say(['Lost.']); await settled(); expect(voice.talks()).toBe(false)
  void voice.say(['One.']); await settled(); expect(played).toEqual(['8'])
  // Somebody rings, or the headphones come off.
  player!.pause(); await settled(); expect(voice.talks()).toBe(false)
})
