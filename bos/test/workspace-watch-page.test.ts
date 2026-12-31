// @vitest-environment jsdom
// The page that says how the server stands: one line on top, and never yesterday's green. And a file that did not get there, told as a fault.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { Away, type Source } from '../workspace/src/base/model.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { minds } from '../workspace/src/snags/use-faults.ts'
import type { Run } from '../workspace/src/runs/names.ts'
import type { Watching } from '../workspace/src/watch/names.ts'
import Watch from '../workspace/src/watch/watch.tsx'

const MINUTE = 60_000
let at: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { setLocale('en'); sessionStorage.clear(); at = document.body.appendChild(document.createElement('div')); root = createRoot(at) })
afterEach(async () => { await act(async () => { root.unmount() }); at.remove(); vi.useRealTimers() })
const box = (more: Partial<Source> = {}) => new Box(Object.assign(memorySource(), more) as Source, bare({}, { id: 'ann', name: 'Ann' }))
const says = (part: Partial<Watching> = {}): Watching => ({ now: Date.now(), looked: Date.now() - 2 * MINUTE, wrong: [], things: [], copies: { looked: 0, many: 0 }, outside: { can: true, on: false }, ...part })
const run = (id: string, state: Run['state']): Run => ({ id, every: MINUTE, state, last: Date.now() - MINUTE, next: Date.now(), took: 5 })
async function show(now: () => Promise<Watching>, all: Run[] = [run('rules', 'well')]) { const none = async () => says(); await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box({ watch: { look: now, copy: none, outside: none, try: none, add: none, end: none, seen: none }, runs: { list: async () => all, lines: async () => [], now: async () => all[0]! } }) }, h(Watch)))) }); return () => at.querySelector('.ws-watch > header')!.textContent }

it('all is well: one line, and the rest is folded away', async () => { const top = await show(async () => says()); expect(top()).toBe('All wellLooked at 2 minutes ago. '); expect(at.querySelector('.ws-watch-wrong')).toBeNull(); expect(at.querySelectorAll('.ws-watch-rest section')).toHaveLength(0) })
it('only what is wrong stands open, a job that is wrong once and not twice', async () => {
  const since = Date.now() - 5 * MINUTE, top = await show(async () => says({ wrong: [{ id: 'job.lists', kind: 'jobs', level: 'morning', name: ['Lists', ''], line: ['It did not work', ''], page: 'settings/runs', since, times: 1, told: since, next: since, job: 'lists' }, { id: 'copies', kind: 'backup', level: 'now', name: ['The backup', ''], line: ['It does not open', ''], page: 'settings/runs', since, times: 0, next: since }] }), [run('rules', 'well'), run('lists', 'failed')])
  expect(top()).toContain('2 things are wrong'); expect(at.querySelectorAll('.ws-watch-wrong > li')).toHaveLength(1); expect(at.querySelector('.ws-watch-wrong')!.textContent).toContain('Rings at night'); expect(at.querySelector('.ws-watch-wrong')!.textContent).toContain('restore drill'); expect(at.querySelector('.ws-watch-rest')!.textContent).toContain('1 thing runs as it should')
})
it('shows the backup remedy next step when a copy is flagged wrong', async () => {
  await show(async () => says({ copies: { looked: Date.now(), at: Date.now() - MINUTE, size: 1024, many: 1, wrong: 'broken' } }))
  expect(at.querySelector('.ws-watch-rest')!.textContent).toContain('Replace the unreadable archive and test restoring a copy.')
})
it('when the one that looks stands still, it says since when, though nothing is known to be wrong', async () => { const top = await show(async () => says({ looked: Date.now() - 20 * MINUTE })); expect(top()).toContain('Nothing was looked at since'); expect(top()).not.toContain('All well') })
it('and when the server no longer answers, the page gets there by its own clock', async () => {
  vi.useFakeTimers(); let up = true; const top = await show(async () => { if (!up) throw new Away('No connection'); return says({ looked: Date.now() }) }); expect(top()).toContain('Looked at just now'); up = false
  await act(async () => { await vi.advanceTimersByTimeAsync(4 * MINUTE) }); expect(top()).toContain('Nothing was looked at since')
})
it('a file the server refused or fell over is told, one that met no server is not, and nobody reads its name', async () => {
  let fault: unknown; const one = box({ keepFile: async () => { throw fault } }), end = minds(one, () => 'Files'), send = async (error: unknown) => { fault = error; await expect(one.source.keepFile!('f', new Blob(['x']))).rejects.toBe(error); await new Promise((done) => { setTimeout(done, 150) }); return one.all('snag').map((each) => each.error) }, answered = (status: number, kind: new (says: string) => Error = Error) => Object.assign(new kind('Mia Marsh.pdf'), { status })
  expect(await send(new Away('No connection'))).toEqual([]); expect(await send(answered(502, Away))).toEqual([]); expect(await send(answered(403))).toEqual([]); expect(await send(answered(413))).toEqual(['Upload 413']); expect(await send(answered(500, Away))).toEqual(['Upload 413', 'Upload 500']); expect(JSON.stringify(one.all('snag'))).not.toContain('Marsh'); end()
})
