// Signed out while somebody works: what they asked for waits, and goes again when the same person is back. Nobody else gets any of it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { Browser, WORD, named, open, shutAll, type Os } from './workspace-ways-kit.ts'

const kept = new Map<string, string>()
beforeEach(() => { kept.clear(); vi.stubGlobal('location', { protocol: 'http:', hash: '#/docs/x', origin: 'http://team.test', pathname: '/' }); vi.stubGlobal('localStorage', new Proxy({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) }, removeItem: (key: string) => { kept.delete(key) } }, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) })) })
afterEach(async () => { vi.unstubAllGlobals(); await shutAll() })
const page = async (os: Os, browser: Browser) => {
  vi.stubGlobal('fetch', (path: string, how: RequestInit = {}) => browser.ask(how.method ?? 'GET', path, how.body ? JSON.parse(how.body as string) : undefined))
  const source = serverSource('/api', { doors: true, who: await browser.who() }), box = await Box.open(source, () => { throw new Error('It is there already') }); return { source, box }
}
const soon = () => new Promise((done) => { setTimeout(done, 20) })

describe('signed out in the middle of it', () => {
  it('keeps the page, holds what was changed, and sends it once the same person is in again', async () => {
    const os = await open(), bob = await named(os, 'bob'), { source, box } = await page(os, bob), heard = vi.fn(); source.out!.hear(heard)
    const other = new Browser(os, '10.0.0.2'); await other.enter('bob', WORD); for (const one of (await (await other.ask('GET', '/api/sessions')).json()) as { id: string; here?: boolean }[]) if (!one.here) await other.ask('DELETE', `/api/sessions/${one.id}`)
    const bobs = box.one('person', 'bob')!; box.put('person', { ...bobs, about: 'written while signed out' }); const asked = source.sessions!.list(); await soon()
    expect(source.out!.now()).toBe(true); expect(heard).toHaveBeenCalledTimes(1); expect(location.hash).toBe('#/docs/x'); expect(os.box.one('person', 'bob')!.about).toBeUndefined(); expect(box.one('person', 'bob')!.about).toBe('written while signed out')
    expect(await source.door!.enter('bob', 'not my password').catch((error: Error) => error.message)).toBeTruthy(); expect(source.out!.now()).toBe(true)
    source.out!.back((await source.door!.enter('bob', WORD))!, true); await box.settled()
    expect(source.out!.now()).toBe(false); expect(os.box.one('person', 'bob')!.about).toBe('written while signed out'); expect((await asked).length).toBeGreaterThan(0)
  })
  it('sends nothing of theirs under the name of whoever comes in instead', async () => {
    const os = await open(); await named(os, 'cy'); const bob = await named(os, 'bob'), { source, box } = await page(os, bob); localStorage.setItem('ws-drafts-x', 'half a message')
    await bob.ask('POST', '/api/door/leave'); box.put('person', { ...box.one('person', 'bob')!, about: 'mine' }); await soon(); expect(source.out!.now()).toBe(true)
    const who = await source.door!.enter('cy', WORD); source.out!.back(who!, who === 'bob'); await soon()
    expect(who).toBe('cy'); expect(source.out!.now()).toBe(true); expect(os.box.one('person', 'bob')!.about).toBeUndefined(); expect(localStorage.getItem('ws-drafts-x')).toBeNull()
  })
})
