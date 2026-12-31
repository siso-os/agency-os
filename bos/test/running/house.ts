// A workspace on a port of its own with an app behind it, for the tests of a whole running app: the real server, its real front, and one person in it.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, request as ask } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bare } from '../../workspace/src/bare.ts'
import { sqliteKeep } from '../../workspace/src/server/keep.ts'
import type { OwnDoor } from '../../workspace/src/server/own.ts'
import type { running } from '../../workspace/src/server/running.ts'
import { serve, type Served } from '../../workspace/src/server/server.ts'
import { answering, onLine, onNode } from '../../workspace/src/server/start.ts'

export const KEY = 'a key both have'
export type Said = { status: number; headers: Record<string, string | string[] | undefined>; body: string }
export interface House { os: Served; at: string; get(path: string, more?: Record<string, string>, how?: { method?: string; body?: string | Uint8Array }): Promise<Said>; page(path: string, more?: Record<string, string>): Promise<Said>; cookie: string; shut(): Promise<void> }
export const doorOf = (open: ReturnType<typeof running>): OwnDoor => ({ open, whole: open.whole })
const start = bare({ name: 'Team', lang: 'en', at: 1 } as never), plain: Record<string, string> = { '/': 'our page' }
/** `pages`: what is built of ours, by its address. */
export async function house(own: Record<string, OwnDoor>, pages = plain, /** Its settings. */ env?: (name: string) => string | undefined): Promise<House> {
  const folder = mkdtempSync(join(tmpdir(), 'running-')), os = await serve({ keep: sqliteKeep(folder), seal: 'isolated test fixture only'.repeat(2), first: () => start, own, ...(env ? { env } : {}) })
  const handle = answering(os, own, async (request) => { const { pathname } = new URL(request.url), said = pages[pathname]; return said === undefined ? new Response('nothing', { status: 404 }) : request.method === 'GET' ? new Response(said, { headers: { 'content-type': pathname.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' } }) : new Response(null, { status: 405 }) })
  const server = createServer(onNode(handle)); server.on('upgrade', onLine((request, from) => os.fetch(request, from), own)); await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const get: House['get'] = (path, more = {}, { method = 'GET', body } = {}) => new Promise((done, fail) => { const one = ask(at + path, { method, headers: { cookie: made.cookie, ...(method === 'GET' ? {} : { origin: at }), ...more } }, (said) => { const parts: Buffer[] = []; said.on('data', (part) => parts.push(part)); said.on('end', () => done({ status: said.statusCode!, headers: said.headers, body: Buffer.concat(parts).toString() })) }); one.on('error', fail); one.end(body) })
  const made: House = { os, at, cookie: '', get, page: (path, more = {}) => get(path, { referer: `${at}/`, 'sec-fetch-dest': 'iframe', accept: 'text/html', ...more }), shut: async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); await os.close(); rmSync(folder, { recursive: true, force: true }) } }
  const link = (await os.link()).split('/').at(-1)!, came = await get('/api/door', { 'content-type': 'application/json' }, { method: 'POST', body: JSON.stringify({ link, name: 'Ann' }) })
  made.cookie = String(came.headers['set-cookie']).split(';')[0]!
  return made
}
