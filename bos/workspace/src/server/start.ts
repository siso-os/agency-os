/// <reference types="node" />
// origin: siso build. Starts the business: the pages, the server behind them and everything kept, in one process.
//   node dist-server/start.js                 PORT (4600), HOST (127.0.0.1), DATA (./data), ADDRESS (https://team.example.com)
//                                             SEAL: the key what is secret is sealed with, 32 letters or more. Left out: made the first
//                                             time and kept in DATA beside the business, never in a backup
//                                             ICE: who helps two browsers in a call find each other, as the list a browser takes,
//                                             for offices whose network lets nothing straight through:
//                                             [{"urls":"turn:turn.example.com:3478","username":"…","credential":"…"}]
//                                             MANAGED=1: open existing data read-only until a restart with WRITERS_OPEN=1
//                                             or removal of WRITERS_PAUSED_FILE. PROBE_ONLY=1 stays read-only.
//                                             COPIES: the folder the backups lie in (DATA/copies). The newest is looked at every day
//                                             BACKUP_STATUS: the note the backup's own timer leaves about the copies in another place (/var/lib/bos-backup/status.json). It is
//                                             all this server reads of them: the keys to the copies lie where it never looks. Left out: the owner is told there are none
//   node dist-server/start.js link [person]   prints a new way in, for the owner or for the person with that id or email
//   node dist-server/start.js backup [file]   the whole of it in one file, while it runs. Without one, a new one in COPIES
//   node dist-server/start.js back [file]     goes back to a backup, while it stands still. Without one, to the newest of before an update that
//                                             this version cannot read: one is laid in COPIES by itself. What is there now is laid there too
//   node dist-server/start.js check [file]    reads a backup through; without one, what the business would open with (`src/first.ts`)
//   node dist-server/start.js move-in <file> [--dry] [--leave order/1041,payment/77]     brings a whole business in out of one file (`src/moving`), while it
//                                             stands still. --dry only looks, also while it runs. --leave: what cannot come and may stay out
//   node dist-server/start.js move-undo [--dry] [--keep]   takes the last one back. --keep: what is used here since then stays
//   node dist-server/start.js move-back <file>             writes out what was made here since, for the system it came from
//                                             By npm the choices go behind two dashes, `npm start -- move-in <file> --dry`: npm keeps them otherwise
//   node dist-server/start.js demo            open without signing in, on this machine alone, and in anybody's seat
import { purposeUploads } from './purpose-upload.ts'
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { worthOf } from '../order-rules/order.ts'
import type { Order } from '../base/model.ts'
import { readdir, readFile } from 'node:fs/promises'
import { setPriority } from 'node:os'
import { createServer, request as plainLine, type IncomingMessage, type ServerResponse } from 'node:http'
import { request as sealedLine } from 'node:https'
import type { AddressInfo } from 'node:net'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { Readable, type Duplex } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { first } from '../first.ts'
import { mainShop } from '../shop/shops.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { House, Ice } from '../base/model.ts'
import { readOffsiteStatus } from '../../ops/restore/read-offsite-status.mjs'
import { standing, type Standing } from './aside.ts'
import { copiesIn } from './copies.ts'
import { doors } from './doors.ts'
import { assertZeroEgressIce, filterLocalIce, isLocalOnly, isZeroEgress } from './egress.ts'
import { hostStatus } from './host-status.ts'
import { version } from './foundation.ts'
import { checkCopy, copiesOf, goBack, holdOf, raiseFile, sqliteKeep } from './keep.ts'
import { mind } from './mind.ts'
import { hide } from './say.ts'
import { openPhotos } from './photos.ts'
import { openPost, openReach } from './reach.ts'
import { PLACES, alone, front, fromIts, toIts, appBehind, thisBuild } from './front.ts'
import { wireOf, type OwnDoor } from './own.ts'
import { holderOf, pageAsked } from '../base/holder.ts'
import { serve, type Served, type Serving } from './server.ts'
import { ownerOf } from './sight.ts'
import { LEAST_KEY } from './seal.ts'
import { faultsIn } from './sound.ts'
import { facesOf, type Pictures } from './web.ts'
import { WITH } from './with.ts'
import { loadBundles } from './extension-bundles.ts'
import { servicesOf } from './extensions.ts'
import { extensionsHere } from './extensions-found.ts'
import { applyClientBrandToHeld, loadClientBundles, loadClientRepo, type ClientBrand } from './client-repo.ts'

const zip = promisify(gzip)
export interface Open { os: Served; /** Loaded Layer-3 client repository brand metadata when booted with `CLIENT_REPO`. */ readonly clientBrand?: ClientBrand; writersOpen(): boolean; /** For `node:http`, or as a middleware. */ node(request: IncomingMessage, response: ServerResponse): Promise<void>; /** For its `upgrade`: a line that stays open, to an app that runs behind (own.ts). */ line(request: IncomingMessage, socket: Duplex, head: Uint8Array): void; /** Beside `npm run dev`, where the pages are somebody else's: the address of this request at the app behind, when it is one for it. `missing`: a file those pages do not have. */ its(request: IncomingMessage, missing?: boolean): string | null }
type Handle = (request: Request, from: string) => Promise<Response>
type Own = Record<string, OwnDoor>

/** A `fetch` handler on `node:http`. With an `address` a proxy stands in front, and the last name it wrote down is who asked. */
export const onNode = (handle: Handle, address?: string) => async (request: IncomingMessage, response: ServerResponse) => {
  const { method = 'GET', headers } = request, told = address ? String(headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() : ''
  const stop = new AbortController()
  response.on('close', () => stop.abort())
  try {
    const url = new URL(request.url ?? '/', `${address?.startsWith('https:') ? 'https' : 'http'}://${headers.host ?? 'localhost'}`), lines = new Headers()
    for (const [name, value] of Object.entries(headers)) if (value !== undefined && !name.startsWith(':')) for (const one of [value].flat()) lines.append(name, one)
    const bare = method === 'GET' || method === 'HEAD', asked = new Request(url, { method, headers: lines, signal: stop.signal, ...(bare ? {} : { body: Readable.toWeb(request) as ReadableStream, duplex: 'half' }) } as RequestInit)
    const answer = await handle(asked, told || (request.socket.remoteAddress ?? ''))
    for (const [name, value] of answer.headers) if (name !== 'set-cookie') response.setHeader(name, value)
    if (answer.headers.getSetCookie().length) response.setHeader('set-cookie', answer.headers.getSetCookie())
    response.statusCode = answer.status
    // Turned away before the body was read to its end: the rest of it is not waited for.
    if (!request.complete && !bare) response.setHeader('connection', 'close')
    // What comes line by line is not waited for to its end.
    if (/(?<!nd)json|javascript|text\/(css|html)|svg/.test(answer.headers.get('content-type') ?? '') && !answer.headers.has('content-encoding')) {
      let body: Uint8Array = new Uint8Array(await answer.arrayBuffer())
      response.setHeader('vary', [answer.headers.get('vary'), 'accept-encoding'].filter(Boolean).join(', '))
      if (body.length > 1_400 && /\bgzip\b/.test(String(headers['accept-encoding'] ?? ''))) { body = await zip(body); response.setHeader('content-encoding', 'gzip') }
      response.setHeader('content-length', body.length); response.end(method === 'HEAD' ? undefined : body)
    } else if (!answer.body || method === 'HEAD') response.end()
    else { response.flushHeaders(); await pipeline(Readable.fromWeb(answer.body as Parameters<typeof Readable.fromWeb>[0]), response) }
  } catch (error) {
    // A page that was closed in the middle of an answer is nothing to report.
    if (stop.signal.aborted) return
    if (!(error instanceof TypeError)) console.error(error)
    if (response.headersSent) response.destroy(); else { response.statusCode = 400; response.end() }
  }
}

/** The browser's end of a line that stays open, joined to the app behind it. Who asks is seen where everything else is: nobody gets a line that would not get an answer. */
export const onLine = (handle: Handle, own: Own, address?: string) => (request: IncomingMessage, socket: Duplex, head: Uint8Array) => {
  const { headers, url = '/' } = request, no = (status = 404) => socket.end(`HTTP/1.1 ${status} No\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`, () => socket.destroy())
  socket.on('error', () => socket.destroy())
  void (async () => {
    const lines = new Headers(); for (const [name, value] of Object.entries(headers)) if (value !== undefined) lines.set(name, String(value))
    const asked = new Request(new URL(url, `${address?.startsWith('https:') ? 'https' : 'http'}://${headers.host ?? 'localhost'}`), { headers: lines }), name = appBehind(own), said = await handle(name && !asked.url.includes('/api/own/') ? toIts(name, asked) : asked, ''), wire = wireOf(said)
    if (!wire) return no(said.status < 400 ? 404 : said.status)
    const to = new URL(wire.to), key = Object.entries(headers).filter(([one]) => /^(upgrade|connection|sec-websocket-.*)$/.test(one)) as [string, string][]
    const over = (to.protocol === 'https:' ? sealedLine : plainLine)(to, { headers: { ...Object.fromEntries(wire.headers.filter(([one]) => !/^(sec-|accept-encoding$)/.test(one))), ...Object.fromEntries(key), host: to.host } })
    over.on('error', () => { if (socket.writable) no(502) })
    over.on('response', (back) => { no(back.statusCode); back.resume() })
    over.on('upgrade', (back, far, first) => {
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(back.headers).filter(([one]) => one !== 'set-cookie').map(([one, value]) => `${one}: ${String(value)}`).join('\r\n')}\r\n\r\n`)
      if (first.length) socket.write(first); if (head.length) far.write(head)
      // Whoever leaves, the other is let go too, once it has what was said last: Node would hold half of it open.
      for (const [one, other] of [[socket, far], [far, socket]] as const) { one.on('error', () => other.destroy()); one.on('end', () => other.end(() => other.destroy())); one.on('close', () => other.destroy()); one.pipe(other, { end: false }) }
    })
    const end = () => socket.destroy()
    socket.on('close', () => { wire.signal?.removeEventListener('abort', end); over.destroy() })
    if (wire.signal?.aborted) return end()
    wire.signal?.addEventListener('abort', end, { once: true })
    over.end()
  })().catch((error) => { console.error(error); no(500) })
}

/** "harbour" is `ground-harbour-<hash>.webp` among the built pages. */
const picturesIn = (folder: string): Pictures => async (name) => {
  const start = `ground-${name.replace(/ and | /g, '-')}-`, found = /^[a-z ]+$/.test(name) ? (await readdir(folder).catch(() => [])).find((one) => one.startsWith(start) && one.endsWith('.webp')) : undefined
  return found ? { bytes: new Uint8Array(await readFile(join(folder, found))), type: 'image/webp' } : null
}
export function iceOf(words: string, env: NodeJS.ProcessEnv = process.env): Ice[] {
  let all: unknown
  try { all = JSON.parse(words) } catch { throw new Error('ICE has to be a list like [{"urls":"stun:stun.example.com:3478"}]') }
  if (!Array.isArray(all) || !all.every((one: Partial<Ice> | null) => {
    if (!one || typeof one !== 'object') return false
    if (typeof one.urls === 'string') return one.urls.trim().length > 0
    return Array.isArray(one.urls) && one.urls.length > 0 && one.urls.every((u) => typeof u === 'string' && u.trim().length > 0)
  })) {
    throw new Error('ICE has to be a list like [{"urls":"stun:stun.example.com:3478"}]')
  }
  const parsed = all as Ice[]
  if (isZeroEgress((name) => env[name])) assertZeroEgressIce(parsed)
  return parsed
}
/** Resolves ICE servers from env: defaults to [] in local-only / zero-egress mode, fails closed on external ICE under ZERO_EGRESS=1. */
export function resolveIce(env: NodeJS.ProcessEnv = process.env): Ice[] | undefined {
  const read = (name: string) => env[name]
  const raw = env.ICE?.trim()
  if (raw) {
    const parsed = iceOf(raw, env)
    return isLocalOnly(read) && !isZeroEgress(read) ? filterLocalIce(parsed) : parsed
  }
  if (isZeroEgress(read) || isLocalOnly(read)) return []
  return undefined
}
/** The key of this server: the one it is given, or one of its own beside what is kept. A copy of the business does not have it in it. */
function sealOf(data: string): string {
  const given = process.env.SEAL?.trim()
  if (given) { hide(given); if (given.length < LEAST_KEY) throw new Error(`SEAL has to be ${LEAST_KEY} letters or more`); return given }
  const file = join(data, 'seal.key')
  if (!existsSync(file)) { mkdirSync(data, { recursive: true, mode: 0o700 }); writeFileSync(file, Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex'), { mode: 0o600, flag: 'wx' }) }
  const made = readFileSync(file, 'utf8').trim(); hide(made); return made
}
/** What this business built for itself and laid beside the core. Client-repo bundles fail closed; OWN_BUNDLES logs and skips bad ones. */
async function withBundles(folder = process.env.OWN_BUNDLES?.trim(), clientBundlesDir?: string): Promise<Pick<Parameters<typeof serve>[0], 'extensions' | 'countryPack'>> {
  if (!folder && !clientBundlesDir) return {}
  const extensions = extensionsHere()
  if (clientBundlesDir) await loadClientBundles(clientBundlesDir, extensions)
  if (folder && resolve(folder) !== clientBundlesDir) {
    const { refused } = await loadBundles(folder, extensions)
    for (const { id, code, why } of refused) console.error(`extension ${id} is left out (${code}): ${why}`)
  }
  return { extensions, ...servicesOf(extensions) }
}
/** The workspace kept in `data`, open. The clock of its rules is the house's: nine in the morning is nine there. */
export async function openServer({ data, address, built, demo, accounts, uploadCaps, moving, clientRepo, backupStatus = process.env.BACKUP_STATUS?.trim() || undefined }: { data: string; /** Where an owner moves a business in (`moving/desk.ts`). */ moving?: Serving['moving']; uploadCaps?: import('../base/upload.ts').UploadCaps; accounts?: Serving['accounts']; address?: string; /** Where the built pages lie. */ built?: string; /** Everybody's seat is open: `seatOf`. */ demo?: boolean; /** Layer-3 client repository directory (`CLIENT_REPO`). Fails closed when set and invalid. */ clientRepo?: string; /** The file the backup's own timer writes what it saw into; left out, nothing is read. */ backupStatus?: string }): Promise<Open> {
  const status = process.env.HOST_STATUS
  const resolvedIce = resolveIce(process.env)
  const rawClientRepo = clientRepo !== undefined ? clientRepo : process.env.CLIENT_REPO
  const loadedClient = rawClientRepo !== undefined && (clientRepo !== undefined || rawClientRepo.trim() !== '')
    ? loadClientRepo(rawClientRepo.trim())
    : undefined
  const bundles = await withBundles(process.env.OWN_BUNDLES?.trim(), loadedClient?.bundlesDir)
  const initialFirst = loadedClient ? async () => applyClientBrandToHeld(await first(), loadedClient.brand) : first
  const keep = sqliteKeep(data)
  const tag = !process.env.FOLLOW_VERSION && keep.writersOpen() && process.env.APP_VERSION
  if (tag) await version('start', tag, keep)
  const uploads = purposeUploads(keep, () => uploadCaps ?? os.box.one('house', 'house')?.uploadCaps ?? {})
  const os = await serve({ accounts, keep: uploads.keep, first: initialFirst, address, ...(status ? { machine: () => hostStatus(status) } : {}), reach: openReach(), post: openPost(), photos: openPhotos(), copies: copiesIn(copiesOf(data), Date.now, (file) => keep.backup(file)), paused: holdOf(data, dirname(fileURLToPath(import.meta.url))), ...(moving ? { moving } : {}), ...(backupStatus ? { offsite: () => readOffsiteStatus(backupStatus, { maxAgeSec: 900 }) } : {}), seal: sealOf(data), env: (name) => process.env[name], ...(built ? { pictures: picturesIn(join(built, 'assets')), fonts: facesOf(await readdir(join(built, 'assets')).catch(() => [])) } : {}), ...(resolvedIce !== undefined ? { ice: resolvedIce } : {}), ...WITH, ...bundles, ...(loadedClient ? { clientBrand: loadedClient.brand } : {}), ...(demo ? { seats: true } : {}) })
  os.fetch = uploads.wrap(os.fetch)
  let zone = ''
  const wind = () => { const house = os.box.one('house', 'house') as House; if (house.zone !== zone) process.env.TZ = zone = house.zone }
  wind(); os.box.subscribe(wind)
  if (tag) await version('worked', tag, keep)
  return { os, ...(loadedClient ? { clientBrand: loadedClient.brand } : {}), writersOpen: keep.writersOpen, node: onNode((request, from) => os.fetch(request, from), address), line: onLine((request, from) => os.fetch(request, from), WITH.own ?? {}, address), its: ({ url = '/', headers }, missing) => {
    const name = appBehind(WITH.own), given = { url: `http://${headers.host ?? 'localhost'}${url}`, headers: new Headers(Object.entries(headers).filter((one): one is [string, string] => typeof one[1] === 'string' && !one[0].startsWith(':'))) }, at = new URL(given.url).pathname
    return name && (fromIts(given) || (at !== '/' && !PLACES.test(at) && (missing || /^(document|iframe)$/.test(given.headers.get('sec-fetch-dest') ?? '')))) ? `/api/own/${name}${url}` : null
  } }
}
/** The first time, and as long as nobody has come in: the owner's own way in. One that was sent and not pressed yet stays as it is: making another
 *  would end it, and a server starts again for many reasons. `start.js link` makes a new one on purpose. */
export async function welcome(os: Served, address: string): Promise<void> {
  if (WITH.who || await os.used()) return
  if (await os.hasValidOwnerLink()) return console.log('\n  An owner sign-in link is already waiting. To replace it with a new one: node dist-server/start.js link\n')
  console.log(`\n  Open this once, it is the owner's way in:\n  ${address}/${await os.link()}\n`)
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.vtt': 'text/vtt; charset=utf-8', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' }
/** Scripts from here only. Pictures and film may come from elsewhere: people paste their address into a page. */
/** What a page of it may load: whoever serves it somewhere else says the same. */
export const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' blob: https:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
/** Strict CSP under ZERO_EGRESS=1: forbids external https: origins for images, media, frames, and connections. */
export const ZERO_EGRESS_POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
export const policyFor = (env: NodeJS.ProcessEnv = process.env): string => (isZeroEgress((name) => env[name]) ? ZERO_EGRESS_POLICY : POLICY)
/** Parses one HTTP `bytes=` range against `total`; ignores malformed or multi-range headers (RFC 9110). */
function byteRange(header: string | null, total: number): { start: number; end: number } | 'unsatisfiable' | null {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
  if (!match || (!match[1] && !match[2])) return null
  if (total === 0) return 'unsatisfiable'
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return 'unsatisfiable'
    return { start: Math.max(0, total - suffix), end: total - 1 }
  }
  const start = Number(match[1]), rawEnd = match[2] ? Number(match[2]) : total - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(rawEnd) || start >= total || start > rawEnd) return 'unsatisfiable'
  return { start, end: Math.min(rawEnd, total - 1) }
}
/** The built pages in `folder`. What begins with a dot in there is nobody's; where the folder itself stands does not matter. */
export const pages = (folder: string): Handle => async (request) => {
  const { pathname } = new URL(request.url), asked = pathname === '/' ? '/index.html' : pathname
  let path: string
  try { path = resolve(folder, `.${decodeURIComponent(asked)}`) } catch { return new Response(null, { status: 400 }) }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
  const body = path.startsWith(folder + sep) && !path.slice(folder.length).includes(`${sep}.`) ? await readFile(path).catch(() => null) : null
  if (!body) return new Response('There is nothing here.', { status: 404 })
  const headers: Record<string, string> = {
    'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': asked.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'accept-ranges': 'bytes',
  }
  const range = byteRange(request.headers.get('range'), body.length)
  if (range === 'unsatisfiable') {
    return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${body.length}` } })
  }
  if (range) {
    const part = body.subarray(range.start, range.end + 1)
    return new Response(request.method === 'HEAD' ? null : part, {
      status: 206,
      headers: { ...headers, 'content-range': `bytes ${range.start}-${range.end}/${body.length}`, 'content-length': String(part.length) },
    })
  }
  return new Response(request.method === 'HEAD' ? null : body, { headers: { ...headers, 'content-length': String(body.length) } })
}

/** Everything at this address: the built pages, the server behind them, and an app that runs behind both (front.ts). */
export const answering = (os: Pick<Served, 'fetch' | 'shopHere'> & { box: Pick<Box, 'all'> }, own: Own, shown: Handle, address?: string): Handle => async (request, from) => {
  if (process.env.FOLLOW_VERSION && new URL(request.url).pathname === '/health' && new URL(request.url).searchParams.has('version'))
    return Response.json({ ...thisBuild(), version: process.env.FOLLOW_VERSION, shop: !!mainShop(os.box)?.on }, { headers: { 'cache-control': 'no-store' } })
  const holder = holderOf((name) => process.env[name]), page = holder && request.method === 'GET' ? new URL(request.url) : null
  if (page && page.pathname !== '/' && page.searchParams.has('embed') && !/\.\w+$/.test(page.pathname)) { const to = pageAsked(page.pathname + page.search); if (to) return new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store' } }) }
  const { said, its } = await front(request, own, { others: (one) => os.fetch(one, from), shown: (one) => shown(one, from), shopHere: os.shopHere }), { headers } = said
  const ours = its ? [] : [['x-content-type-options', 'nosniff'], ['referrer-policy', 'no-referrer'], ...(holder ? [] : [['x-frame-options', 'DENY']]), ['cross-origin-opener-policy', alone(own)], ['content-security-policy', holder ? policyFor().replace("frame-ancestors 'none'", `frame-ancestors ${holder.by.join(' ')}`) : policyFor()]]
  for (const [name, value] of [...ours, ...(address?.startsWith('https:') ? [['strict-transport-security', 'max-age=31536000']] : [])] as [string, string][]) if (!headers.has(name)) headers.set(name, value)
  return said
}

/** A copy nobody has opened is a hope: it is read from end to end before it is called one. */
const copySays = (file: string, checked = checkCopy(file)) => { const { things, files, people, at } = checked; return `${file} is whole and opens: ${things} things, ${files} files, ${people} people${at ? `, last changed ${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC` : ''}.` }

/** As `moving/command.ts` has them, which is only read when one is asked for. */
const MOVING: typeof import('../moving/command.ts').MOVES = ['move-in', 'move-undo', 'move-back']
async function main([what, name, ...more]: string[]) {
  const { env } = process, data = resolve(env.DATA || 'data'), port = Number(env.PORT || 4600), host = env.HOST || '127.0.0.1', address = env.ADDRESS?.replace(/\/+$/, '') || undefined, at = (port: number) => address ?? `http://${host === '0.0.0.0' || host === '::' ? 'localhost' : host}:${port}`
  if (what === 'store-totals') {
    const db = new DatabaseSync(join(data, 'business.db'), { readOnly: true })
    try {
      db.exec('BEGIN')
      const currency = String(db.prepare("SELECT json_extract(value,'$.currency') AS code FROM items WHERE kind='house' AND id='house'").get()?.code)
      const at = Date.now(), day = 86400000, since = Math.floor(at / day) * day - 13 * day
      const days = Array.from({ length: 14 }, (_, n) => ({ day: new Date(since+n*day).toISOString().slice(0,10), orders: 0, sales: 0 }))
      for (const row of db.prepare("SELECT value FROM items WHERE kind='order' AND json_extract(value,'$.at') BETWEEN ? AND ?").iterate(since,at)) {
        const order = JSON.parse(String(row.value)) as Order
        if (order.state === 'draft' || order.state === 'cancelled' || order.currency !== currency) continue
        const bucket = days[Math.floor((order.at-since)/day)]!
        bucket.orders++
        bucket.sales += worthOf(order)
      }
      console.log(JSON.stringify({ at, currency, days }))
    } finally { db.close() }
    return
  }
  if (address && !URL.canParse(address)) throw new Error('ADDRESS is the whole public address: https://team.example.com')
  const move = MOVING.find((one) => one === what)
  if (what && !move && !['link', 'backup', 'back', 'check', 'demo', 'raise'].includes(what)) throw new Error(`No such thing: ${what}. There is demo, link, backup, back, check, raise, move-in, move-undo and move-back.`)
  if (what === 'raise') { if (!name) throw new Error('Say which file: `npm start raise data/business.db`.'); const { from, to } = raiseFile(resolve(name)); return console.log(from === to ? `${name} is at step ${to} already.` : `${name} went from step ${from} to ${to}.`) }
  if (what === 'check' && name) return console.log(copySays(resolve(name)))
  if (what === 'check') {
    const held = await first(), faults = faultsIn(held), many = (of: 'table' | 'row' | 'person') => (held[of] ?? []).length
    if (faults.length) throw new Error(`What it opens with (src/first.ts) does not hold:\n${faults.map((one) => `  ${one}`).join('\n')}`)
    return console.log(`What it opens with holds: ${many('table')} tables, ${many('row')} rows, ${many('person') === 1 ? '1 person' : `${many('person')} people`}.`)
  }
  const demo = what === 'demo'
  if (demo && (address || !/^(127\.0\.0\.1|localhost|::1)$/.test(host))) throw new Error('A demo lets in whoever opens it, so it runs on this machine alone: leave out ADDRESS and HOST.')
  if (what && !demo && !existsSync(data)) throw new Error(`Nothing is kept in ${data} yet. DATA says where it is.`)
  if (move) return console.log(await (await import('../moving/command.ts')).movingCommand(move, name === undefined ? [] : [name, ...more], data))
  // Whoever works in the business goes first: the copy takes what they leave over.
  if (what === 'backup') { try { setPriority(19) } catch { /* it is made all the same */ } const to = name ? resolve(name) : join(copiesOf(data), `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}.db`), keep = sqliteKeep(data); mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); await keep.backup(to); await keep.close(); return console.log(`${copySays(to)} The key it seals secrets with is not in it: keep SEAL, or ${join(data, 'seal.key')}, somewhere else.`) }
  if (what === 'back') { const { from, aside, checked } = goBack(data, name); return console.log(`${copySays(from, checked)} The business goes on from there. What was there before is ${aside}.`) }
  if (what === 'link') {
    // Beside a server that runs: only the link is written, nothing of the workspace.
    const keep = sqliteKeep(data)
    try {
      const box = new Box(memorySource(), (keep.big ? await keep.big.allSmall() : await keep.all()).held), person = name ? box.all('person').find((one) => !one.agent && !one.left && (one.id === name || one.email === name)) : ownerOf(box)
      if (!person) throw new Error(name ? `Nobody here is ${name}` : 'Nobody lives here yet: start it first')
      console.log(`${at(port)}/#/door/${(await doors(keep, box, () => {}).link(person.id, null)).token}`)
    } finally { await keep.close() }
    return
  }
  const built = resolve(dirname(fileURLToPath(import.meta.url)), '../dist'), shown = pages(built), { besideIt, movingDesk, othersDone } = await import('../moving/door.ts')
  // A business that is being moved in goes to its end before anybody else opens the file.
  if (!demo) await othersDone(data)
  const moving = demo ? undefined : movingDesk({ data, runs: besideIt(realpathSync(process.argv[1]!), data), aside: (work) => stand.aside(work) })
  const stand: Standing = await standing({ open: () => openServer({ data, address, built, demo, moving }), answering: ({ os }) => answering(os, WITH.own ?? {}, shown, address), shown, lost: (error) => { console.error(error); process.exit(1) } })
  const server = createServer(onNode(stand.handle, address)); server.on('upgrade', (request, socket, head) => stand.line(request, socket, head))
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done) })
  // Asked for none (0), it is given one that is free: this is the one it has.
  const near = at((server.address() as AddressInfo).port)
  let ending = false
  const end = () => {
    if (ending) return
    ending = true
    // What is being written is finished; pages come back by themselves once it runs again.
    const shut = new Promise<void>((done) => { server.close(() => done()); setTimeout(() => { server.closeAllConnections(); done() }, 2_000) })
    stand.close().then(() => { setInterval(() => server.closeIdleConnections(), 50); return shut }).then(() => process.exit(0), (error) => { console.error(error); process.exit(1) })
  }
  // Whoever started it from a program of theirs hears where it stands: an update, and the page checks of a client's app. An update that is gone takes it along.
  if (process.send) {
    if (env.FOLLOW_VERSION) process.on('disconnect', end)
    process.send({ port: (server.address() as AddressInfo).port })
  }
  process.on('SIGTERM', end); process.on('SIGINT', end)
  // From here on nothing is printed that nobody may read. The owner's way in is said on purpose, and stands before it.
  // Whoever reads that it is open may already stop it: by now it ends as it should.
  console.log(`Open at ${near}, kept in ${data}`)
  if (demo) console.log(`\n  No sign-in here: whoever opens ${near} is in, and picks whose seat to take. Only on this machine.\n`)
  else if (stand.writersOpen()) await welcome(stand.now().os, near)
  mind()
  process.on('uncaughtException', (error) => { console.error(error); process.exit(1) })
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2)).catch((error: Error) => { console.error(error.message); process.exit(1) })
