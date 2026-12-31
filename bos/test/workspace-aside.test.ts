// @vitest-environment node
// A business that is shut for a moment while somebody is alone with its file: whoever was inside gets their answer first, whoever comes meanwhile is asked to
// wait, and nobody inside can keep it from shutting.
import { afterEach, expect, it, vi } from 'vitest'
import { standing } from '../workspace/src/server/aside.ts'
import type { Open } from '../workspace/src/server/start.ts'

afterEach(() => { vi.useRealTimers() })
const ask = (path = '/api/moving') => new Request(`http://here.invalid${path}`)

/** Each opening has its own file, and says that it broke once that is closed. `/slow` waits until it is let go, `/breaks` throws. */
async function business() {
  let opened = 0, letGo = () => {}; const slow = new Promise<void>((done) => { letGo = done }), did: string[] = []
  const stand = await standing({
    open: async () => { const n = ++opened; let shut = false; return { os: { close: async () => { shut = true; did.push(`shut ${n}`) }, broken: () => shut }, writersOpen: () => true, line: () => {} } as unknown as Open },
    answering: ({ os }) => async (request) => {
      const { pathname } = new URL(request.url); if (pathname === '/breaks') { await Promise.resolve(); throw new Error('It broke.') }
      if (pathname === '/slow') await slow
      return new Response(null, { status: (os as unknown as { broken(): boolean }).broken() ? 500 : 200 })
    },
    shown: async () => new Response('a page'), lost: (error) => { throw error },
  })
  return { stand, did, letGo }
}

it('answers whoever was inside before it shuts, and asks who comes meanwhile to wait', async () => {
  const { stand, did, letGo } = await business(), inside = stand.handle(ask('/slow'), 'x'), away = stand.aside(async () => { did.push('alone'); return 'done' })
  expect((await stand.handle(ask(), 'x')).status).toBe(503); expect(did).toEqual([])
  letGo(); expect((await inside).status).toBe(200); expect(await away).toBe('done'); expect(did).toEqual(['shut 1', 'alone'])
  expect((await stand.handle(ask(), 'x')).status).toBe(200)
})
it('does not wait for ever for somebody who never gets an answer', async () => {
  vi.useFakeTimers()
  const { stand, did, letGo } = await business(), inside = stand.handle(ask('/slow'), 'x'), away = stand.aside(async () => { did.push('alone') })
  await vi.advanceTimersByTimeAsync(4_000); expect(did).toEqual([])
  await vi.advanceTimersByTimeAsync(2_000); await away; expect(did).toEqual(['shut 1', 'alone'])
  letGo(); await inside
})
it('shuts at once when nobody is inside, also after somebody for whom it broke', async () => {
  vi.useFakeTimers()
  const { stand, did } = await business(); await expect(stand.handle(ask('/breaks'), 'x')).rejects.toThrow('It broke.')
  expect(await stand.aside(async () => did.length)).toBe(1)
})
