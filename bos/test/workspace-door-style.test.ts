import { describe, expect, it } from 'vitest'
import { doorCssVars, isDoor, mergeDoor, safeDoorLogo, type HouseDoor } from '../workspace/src/base/door-style.ts'
import type { House } from '../workspace/src/base/model.ts'
import { heldLook, readStyle } from '../workspace/src/settings/style.ts'

const SAMPLE_DOOR: HouseDoor = {
  look: 'light',
  logo: '/brand/crest-demo.webp',
  logoHeight: 128,
  canvas: '#f7f5fc',
  glows: [
    'radial-gradient(760px 620px at -4% -10%, oklab(0.59 0.11 -0.22 / 0.26), transparent 72%)',
    'radial-gradient(900px 560px at 104% -14%, oklab(0.82 0.04 0.14 / 0.36), transparent 70%)',
  ],
  button: '#9147ff',
  buttonInk: '#5c16c5',
  ornamentColor: '#b5760a',
  ornamentGlow: '#ffb43d',
  ornamentOpacity: 0.42,
  forgot: { vi: 'Hỏi người đã mời bạn.', en: 'Ask who invited you.' },
}

describe('per-shop sign-in door config', () => {
  it('accepts safe light door config and produces scoped CSS variables', () => {
    expect(isDoor(SAMPLE_DOOR)).toBe(true)
    const vars = doorCssVars(SAMPLE_DOOR)
    expect(vars['--door-canvas']).toBe('#f7f5fc')
    expect(vars['--door-button']).toBe('#9147ff')
    expect(vars['--door-button-ink']).toBe('#5c16c5')
    expect(vars['--door-spark']).toBe('#b5760a')
    expect(vars['--door-drum-opacity']).toBe('0.42')
    expect(vars['--door-glows']).toContain('radial-gradient(')
  })

  it('rejects unsafe logos, CSS injection glows, bad colours, and unknown keys', () => {
    expect(safeDoorLogo('/brand/crest-demo.webp')).toBe('/brand/crest-demo.webp')
    expect(safeDoorLogo('https://shop.example.com/crest.webp')).toBe('https://shop.example.com/crest.webp')
    expect(safeDoorLogo('//evil.example.com/crest.webp')).toBeUndefined()
    expect(safeDoorLogo('javascript:alert(1)')).toBeUndefined()
    expect(safeDoorLogo('data:image/svg+xml;base64,PHN2Zz4=')).toBeUndefined()

    expect(isDoor({ ...SAMPLE_DOOR, logo: '//evil.example.com/x.png' })).toBe(false)
    expect(isDoor({ ...SAMPLE_DOOR, glows: ['radial-gradient(red, blue);background:url(https://evil.example.com)'] })).toBe(false)
    expect(isDoor({ ...SAMPLE_DOOR, canvas: 'purple' })).toBe(false)
    expect(isDoor({ ...SAMPLE_DOOR, ornamentOpacity: 1.5 })).toBe(false)
    expect(isDoor({ ...SAMPLE_DOOR, logoHeight: 400 })).toBe(false)
    expect(isDoor({ ...SAMPLE_DOOR, extra: true })).toBe(false)
  })

  it('merges shop defaults with house overrides and leaves unconfigured houses undefined', () => {
    expect(mergeDoor(undefined, undefined)).toBeUndefined()
    const merged = mergeDoor(SAMPLE_DOOR, { button: '#6d28d9', forgot: { en: 'Message the owner.' } })
    expect(merged?.button).toBe('#6d28d9')
    expect(merged?.logo).toBe('/brand/crest-demo.webp')
    expect(merged?.forgot).toEqual({ vi: 'Hỏi người đã mời bạn.', en: 'Message the owner.' })
  })

  it('validates door in own/style.json and locks it when keeps is set', () => {
    expect(readStyle({ door: SAMPLE_DOOR }).door).toEqual(SAMPLE_DOOR)
    expect(() => readStyle({ door: { canvas: 'not-hex' } })).toThrow(/own\/style\.json: door/)

    const base = { id: 'house', name: 'Demo Shop', lang: 'en', keeps: 'Studio', door: SAMPLE_DOOR } as House
    expect(heldLook(base, { ...base, door: { ...SAMPLE_DOOR, button: '#000000' } })).toContain('Studio')
    expect(heldLook(base, base)).toBeNull()
  })
})
