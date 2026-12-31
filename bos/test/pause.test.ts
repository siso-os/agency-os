import { describe, expect, it } from 'vitest'
import { Away } from '../workspace/src/base/model.ts'
import { away, pause } from '../workspace/src/base/pause.ts'

describe('a page that asks a server again', () => {
  it('waits longer each time, and a minute at most', () => {
    expect([0, 1, 2, 3, 4, 5, 40].map((n) => pause(3_000, n))).toEqual([3_000, 6_000, 12_000, 24_000, 48_000, 60_000, 60_000])
  })
  it('asks a full server every five minutes, and right after it opens', () => {
    const full = Object.assign(new Away('full'), { until: 10_000_000 })
    expect(pause(3_000, 0, full, 0)).toBe(300_000)
    expect(pause(3_000, 9, full, 9_990_000)).toBe(11_000)
    // A clock past that moment waits as for any other.
    expect(pause(3_000, 1, full, 10_000_001)).toBe(6_000)
  })
  it('takes over what the server says of itself, and nothing that is no sentence', async () => {
    const said = await away(new Response(JSON.stringify({ why: 'Full until midnight.', full: 5 }), { status: 503 }))
    expect([said.message, said.until]).toEqual(['Full until midnight.', 5])
    const page = await away(new Response('error code: 1101', { status: 500 }))
    expect([page.message, page.until]).toEqual(['The server does not answer', undefined])
  })
})
