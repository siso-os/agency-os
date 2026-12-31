// The server's side of a business's own blocks. `own/debts/server.ts` answers everything under `/api/own/debts/`: whoever
// asks is signed in already, and a block that is switched off answers nobody.
//   export default door(async (request, who, box) => new Response('…'))      its own few lines
//   export default through({ at: 'http://127.0.0.1:5100', key: process.env.DEBTS_KEY })      an app that runs already, as it is
//   export default running({ at: 'http://127.0.0.1:3400', key: process.env.SHOP_KEY })       the same with all its pages (running.ts)
import type { Box } from '../base/box.ts'
import type { House, Person } from '../base/model.ts'
import type { More } from '../hands/mcp.ts'
import { isOn } from '../own/block.ts'
import {
  createOwnCompatHost,
  door,
  routeFor,
  verifyManifest,
  type Door,
  type GetKeys,
  type Identity,
  type LocalSession,
  type OwnBridge,
  type OwnBridgeLive,
  type OwnCompatManifest,
  type OwnDoorConfig,
  type OwnHands,
  type OwnRecords,
} from '../own/sdk.ts'
import { closedTo } from '../roles/pages.ts'
import { passFor, type Who } from './pass.ts'

export { door, type Door, type GetKeys, type OwnBridge, type OwnBridgeLive, type OwnCompatManifest, type OwnHands, type OwnRecords }

/** An app whose pages are this workspace's too. `wire`: where a request goes on, for somebody or for nobody in particular (`carry` in running.ts takes it there), or why it does not. `open`: what anybody may ask for without signing in here. */
export interface Whole {
  /** Optional back channel for a one-use handoff, never a browser login. */
  redeem?(request: Request, others: (request: Request) => Promise<Response>): Promise<Response>
  /** `held`: somebody who is in already at the app that shows our pages inside its own comes in with a word it signed, once. */
  login?: ReturnType<typeof import('./app-login.ts').appLogin> & { held?(word: string): Promise<import('./app-login.ts').Ticket | number> }
  open: string[]
  wire(request: Request, who: Who | null, sessionCookie?: string): Promise<Wire | Response>
}

/** A server, and whose it is. One app behind several blocks says which of its addresses belong to which: with one of them off, those are shut.
 *    export const parts = { debts: ['/api/debt'], till: ['/api/pos', '/api/receipt'] } */
export interface OwnDoor extends OwnDoorConfig {
  whole?: Whole
}

/** Does this address answer just now, for somebody whose roles open these pages (`null`: all)? What belongs to no block in particular is there as long as any of them is. */
export function answers(house: Pick<House, 'places'>, name: string, { parts }: OwnDoor, path: string, opens: ReadonlySet<string> | null = null, /** Shown to others first. */ closed?: ReadonlySet<string>): boolean {
  const there = (one: string) => isOn(house, one) && (!opens || opens.has(one)) && !closed?.has(one)
  if (!parts) return there(name)
  let plain = path; try { plain = decodeURIComponent(path) } catch { return false }
  // An address the app behind might read another way than we do (a hidden slash, a step back, an end in the middle) is no address.
  if (/%(2f|5c)/i.test(path) || /[\\%;\p{Cc}]/u.test(plain) || plain.split('/').some((one) => one === '.' || one === '..')) return false
  plain = plain.replace(/\/+/g, '/').toLowerCase()
  const whose = Object.keys(parts).filter((one) => parts[one]!.some((begins) => plain === begins || plain.startsWith(`${begins}/`)))
  return (whose.length ? whose : Object.keys(parts)).some(there)
}
/** Whose address this is, when nobody asked for a block by name. */
export const plainly = (doors: Record<string, OwnDoor>, path: string) => Object.entries(doors).find(([, { plain, parts }]) => plain && [...plain, ...Object.values(parts ?? {}).flat()].some((begins) => path === begins || path.startsWith(`${begins}/`)))?.[0]
/** "/m/debt?tab=late", a link the app behind sent somebody: the page here that is now. */
export function pageFor(doors: Record<string, OwnDoor>, { pathname, search }: URL): string | null {
  for (const [name, { links, parts }] of Object.entries(doors)) if (links && pathname.startsWith(links)) { const at = pathname.slice(links.length); if (/^[\w-]+(\/[\w-]+)*$/.test(at) && (parts ? Object.keys(parts) : [name]).includes(at.split('/')[0]!)) return `/${search}#/${at}` }
  return null
}
// Keep the live directory on this side of the wire. A copied identity is never authority to issue a ticket.
const directory = new WeakMap<Who, Pick<Box, 'one'>>()
export function whoIs({ id, name, access, email, roles }: Person, box: Pick<Box, 'one'>): Who {
  const held = (roles ?? []).flatMap((one) => box.one('role', one)?.name ?? [])
  const who = { id, name, access, ...(email ? { email } : {}), ...(held.length ? { roles: held } : {}) }
  directory.set(who, box)
  return who
}
export function currentStaff(who: Who) {
  const box = directory.get(who), person = box?.one('person', who.id)
  if (!box || !person || person.left || person.off || person.agent || person.access === 'guest') return null
  const { id, name, role, access } = person
  const roles = (person.roles ?? []).map(one => box.one('role', one)?.name)
  return roles.some(one => !one) ? null : { id, name, role, access, roles: roles as string[] }
}

/** Build a live capability session from the workspace-authenticated caller and live box state (never request headers). */
function sessionForCompat(manifest: OwnCompatManifest, who: Who, box: Pick<Box, 'one'>): LocalSession | null {
  const liveBox = directory.get(who) ?? box
  const person = liveBox?.one('person', who.id)
  if (!person || person.left || person.off || person.access === 'guest') return null
  const roleNames = (person.roles ?? []).flatMap(id => liveBox.one('role', id)?.name ?? [])
  const roles = [...new Set([person.access, ...roleNames].filter(Boolean))]
  if (!roles.length) return null
  const tenantId = manifest.data?.tenantId ?? liveBox.one('house', 'house')?.id
  // Owners receive all manifest-declared capabilities; non-owner members receive only read capabilities unless explicitly granted.
  const granted = person.access === 'owner'
    ? manifest.allowedCapabilities
    : manifest.allowedCapabilities.filter(cap => cap.endsWith('.read'))
  return {
    principalId: person.id,
    sessionEpoch: 0,
    roles,
    origin: manifest.origin,
    cookieJar: manifest.cookieJar,
    ...(tenantId ? { tenantId } : {}),
    grants: granted.flatMap(capability => roles.map(role => ({ role, capability }))),
  }
}

function deniedResponse(reason: string): Response {
  return Response.json({ ok: false, reason }, { status: 403, headers: { 'cache-control': 'no-store' } })
}

/** Wrap a Door handler behind `createOwnCompatHost` so every request passes explicit fail-closed capability checks. */
export function wrapCompatDoor(manifestInput: OwnCompatManifest, inner: Door): Door {
  const checked = verifyManifest(manifestInput)
  if (!checked.ok) throw new Error(checked.reason)
  const manifest = checked.manifest
  return async (request, who, box, keys) => {
    const url = new URL(request.url)
    const target = url.pathname + url.search
    const route = routeFor(manifest, target, request.method)
    if (!route) return deniedResponse('DENY_ROUTE_NOT_ALLOWED')
    const live = sessionForCompat(manifest, who, box)
    if (!live) return deniedResponse('DENY_PRINCIPAL_MISMATCH')
    const binding: Identity = {
      principalId: live.principalId,
      sessionEpoch: live.sessionEpoch,
      roles: [...live.roles],
      origin: live.origin,
      cookieJar: live.cookieJar,
      ...(live.tenantId !== undefined ? { tenantId: live.tenantId } : {}),
    }
    const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer()
    const host = createOwnCompatHost(manifest, {
      door: async (checkedReq) => {
        const forwarded = new Request(checkedReq.url, {
          method: checkedReq.method,
          headers: request.headers,
          signal: request.signal,
          ...(body !== undefined ? { body } : {}),
        })
        return inner(forwarded, who, box, keys)
      },
      current: () => live,
    })
    const result = await host('door', {
      target,
      method: request.method,
      capability: route.capability,
      binding,
      ...(live.tenantId !== undefined ? { tenantId: live.tenantId } : {}),
      ...(body !== undefined ? { body } : {}),
    })
    return result.ok ? result.response : deniedResponse(result.reason)
  }
}

/** Wrap a Layer 5 `OwnDoor` behind `createOwnCompatHost`. When `enforceCompat` is true, missing manifests fail closed. */
export function guardOwnDoor(name: string, entry: OwnDoor, options: { enforceCompat?: boolean } = {}): OwnDoor {
  if (!entry.compat) {
    if (!options.enforceCompat) return entry
    const failClosed: Door = () => deniedResponse('DENY_CAPABILITY_FORBIDDEN')
    return {
      ...entry,
      open: failClosed,
      ...(entry.bridge
        ? {
            bridge: (ctx) => {
              const live = entry.bridge!(ctx)
              return { ...live, ...(live.open ? { open: failClosed } : {}) }
            },
          }
        : {}),
    }
  }
  const checked = verifyManifest(entry.compat)
  if (!checked.ok) throw new Error(`own/${name}: invalid compat manifest (${checked.reason})`)
  if (checked.manifest.appId !== name) {
    throw new Error(`own/${name}: compat manifest appId "${checked.manifest.appId}" does not match block name "${name}"`)
  }
  const manifest = checked.manifest
  return {
    ...entry,
    compat: manifest,
    open: wrapCompatDoor(manifest, entry.open),
    ...(entry.bridge
      ? {
          bridge: (ctx) => {
            const live = entry.bridge!(ctx)
            return { ...live, ...(live.open ? { open: wrapCompatDoor(manifest, live.open) } : {}) }
          },
        }
      : {}),
  }
}

/** The blocks that have something for this agent: on, and open to it (`opens`, `null`: all). One that was told to stand still gets nothing here either. */
export const handsOf = (doors: Record<string, OwnDoor>, box: Box, agent: string, opens: (person: Person) => ReadonlySet<string> | null, /** It works as somebody who is none itself. */ app = false): More[] => { const one = box.one('person', agent), house = box.one('house', 'house'); if (!one || (!one.agent && !app) || one.off || !house || house.still) return []
  const who = whoIs(one, box), open = opens(one), closed = closedTo(box, one); return Object.entries(doors).flatMap(([name, { hands }]) => (hands && isOn(house, name) && (!open || open.has(name)) && !closed.has(name) ? [{ find: async (words: string) => await hands.find?.(words, who, box) ?? '', open: async (at: string) => await hands.open?.(at, who, box) ?? null }] : [])) }

/** Where a request goes on, and what is said there. The pass is in it, so no browser ever sees one. For a line that stays open (a WebSocket) whoever holds the browser's end joins the two. */
export interface Wire { signal?: AbortSignal; sessionName?: string; to: string; headers: [name: string, value: string][]; /** What the cookies it hides from its pages are called here. */ jar?: string; /** This page may stand by itself. */ bare?: boolean }
const WIRES = new WeakMap<Response, Wire>()
export const wireOf = (said: Response) => WIRES.get(said)
export const isLine = (request: Request) => request.headers.get('upgrade')?.toLowerCase() === 'websocket'
export function wired(wire: Wire): Response { const said = new Response(null, { status: 204 }); WIRES.set(said, wire); return said }

/** What is ours or the network's own, and nobody else's to read. */
export const OURS = /^(cookie|authorization|host|connection|keep-alive|te|trailer|transfer-encoding|upgrade|content-length|forwarded|via|x-forwarded-.*|x-real-ip|x-pass|cf-.*)$/i
/** An app compares where a request comes from with the address it knows itself by. What comes from a page of this house says that one, and what comes
 *  from elsewhere goes on as it is. (Behind a proxy we may know ourselves by another name than the browser does.) */
export function asThere(headers: Headers, request: Request, home: URL): void {
  const inside = isLine(request) || headers.get('sec-fetch-site') === 'same-origin', { host } = new URL(request.url)
  for (const name of ['origin', 'referer']) { const said = headers.get(name), from = said && URL.canParse(said) ? new URL(said) : null; if (from && (inside || from.host === host)) headers.set(name, home.origin + said!.slice(from.origin.length)) }
}
/** An app that runs already goes on running where it is. It is told who asks with a pass (pass.ts) signed with the key both have; our own
 *  way in never leaves here, and it cannot give the browser one of its own. */
export function through({ at, key, under = '', compat }: { /** Where it runs. */ at: string; key: string | undefined; /** What its addresses begin with. */ under?: string; /** Optional Layer 5 capability manifest enforced via `createOwnCompatHost`. */ compat?: OwnCompatManifest }): Door {
  const home = new URL(at)
  const rawDoor: Door = async (request, who) => {
    if (!key) return new Response(JSON.stringify({ why: 'This block has no key yet.' }), { status: 503, headers: { 'content-type': 'application/json' } })
    const from = new URL(request.url), to = new URL(under + from.pathname + from.search, home)
    if (to.origin !== home.origin) return new Response(null, { status: 400 })
    const headers = new Headers([...request.headers].filter(([name]) => !OURS.test(name))); headers.set('x-pass', await passFor(who, key)); asThere(headers, request, home)
    if (isLine(request)) return wired({ to: to.href, headers: [...headers] })
    const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer()
    let said: Response
    try { said = await fetch(to, { method: request.method, headers, body, redirect: 'manual', signal: request.signal }) } catch { return new Response(JSON.stringify({ why: 'It does not answer just now.' }), { status: 502, headers: { 'content-type': 'application/json' } }) }
    const back = new Headers([...said.headers].filter(([name]) => !/^(set-cookie|connection|keep-alive|transfer-encoding|content-encoding|content-length|strict-transport-security)$/i.test(name)))
    return new Response(said.body, { status: said.status, headers: back })
  }
  return compat ? wrapCompatDoor(compat, rawDoor) : rawDoor
}
