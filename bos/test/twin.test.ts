// origin: siso build. Tests for the lightweight offline integration twin harness (fault injection, clock, provenance, zero egress).
import { describe, expect, it } from 'vitest'
import { checkProvenance, startTwin, twinClock, type TwinDef } from './twin.ts'

interface MockState { closed: string[] }

const OFFLOAD_TWIN: TwinDef<MockState> = {
  name: 'outside-service',
  initial: () => ({ closed: [] }),
  routes: [
    {
      method: 'POST',
      path: /^\/accounts\/close$/,
      provenance: { ref: 'contract:outside-close-v1', kind: 'reconstructed' },
      handle: ({ state, body, faults }) => {
        if (faults.has('503')) return { status: 503, body: { error: 'unavailable' } }
        const id = (body as { id?: string } | undefined)?.id ?? ''
        if (!state.closed.includes(id)) state.closed.push(id)
        return { status: 200, body: { outcome: 'closed', id } }
      },
    },
  ],
}

describe('integration twin harness', () => {
  it('simulates normal and faulted responses offline with controllable clock and provenance tracking', async () => {
    expect(checkProvenance(OFFLOAD_TWIN)).toEqual([])
    const clock = twinClock(1_000)
    const down = startTwin(OFFLOAD_TWIN, { id: 'outage', faults: ['503'] }, clock)
    const failRes = await down.fetch('https://example.invalid/accounts/close', { method: 'POST', body: JSON.stringify({ id: 'u1' }) })
    expect(failRes.status).toBe(503)
    expect(down.state.closed).toEqual([])
    expect(down.log[0]).toMatchObject({ status: 503, faulted: true, at: 1_000 })

    clock.advance(5_000)
    const ok = startTwin(OFFLOAD_TWIN, { id: 'happy' }, clock)
    const okRes = await ok.fetch('https://example.invalid/accounts/close', { method: 'POST', body: JSON.stringify({ id: 'u1' }) })
    expect(okRes.status).toBe(200)
    expect(ok.state.closed).toEqual(['u1'])
    expect(ok.provenanceUsed()).toEqual(['reconstructed:contract:outside-close-v1'])
    await expect(ok.fetch('https://example.invalid/unknown')).rejects.toThrow('TWIN_UNMATCHED_REQUEST')
  })
})
