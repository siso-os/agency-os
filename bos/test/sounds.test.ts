// origin: siso build
// Verifies the 12 CC0 UI sounds: size ceiling (<12 KB each), off by default, and one voice at a time.
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSound, playSound, setSoundsEnabled, SOUNDS, soundsEnabled } from '../src/sounds/index.ts'

describe('ui sounds', () => {
  afterEach(() => {
    setSoundsEnabled(false)
    vi.unstubAllGlobals()
  })

  it('ships 12 short clips, each strictly under 12 KB, with a CC0 license file', () => {
    expect(SOUNDS).toHaveLength(12)
    for (const name of SOUNDS) {
      expect(isSound(name)).toBe(true)
      const bytes = statSync(fileURLToPath(new URL(`../src/sounds/clips/${name}.mp3`, import.meta.url))).size
      expect(bytes).toBeGreaterThan(200)
      expect(bytes).toBeLessThan(12 * 1024)
    }
    const license = statSync(fileURLToPath(new URL('../src/sounds/LICENSE-kenney-cc0.txt', import.meta.url))).size
    expect(license).toBeGreaterThan(50)
  })

  it('is off by default and stops the previous voice before playing the next', () => {
    expect(soundsEnabled()).toBe(false)
    const voices: Array<{ src: string; pause: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn>; currentTime: number; volume: number; preload: string }> = []
    vi.stubGlobal('Audio', class {
      src: string
      currentTime = 0
      volume = 1
      preload = 'none'
      pause = vi.fn()
      play = vi.fn(() => Promise.resolve())
      constructor(src: string) {
        this.src = src
        voices.push(this)
      }
    })

    playSound('click')
    expect(voices).toHaveLength(0)

    setSoundsEnabled(true)
    playSound('click')
    expect(voices).toHaveLength(1)
    expect(voices[0]!.play).toHaveBeenCalledTimes(1)

    playSound('goal')
    expect(voices).toHaveLength(2)
    expect(voices[0]!.pause).toHaveBeenCalledTimes(1)
    expect(voices[0]!.currentTime).toBe(0)
    expect(voices[1]!.play).toHaveBeenCalledTimes(1)
  })
})
