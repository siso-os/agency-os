// origin: a partner's rules (its "Xin bán" for the retail seller), taken over as code. Somebody who is told neither who we buy from nor what we pay may not see a supplier's
// lines, and still may ask for one to become a product. She gets a board of bare lines and asks with the key a line carries; the server finds the one line it names. Server only.
// Made-up rules, each one broken once in `test/workspace-bare-ask.test.ts`:
//   board   her board says, of each line nothing of ours is like: its name (none when it is only their code), whether they have it, and where her ask stands, with one hashed
//           key. No supplier id, no code, no supplier name, no price of any kind, no count, and no name that has their code in it.
//   solve   a key names one bare line; the request is filed on the server with the real supplier and code, the same as everybody else's. The answer is that it was asked for
//           and the request's own code, made from the key, never from what it names.
//   none    a key that names no bare line (made up, or the line became a product or was taken off meanwhile) is 404, in words that carry nothing of any supplier.
//   one     two lines that share a key ask nothing and answer 409, never a guess.
//   shape   only the key is taken, in its own shape; nothing else, and never the real pair: 422. Only somebody who may ask and is told no suppliers may ask: 403 to all others (their board is empty, 200, so the page opens clean).
import { createHash } from 'node:crypto'
import type { Box } from '../base/box.ts'
import { newId, type Change, type Person } from '../base/model.ts'
import { hiddenSupplier, limitsOf } from '../roles/api.ts'
import type { SellAsk } from './kinds.ts'
import { askedFor, mayAskToSell, sellAskId } from './sell-ask.ts'
import type { BareLine } from './bare-types.ts'
import { workOf, type Their } from './work.ts'

export const KEY = /^l:[0-9a-f]{20}$/
export type Hash = (seller: string, code: string) => string
/** "l:" and the first 20 hex digits of the SHA-256 of "l:<supplier>:<code>". */
export const bareKey: Hash = (seller, code) => `l:${createHash('sha256').update(`l:${seller}:${code}`).digest('hex').slice(0, 20)}`
/** What is asked for, in the words of the request: made of the key, so it says nothing of the line. */
export const askCode = (key: string) => `XB-${key.slice(2, 8).toUpperCase()}`

export type { BareLine } from './bare-types.ts'
export interface BareAnswer { status: number; body: { lines: BareLine[] } | { asked: true; again: boolean; code: string } | { error: string; words: string } }

const token = (text: string) => text.toLowerCase().normalize('NFC')
/** A line of theirs that is none of ours and may be asked for. */
const bareOf = (their: Their) => their.heap === 'none' && !their.held && !their.gone
const reply = (status: number, body: BareAnswer['body']): BareAnswer => ({ status, body })
const stop = (status: number, error: string, vi: string, en: string): BareAnswer => reply(status, { error, words: `${vi} / ${en}` })

/** Whoever may ask and is told no suppliers: the ones this is for. The others see the lines themselves and ask on them. */
export const mayAskBare = (box: Box, me: Person | undefined): me is Person => !!me && mayAskToSell(box, me) && hiddenSupplier(limitsOf(box, me))
const NOT_YOURS = () => stop(403, 'role', 'Bạn không dùng cách này.', 'This is not for you.')

/** Her board. `box` is the whole shop: only what it gives back goes to her. Anybody else who opens the page (the page is in the list for all to walk) gets an empty board, not a refusal. */
export function boardFor(box: Box, me: Person | undefined, now: number, hash: Hash = bareKey): BareAnswer {
  if (!mayAskBare(box, me)) return reply(200, { lines: [] })
  const lines = workOf(box, now).theirs.filter(bareOf).map((their): BareLine => {
    const { line } = their, name = line.name.trim(), low = token(name), own = askedFor(box, their.seller, their.code)
    const says = !name || low === token(their.code.trim()) || low.includes(token(their.code.trim())) ? null : name
    return {
      key: hash(their.seller, their.code), name: says, ...(typeof line.left === 'number' ? { has: line.left > 0 } : {}),
      ...(own && (own.state === 'open' || own.state === 'refused') && own.by === me.id ? { asked: own.state, code: askCode(hash(their.seller, their.code)) } : {}),
    }
  })
  return reply(200, { lines })
}

/** The one line a key names, or why there is none. Nothing of the supplier is in a stop. */
export function solve(box: Box, key: string, now: number, hash: Hash = bareKey): { their: Their } | BareAnswer {
  const named = workOf(box, now).theirs.filter((their) => bareOf(their) && hash(their.seller, their.code) === key)
  if (named.length > 1) return stop(409, 'twice', 'Khoá dòng trùng nhau: tải lại bảng rồi bấm lại.', 'Two lines share the key: reload the board and try again.')
  if (!named[0]) return stop(404, 'gone', 'Không tìm thấy dòng này, hoặc dòng đã có mã: tải lại bảng.', 'The line was not found, or it already has a code: reload the board.')
  return { their: named[0] }
}

/** Her press. The ask is filed as she would have filed it with the lines in front of her; what comes back is only the request's code. */
export function askByKey(box: Box, me: Person | undefined, body: Record<string, unknown>, now: number, hash: Hash = bareKey): BareAnswer & { changes?: Change[] } {
  if (!mayAskBare(box, me)) return NOT_YOURS()
  const keys = Object.keys(body)
  if (keys.length !== 1 || keys[0] !== 'key' || typeof body.key !== 'string' || !KEY.test(body.key)) return stop(422, 'shape', 'Gửi đúng khoá của dòng, không gì khác.', 'Send the key of the line and nothing else.')
  const found = solve(box, body.key, now, hash)
  if (!('their' in found)) return found
  const { their } = found, code = askCode(body.key), was = askedFor(box, their.seller, their.code)
  if (was?.state === 'open') return reply(200, { asked: true, again: true, code })
  const next: SellAsk = { id: sellAskId(their.seller, their.code), seller: their.seller, code: their.code, name: their.line.name.trim(), state: 'open', by: me.id, at: now }
  return { ...reply(200, { asked: true, again: false, code }), changes: [{ id: newId(), of: 'sellAsk', item: next.id, was: was ?? null, now: next, by: me.id, at: now }] }
}
