// @vitest-environment jsdom
// The small script that sits in a customer's page: what broke is told once, without a word of what they typed, and a form only when it failed twice.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { trouble, type Trouble } from '../workspace/src/outside/trouble.ts'

let sent: { page: string; all: Trouble[] }[] = [], answers: () => Promise<Response>
const real = globalThis.fetch
beforeEach(() => { vi.useFakeTimers(); sent = []; answers = async () => new Response(null, { status: 502 }); history.replaceState(null, '', '/o/secretkey123'); window.fetch = (async (to: string, how?: RequestInit) => { if (to !== '/in/trouble') return answers(); sent.push(JSON.parse(how!.body as string)); return new Response(null, { status: 204 }) }) as typeof fetch; trouble('/in/trouble', 25) })
afterEach(() => { vi.useRealTimers(); window.fetch = real; dispatchEvent(new Event('pagehide')) })
const later = () => vi.advanceTimersByTimeAsync(2_000), fell = (error: Error) => dispatchEvent(new ErrorEvent('error', { error })), form = (file = false) => { const one = new FormData(); one.set('name', 'Linh'); if (file) one.set('f', new File(['x'], 'a.jpg')); return fetch('/o/secretkey123/send', { method: 'POST', body: one }).catch(() => null) }

it('tells what kind of error it was and where, once, and never what it said', async () => {
  const error = new TypeError('Linh Tran, 12 Mill Lane'); error.stack = 'TypeError: Linh Tran, 12 Mill Lane\n    at pay (https://team.test/s/a/x1.js:1:40)'; fell(error); fell(error); await later()
  expect(sent).toEqual([{ page: 'o', all: [{ name: 'TypeError', stack: '    at pay (https://team.test/s/a/x1.js:1:40)' }] }]); expect(JSON.stringify(sent)).not.toMatch(/Linh|Mill|secretkey/)
})
it('says nothing of a form that failed once, and tells the second time', async () => { await form(); await later(); expect(sent).toEqual([]); await form(); await form(); await later(); expect(sent).toEqual([{ page: 'o', all: [{ name: 'Form 502', times: 2 }] }]) })
it('a file is a file, and one that got there in between begins anew', async () => {
  await form(true); answers = async () => new Response('{}', { status: 200 }); await form(true); answers = async () => { throw new TypeError('Failed to fetch') }; await form(true); await later(); expect(sent).toEqual([]); await form(true); await later(); expect(sent[0]!.all).toEqual([{ name: 'Upload 0', times: 2 }])
})
it('waits for the net, and leaves alone what the server wrote down itself', async () => {
  answers = async () => new Response(null, { status: 500 }); await form(); await form(); await later(); expect(sent).toEqual([]); const on = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false); fell(new RangeError('x')); await later(); expect(sent).toEqual([]); on.mockReturnValue(true); dispatchEvent(new Event('online')); await later(); expect(sent[0]!.all[0]!.name).toBe('RangeError')
})
