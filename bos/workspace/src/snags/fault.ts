// origin: partner. What is written down of an error: what kind it is, the first line of ours it came from, and the number a server answered
// with. Never its message: that quotes what stood on the page, and so what somebody typed. Pure, for the page and the server.
import { Asked, Away } from '../base/model.ts'

/** The kinds of error there are all end alike; what does not could be a word of somebody. The last three are ours. */
const NAME = /^(?:Uncaught )?([A-Z][A-Za-z]{0,40}(?:Error|Exception)|Error|Upload|Form|Copy)(?=$|[:\s(])/, CODE = /^[A-Z][A-Z0-9_]{2,40}$/
/** A file of ours and where in it. Neither its address nor what stands behind a "?" goes along. */
const asset = /([\w.-]{1,60}\.[cm]?[jt]sx?)/.source
const position = /:(\d{1,7}):(\d{1,7})\)?\s*$/.source
const FRAME = new RegExp(asset + /(?:\?[^\s:)]*)?/.source + position)
const THEIRS = new RegExp(['chrome', 'moz', 'safari', 'safari-web', 'webkit'].map(id => id + '-extension:').join('|'), 'i')
const browserMessages = ['Failed to fetch', 'Load failed', 'NetworkError', 'ResizeObserver loop', 'Script error', 'The network connection was lost']
const NOTHING = new RegExp('^(?:' + browserMessages.join('|') + ')')
const OFF = new Set(['NotAllowedError', 'AbortError'])
/** Said by us already. */
const SAID = /^(?:[A-Z][A-Za-z]{0,40}(?:Error|Exception)|Error|Upload|Form|Copy)(?: (?:0|\d{3}|[A-Z][A-Z0-9_]{2,40}))?(?: · [\w.-]{1,60}\.[cm]?[jt]sx?:\d{1,7}:\d{1,7})?$/
interface Said { name?: unknown; message?: unknown; stack?: unknown; code?: unknown; status?: unknown }
function partsOf(error: unknown): { name: string; lines: string[]; code: string; message: string } {
  const kind = (value: unknown) => typeof value === 'string' ? NAME.exec(value)?.[1] ?? 'Error' : 'Error'
  if (typeof error === 'string') {
    const [message = '', ...lines] = error.split('\n')
    return { lines, message, name: kind(message), code: '' }
  }
  const info: Said = error && typeof error === 'object' ? error : {}
  const message = typeof info.message === 'string' ? info.message : ''
  const stack = typeof info.stack === 'string' ? info.stack : ''
  const start = message ? stack.indexOf(message) : -1
  const skip = start >= 0 && /^[\w ]{0,60}:? ?$/.test(stack.slice(0, start)) ? start + message.length : 0
  let code = typeof info.code === 'string' && CODE.test(info.code) ? info.code : ''
  if (typeof info.status === 'number' && info.status >= 100 && info.status < 600) code = String(info.status)
  return { lines: stack.slice(skip).split('\n'), name: kind(info.name), message, code }
}
/** "TypeError · tables-x1.js:1:4032". */
export function faultOf(error: unknown): string {
  if (typeof error === 'string' && SAID.test(error)) return error
  const { name, lines, code } = partsOf(error); let frame = ''
  for (const line of lines.slice(0, 40)) { const found = /^\s*at\s|@/.test(line) && !/node_modules|node:/.test(line) ? FRAME.exec(line) : null; if (found) { frame = `${found[1]}:${found[2]}:${found[3]}`; break } }
  return [[name, code].filter(Boolean).join(' '), frame].filter(Boolean).join(' · ')
}
/** Is it one of ours at all? */
export function isOurs(error: unknown): boolean {
  const { name, lines, message } = partsOf(error), status = (error as Said | null)?.status
  return !(error instanceof Away) && !(error instanceof Asked) && !NOTHING.test(message) && !OFF.has(name) && !lines.slice(0, 3).some((line) => THEIRS.test(line)) && ![401, 403, 408, 409, 422, 429].includes(Number(status))
}
/** Where it was: the place, and one thing in it when that is named by us and not by somebody's words. */
export function routeOf(hash: string): string {
  const [place = '', ...rest] = hash.replace(/^#?\//, '').split('?')[0]!.split('/')
  if (!/^[a-z][a-z0-9-]{0,30}$/.test(place)) return '#/'
  // A name we make is long and has a number in it; anything else could be a word they looked for.
  const kept: string[] = []; for (const one of rest) { if (place !== 'settings' ? !/^(?=.*\d)[a-z0-9]{10,24}$/.test(one) : !/^[a-z]{2,12}$/.test(one)) break; kept.push(one) }
  return `#/${[place, ...kept].join('/')}`
}
