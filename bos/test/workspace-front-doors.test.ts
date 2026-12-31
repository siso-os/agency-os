// origin: siso build. The real program passes on only the addresses `front.ts` names. A door of `server.ts` that is not among them works in every test that
// asks the server itself and answers 404 to a customer: the pages for customers, parcels and photos of a site were all shut like that.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { front, fromIts, PLACES } from '../workspace/src/server/front.ts'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import { SITE_CHECK_AT } from '../workspace/src/after/site-check-door.ts'

const SERVER = readFileSync(new URL('../workspace/src/server/server.ts', import.meta.url), 'utf8')
/** Every address the server's front hall looks at, one letter further where more has to follow. */
const doorsIn = (code: string) => [...new Set([...code.matchAll(/\bpathname(?: === |\.startsWith\()'(\/[a-z./-]+)'/g)].map(([, one]) => (one!.endsWith('/') ? `${one}x` : one!.endsWith('oauth-') ? `${one}protected-resource` : one!)))]

describe('the front of the real program', () => {
  it('passes on every door of the server', () => {
    const doors = doorsIn(SERVER); for (const one of ['/k', '/k/x', '/d/x', '/v/x', '/check/x', '/p/x', '/goods/specs', '/in/shop/x', '/.well-known/oauth-protected-resource']) expect(doors).toContain(one)
    expect(doors.filter((one) => !PLACES.test(one)), 'a door the real program answers with 404: add it to PLACES in server/front.ts').toEqual([])
  })
  it('sends a customer on to their page and the rest to the built pages', async () => {
    const others = async () => new Response('server'), shown = async () => new Response('built'), ask = async (path: string) => (await front(new Request(`http://shop.test${path}`), {}, { others, shown })).said.text()
    for (const path of ['/k', '/k/in/abc', '/d/abc', '/s/', `${SITE_CHECK_AT}abc`]) expect(await ask(path), path).toBe('server')
    for (const path of ['/', '/assets/x.js', '/kitchen', '/checkout']) expect(await ask(path), path).toBe('built')
  })
  it('keeps what a customer presses on their page away from the app behind', async () => {
    const own = { old: { open: async () => null, whole: {} } } as unknown as Record<string, OwnDoor>, went: string[] = []
    const press = async (from: string, to: string) => { went.length = 0; await front(new Request(`http://shop.test${to}`, { method: 'POST', headers: { referer: `http://shop.test${from}`, 'sec-fetch-site': 'same-origin' } }), own, { others: async (one) => { went.push(new URL(one.url).pathname); return new Response('') }, shown: async () => new Response('', { status: 405 }) }); return went[0] }
    for (const [from, to] of [['/k/in/abc', '/k/in/abc'], ['/k', '/k/returns'], ['/check/abc', '/check/abc'], ['/t/abc', '/t/abc'], ['/s/orders/1', '/s/cart']] as const) expect(await press(from, to), `${from} to ${to}`).toBe(to)
    for (const door of doorsIn(SERVER).filter((one) => !/^\/(api|app)(\/|$)/.test(one))) expect(fromIts(new Request(`http://shop.test/k`, { headers: { referer: `http://shop.test${door}` } })), door).toBe(false)
    expect(await press('/don-hang', '/api/orders')).toBe('/api/own/old/api/orders')
  })
  it('keeps links for photos of a site away from the web shop', () => { expect(SITE_CHECK_AT.startsWith('/s/')).toBe(false); expect(SERVER).not.toMatch(/pathname\.startsWith\('\/s\/'\)\) return await siteCheck/) })
})
