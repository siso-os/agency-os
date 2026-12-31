// origin: siso build. One page or picture of somebody's website, fetched for whoever set the business up. Only what anybody on the
// internet could open: an address that leads into this machine or the network round it is refused, by name and by number, at the moment
// the line is made. A name that changed its mind in between, and a page that sends us on, change nothing about that.
import { lookup, type LookupAddress } from 'node:dns'
import { request as plain } from 'node:http'
import { request as sealed } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import type { Readable } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'

/** What came back: the bytes, what they say they are, and where they were in the end. */
export interface Brought { bytes: Uint8Array<ArrayBuffer>; type: string; at: string }
/** Says in a few words why there is nothing. `why` is for the page: it chooses the words. */
export class NotThere extends Error { readonly why: 'address' | 'inside' | 'gone' | 'large' | 'slow'; constructor(why: NotThere['why']) { super(why); this.why = why } }
/** `sealed`: https and nothing else, the first address and every one it is sent on to. */
export type Reach = (address: string, most?: number, how?: { sealed?: boolean }) => Promise<Brought>

const MOST = 6_000_000, TURNS = 5, PATIENCE = 12_000
const inside = new BlockList(), open6 = new BlockList(), odd6 = new BlockList()
for (const one of ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4']) { const [net, bits] = one.split('/') as [string, string]; inside.addSubnet(net, Number(bits), 'ipv4') }
open6.addSubnet('2000::', 3, 'ipv6')
// Inside that range too: numbers for books, and the ones that carry an old address inside a new one.
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) odd6.addSubnet(net, bits, 'ipv6')
/** A number that belongs to the open internet. */
export const isOut = (number: string): boolean => { const kind = isIP(number); return kind === 4 ? !inside.check(number, 'ipv4') : kind === 6 ? open6.check(number, 'ipv6') && !odd6.check(number, 'ipv6') : false }

/** Asked for the number of a name, it gives only those outside. The line is made to exactly what was looked at here. */
const outside: LookupFunction = (name, options, done) => {
  lookup(name, { ...options, all: true }, (error, found) => {
    if (error) return done(error, '', 0)
    const all = (found as LookupAddress[]).filter((one) => isOut(one.address))
    if (!all.length || all.length !== found.length) return done(new NotThere('inside'), '', 0)
    if (options.all) (done as unknown as (error: null, all: LookupAddress[]) => void)(null, all)
    else done(null, all[0]!.address, all[0]!.family)
  })
}
/** The address as somebody typed it, or null when it is none of a website. */
export function readAddress(said: string, from?: string): URL | null {
  try {
    const at = new URL(from || /^[a-z][a-z\d+.-]*:/i.test(said.trim()) && !/^[\w.-]+:\d+(\/|$)/.test(said.trim()) ? said.trim() : `https://${said.trim()}`, from)
    return /^https?:$/.test(at.protocol) && !at.port && !at.username && !at.password && (at.hostname.includes('.') || at.hostname.startsWith('[')) ? at : null
  } catch { return null }
}

/** `find` and `allow` are for a test, which has no internet. */
export function openReach({ find = outside, allow = isOut }: { find?: LookupFunction; allow?: (number: string) => boolean } = {}): Reach {
  const once = (at: URL, most: number, until: AbortSignal) => new Promise<Brought | string>((done, fail) => {
    const number = at.hostname.replace(/^\[|\]$/g, '')
    // A number is not looked up, so it is looked at here.
    if (isIP(number) && !allow(number)) return fail(new NotThere('inside'))
    const asked = (at.protocol === 'https:' ? sealed : plain)(at, { lookup: find, signal: until, agent: false, headers: { 'user-agent': 'Mozilla/5.0 (compatible; business-os; +reads a page its owner asked for)', accept: 'text/html,application/xhtml+xml,image/*,text/css,*/*;q=0.8', 'accept-language': 'en,vi;q=0.8,*;q=0.5', 'accept-encoding': 'gzip, br, deflate' } }, (answer) => {
      const { statusCode = 0, headers } = answer, next = headers.location
      if (statusCode >= 300 && statusCode < 400 && next) { answer.destroy(); return done(next) }
      if (statusCode !== 200) { answer.destroy(); return fail(new NotThere('gone')) }
      const packed = headers['content-encoding'], body: Readable = packed === 'gzip' ? answer.pipe(createGunzip()) : packed === 'br' ? answer.pipe(createBrotliDecompress()) : packed === 'deflate' ? answer.pipe(createInflate()) : answer, parts: Buffer[] = []
      let size = 0
      const stop = (error: Error) => { answer.destroy(); fail(error) }
      // Counted as it is unpacked: a small parcel can hold a very large thing.
      body.on('data', (part: Buffer) => { size += part.length; if (size > most) stop(new NotThere('large')); else parts.push(part) })
      body.on('end', () => { done({ bytes: new Uint8Array(Buffer.concat(parts)), type: String(headers['content-type'] ?? ''), at: at.href }) })
      body.on('error', stop); answer.on('error', stop)
    })
    asked.on('error', fail); asked.end()
  })
  return async (address, most = MOST, how) => {
    let at = readAddress(address)
    const until = AbortSignal.timeout(PATIENCE)
    try {
      for (let turn = 0; turn <= TURNS; turn++) {
        if (!at || (how?.sealed && at.protocol !== 'https:')) throw new NotThere('address')
        const got = await once(at, most, until)
        if (typeof got !== 'string') return got
        at = readAddress(got, at.href)
      }
      throw new NotThere('gone')
    } catch (error) { throw error instanceof NotThere ? error : new NotThere(until.aborted ? 'slow' : 'gone') }
  }
}

/** A message to a web address, and the number it answered with. An address it is sent on to is not followed. */
export type Post = (url: URL, headers: Record<string, string>, body: string) => Promise<number>
/** The line is made to exactly the number that was looked at, so a name that changes its mind leads nowhere else. */
export function openPost({ find = outside, allow = isOut }: { find?: LookupFunction; allow?: (number: string) => boolean } = {}): Post {
  return (url, headers, body) => new Promise((done, fail) => {
    const number = url.hostname.replace(/^\[|\]$/g, ''), bytes = new TextEncoder().encode(body)
    if (isIP(number) && !allow(number)) return fail(new NotThere('inside'))
    const asked = (url.protocol === 'https:' ? sealed : plain)(url, { method: 'POST', lookup: find, signal: AbortSignal.timeout(PATIENCE), agent: false, headers: { ...headers, 'content-length': String(bytes.length) } }, (answer) => { answer.destroy(); done(answer.statusCode ?? 0) })
    asked.on('error', fail); asked.end(bytes)
  })
}
