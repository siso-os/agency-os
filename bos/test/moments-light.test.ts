// origin: siso build
// Tests for the ambient burst warmth rules (lately / warmth) and RingLap/EdgeLight markup contracts.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EdgeLight, RingLap } from '../src/moments/light.tsx'
import { lately, WARM_MS, warmth } from '../src/moments/warm.ts'

const after = (...secs: number[]): number =>
  warmth(secs.reduce<readonly number[]>((events, s) => lately(events, s * 1000), []).length)

describe('ring warmth', () => {
  it('warms when events cluster inside a minute and stays cool at routine pace', () => {
    expect(after(0)).toBe(0)
    expect(after(0, 20)).toBe(0)
    expect(after(0, 20, 40)).toBe(1)
    expect(after(0, 10, 20, 30, 40)).toBe(2)
    expect(after(0, 5, 10, 15, 20, 25, 30, 35)).toBe(3)
    expect(after(0, 45, 90, 135, 180, 225)).toBe(0)
  })

  it('cools events older than a minute and drops future-clocked timestamps', () => {
    expect(lately([0, 30_000], WARM_MS)).toEqual([30_000, WARM_MS])
    expect(lately([900_000], 1_000)).toEqual([1_000])
  })
})

describe('RingLap and EdgeLight markup', () => {
  it('exposes progressbar semantics when labelled and hides purely decorative rings', () => {
    const labelled = renderToStaticMarkup(h(RingLap, { share: 0.72, label: 'Sales goal' }))
    expect(labelled).toContain('role="progressbar"')
    expect(labelled).toContain('aria-label="Sales goal"')
    expect(labelled).toContain('aria-valuenow="72"')
    expect(labelled).not.toContain('aria-hidden="true" role=')

    const decorative = renderToStaticMarkup(h(RingLap, { share: 0.5, won: true, playKey: 'win' }))
    expect(decorative).toContain('data-won=""')
    expect(decorative).toContain('mo-ring-glint')
    expect(decorative).not.toContain('role="progressbar"')
    expect(decorative).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })

  it('renders EdgeLight in its own length, so that it goes all the way round a frame of any size, with contained/tone attributes', () => {
    const html = renderToStaticMarkup(h(EdgeLight, { contained: true, tone: 'action', radius: 18, playKey: 'k' }))
    expect(html).toContain('data-contained=""')
    expect(html).toContain('data-tone="action"')
    expect(html).toContain('pathLength="1000"'); expect(html).not.toContain('vector-effect')
    expect(html).toContain('aria-hidden="true"')
  })
})
