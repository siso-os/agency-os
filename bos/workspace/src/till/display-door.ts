// origin: siso build. The screen that faces the customer, at an address of its own (`/display/<key>`): a tablet on the counter opens it once and it
// follows the till from then on. The address is worked out from a key of this server and the name of the till. A till that was given a new one has a
// part of its own in it, and that is kept.
// Server-only. What stands on the screen is never written down: it is gone when the server starts again, and the till says it anew. The number in a code
// is: a customer may pay it an hour later, so it stays with the sale it was shown for, and that is kept before the code goes out.
/// <reference path="../base/raw.d.ts" />
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import type { Box } from '../base/box.ts'
import { prepareTransferQr, type CountryPack } from '../base/country-pack.ts'
import type { Change, Off, Order, OrderLine, Reserved } from '../base/model.ts'
import { escapeHtml as safe } from '../pos-hardware/index.ts'
import { limits } from '../server/limits.ts'
import { openSigningKey } from '../server/signing-key.ts'
import type { Keep } from '../server/sql.ts'
import { rateOf } from '../base/order-sum.ts'
import { totalOf } from './basket.ts'
import { tillsOf } from './drawer.ts'
import { AGAIN, checkedQr, emptyShown, shownHtml, shownOf, shownWords, type Showing, type Shown, type ShownWay, type Stage } from './shown.ts'
import SHOWN_CSS from './shown.css?raw'

export const DISPLAY_AT = '/display/'
const KEY_NAME = 'till/display-key', PART = 'till/display-part/', MINUTE = 60_000
/** The number of a code, with the sale it is for and when it was last shown. When there are too many, those nobody showed for a week make room: no other one does. */
const HELD = 'till/number/', DAY = 24 * 60 * MINUTE, WEEK = 7 * DAY, MOST_HELD = 2_000, NUMBER = /^[\w-]{1,24}$/
/** A sale nobody touched for so long is not on the screen any more. The page asks again after `WAITS`, and says so itself when nobody answers.
 *  A code goes much sooner: what the till has on the counter may be another sum by now. One screen more than `MOST_EARS` looks again after `LOOKS` seconds. */
const STALE = 15 * MINUTE, QUIET = 2 * AGAIN, WAITS = 20_000, MOST_LINES = 300, MOST_COUNT = 1_000_000, MOST_EARS = 8, LOOKS = 5
const HEADERS = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex' }
const RULES = (nonce: string) => `default-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`

const STAGES: readonly Stage[] = ['idle', 'cart', 'pay', 'paid'], WAYS: readonly ShownWay[] = ['cash', 'transfer', 'card', 'debt']
const sum = (n: unknown) => (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : undefined)
/** What a counter may say, and nothing beside it. Undefined: it said something else. */
export function readShowing(said: unknown): Showing | undefined {
  const { stage, basket, number, sale, aside, way, transfer, ask, change } = (said ?? {}) as Record<string, unknown>, { lines, off, taxIn } = (basket ?? {}) as Record<string, unknown>
  if (!STAGES.includes(stage as Stage) || !Array.isArray(lines) || lines.length > MOST_LINES) return undefined
  const read: OrderLine[] = []
  for (const one of lines as Record<string, unknown>[]) {
    if (!one || typeof one.words !== 'string' || typeof one.count !== 'number' || !Number.isFinite(one.count) || one.count <= 0 || one.count > MOST_COUNT || sum(one.price) === undefined || (one.tax !== undefined && typeof one.tax !== 'string')) return undefined
    const less = readOff(one.off), tax = rateOf(one.tax); if (less === null || Number(tax) > 100) return undefined
    read.push({ id: String(read.length), words: one.words.slice(0, 200), count: one.count, price: one.price as number, tax, ...(less ? { off: less } : {}) } as OrderLine)
  }
  const all = readOff(off); if (all === null) return undefined
  // Sums no number holds are no sale.
  try { totalOf({ lines: read, ...(all ? { off: all } : {}), ...(taxIn === true ? { taxIn: true } : {}) }) } catch { return undefined }
  return {
    stage: stage as Stage, basket: { lines: read, ...(all ? { off: all } : {}), ...(taxIn === true ? { taxIn: true } : {}) },
    ...(typeof number === 'string' && NUMBER.test(number) ? { number } : {}), ...(typeof sale === 'string' && sale && sale.length <= 300 ? { sale } : {}), ...(aside === true ? { aside } : {}), ...(WAYS.includes(way as ShownWay) ? { way: way as ShownWay } : {}),
    ...(sum(transfer) ? { transfer: sum(transfer)! } : {}), ...(sum(ask) !== undefined ? { ask: sum(ask)! } : {}), ...(sum(change) ? { change: sum(change)! } : {}),
  }
}
/** Null: it is there and makes no sense. */
function readOff(off: unknown): Off | undefined | null {
  if (off === undefined || off === null) return undefined
  const { percent, cents } = off as { percent?: unknown; cents?: unknown }
  return typeof percent === 'string' && /^\d{1,3}([.,]\d{1,6})?$/.test(percent) ? { percent } : sum(cents) !== undefined ? { cents: cents as number } : null
}

/** It asks, waits for the answer, and asks again. When nobody answers for a while the sale goes off the screen: a code that hangs there may be an old one. */
const PAGE = (at: string, n: number, off: string) => `(()=>{let n=${n},bad=0;const put=document.getElementById('shown'),mark=document.getElementById('off');const go=async()=>{for(;;){try{const r=await fetch(${JSON.stringify(at)}+'/now?n='+n,{cache:'no-store'});if(r.status===404){location.reload();return}if(!r.ok&&r.status!==429)throw 0;const s=await r.json();bad=0;mark.hidden=true;delete put.dataset.old;if(s.n!==n){n=s.n;put.innerHTML=s.html}if(r.status===429)await new Promise(d=>setTimeout(d,1000*r.headers.get('retry-after')))}catch{bad++;if(bad>1){mark.textContent=${JSON.stringify(off)};mark.hidden=false}if(bad>3)put.dataset.old='';await new Promise(d=>setTimeout(d,Math.min(500*2**bad,15000)))}}};go()})()`

interface Room { shown: Shown; n: number; at: number; /** Which question was the last, and which one is on the screen. */ asked: number; told: number; ears: Set<() => void> }
export async function openDisplays({ keep, box, inTurn, taken, fonts = '', qr, now = Date.now }: { keep: Keep; box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T>; /** `takenIn` of proof/numbers.ts. */ taken: (here: Box, changes: Pick<Change, 'of' | 'item' | 'was' | 'now'>[], reserved: Reserved) => { number: string }[]; fonts?: string; qr?: CountryPack['transferQr']; now?: () => number }) {
  const keys = await openSigningKey(keep, KEY_NAME)
  const parts = new Map([...await keep.secrets.list(PART)].map(([id, part]) => [id.slice(PART.length), part]))
  const held = new Map([...await keep.secrets.list(HELD)].map(([id, text]) => [id.slice(HELD.length), JSON.parse(text) as { sale: string; at: number }] as const).sort(([, a], [, z]) => a.at - z.at)), owns = new Map([...held].map(([number, { sale }]) => [sale, number]))
  const reserved: Reserved = { saleOf: (number) => held.get(number)?.sale, numberOf: (sale) => owns.get(sale), numbers: () => held.keys() }
  const rooms = new Map<string, Room>(), slow = limits(keep, 'display'), odd = slow.slowed('odd', 60, MINUTE)
  await slow.ready()
  const house = () => box.one('house', 'house')!
  const tokenWith = (key: string, till: string) => createHmac('sha256', key).update(parts.has(till) ? `till-display:v2:${parts.get(till)}:${till}` : `till-display:v1:${till}`).digest('base64url').slice(0, 24)
  const tokenFor = (till: string): string | undefined => { const key = keys.current(); return key ? tokenWith(key, till) : undefined }
  const tillOf = (key: string, token: string) => /^[\w-]{24}$/.test(token) ? tillsOf(house()).find((one) => timingSafeEqual(Buffer.from(tokenWith(key, one)), Buffer.from(token))) : undefined
  const roomOf = (till: string): Room => { let one = rooms.get(till); if (!one) rooms.set(till, one = { shown: emptyShown(house().currency), n: now(), at: 0, asked: 0, told: 0, ears: new Set() }); return one }
  const seen = (till: string) => {
    const one = roomOf(till), quiet = now() - one.at
    if (one.shown.stage !== 'idle' && quiet > STALE) { one.shown = emptyShown(house().currency); one.n += 1 }
    else if (one.shown.qr && quiet > QUIET) { const { qr: _old, ...rest } = one.shown; one.shown = rest; one.n += 1 }
    return one
  }

  /** The book has it for good. One on hold can still be thrown away, and its code is out. */
  const inBook = (sale: string) => { const one = box.one('order', sale); return !!one && one.state !== 'draft' }
  const numberOf = (sale: string) => box.one('order', sale)?.number ?? owns.get(sale)
  const isIts = (sale: string, number: string) => numberOf(sale) === number && (inBook(sale) || held.get(number)?.sale === sale)
  async function letGo(number: string) {
    const sale = held.get(number)?.sale; await keep.secrets.take(HELD + number)
    held.delete(number); if (sale !== undefined && owns.get(sale) === number) owns.delete(sale)
  }
  /** The number this sale has to have: the one it asks for when that is free, and kept for it from here on. In the turn of the sales, so that none
   *  goes by between the look and the writing. When it cannot be written it is not kept, and `isIts` says so. */
  async function reserve(sale: string, number: string): Promise<string> {
    if (isIts(sale, number) && (inBook(sale) || now() - held.get(number)!.at < DAY)) return number
    try {
      return await inTurn(async () => {
        const own = numberOf(sale), order = box.one('order', sale); if (own !== undefined && own !== number) return own
        if (inBook(sale)) return number
        if (held.get(number)?.sale !== sale) {
          const [free] = order ? [] : taken(box, [{ of: 'order', item: sale, was: null, now: { id: sale, number } as Order }], reserved); if (free) return free.number
          if (held.size >= MOST_HELD) for (const [old, one] of [...held]) if (now() - one.at >= WEEK || inBook(one.sale)) await letGo(old)
          if (held.has(number) || held.size >= MOST_HELD) return number
        }
        const one = { sale, at: now() }; await keep.secrets.put(HELD + number, JSON.stringify(one)); held.set(number, one); owns.set(sale, number)
        return number
      })
    } catch (error) { console.error(error); return number }
  }

  /** The code for what comes by transfer, drawn from the account of the business and read once more before anybody sees it. */
  function codeFor(showing: Showing, shown: Shown) {
    const { transfer, number } = showing, { payto } = house()
    if (!qr || shown.stage !== 'pay' || !transfer || !number || transfer > Math.min(shown.ask ?? shown.all, shown.all) || !payto || payto === 'cash' || !payto.number) return undefined
    return checkedQr(prepareTransferQr(qr, house(), 'receipt', number, transfer, shown.currency), transfer, payto.number.trim())
  }
  return {
    tokenFor,
    pathFor: (till: string) => { const token = tokenFor(till); return token && tillsOf(house()).includes(till) ? `${DISPLAY_AT}${token}` : undefined },
    reserved,
    /** The till says what it has on the counter. Undefined: no such till, or nothing that can be shown. When the answer has another number than was said, that
     *  one belongs to another sale: there is no code, and the till asks again with the one it got. */
    async show(till: unknown, said: unknown): Promise<{ shown: Shown; path: string } | undefined> {
      const showing = readShowing(said)
      if (!showing || typeof till !== 'string' || !tillsOf(house()).includes(till)) return undefined
      const key = await keys.get(); if (!key) return undefined
      const plain = () => shownOf(showing, house().currency, house().till?.round), room = roomOf(till), ask = room.asked += 1, { sale } = showing
      const number = sale && showing.number && codeFor(showing, plain()) ? await reserve(sale, showing.number) : showing.number
      const { number: _said, ...rest } = plain(), shown: Shown = { ...rest, ...(rest.stage !== 'idle' && number && NUMBER.test(number) ? { number } : {}) }
      const code = sale && number && number === showing.number && isIts(sale, number) ? codeFor(showing, shown) : undefined, next: Shown = code ? { ...shown, qr: code } : shown
      const path = `${DISPLAY_AT}${tokenWith(key, till)}`
      // It may have waited for a sale. What the till said after it is on the screen by now, and stays there.
      // And a till that tells no screen only wanted the answer: the screen may be following another one.
      if (showing.aside || ask < room.told) return { shown: next, path }
      room.told = ask
      if (JSON.stringify(next) !== JSON.stringify(room.shown)) { room.shown = next; room.n += 1; for (const wake of [...room.ears]) wake() }
      room.at = now()
      return { shown: next, path }
    },
    /** These are in the book now, and the book keeps their numbers from here on. */
    async settled(changes: Iterable<Pick<Change, 'of' | 'item'>>): Promise<void> {
      for (const { of, item } of changes) { const number = of === 'order' ? owns.get(item) : undefined; if (number !== undefined && inBook(item) && numberOf(item) === number) await letGo(number).catch((error: unknown) => console.error(error)) }
    },
    /** Another address for this till. Whoever has the old one sees nothing from here on, a screen that waits on it too. It is kept first: an old address must not come back when the server starts again. */
    async renew(till: unknown): Promise<string | undefined> {
      if (typeof till !== 'string' || !tillsOf(house()).includes(till)) return undefined
      const key = await keys.get(); if (!key) return undefined
      const part = randomBytes(18).toString('base64url')
      await keep.secrets.put(PART + till, part); parts.set(till, part)
      for (const wake of [...rooms.get(till)?.ears ?? []]) wake()
      return `${DISPLAY_AT}${tokenWith(key, till)}`
    },
    async handle(request: Request, rest: string, from = ''): Promise<Response> {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD' } })
      const key = await keys.get()
      if (!key) return new Response('Service unavailable', { status: 503, headers: { ...HEADERS, 'retry-after': '10', 'content-type': 'text/plain; charset=utf-8' } })
      const [token = '', page, ...more] = rest.split('/'), till = more.length || (page && page !== 'now') ? undefined : tillOf(key, token)
      if (!till) {
        if (odd(from)) return new Response(null, { status: 429, headers: { ...HEADERS, 'retry-after': '60' } })
        const t = shownWords(house().lang)
        return page === 'now' ? over() : draw(`<div class="ws-shown" data-stage="gone"><main><section class="ws-shown-say"><h1>${t.gone}</h1><p>${t.goneWhy}</p></section></main></div>`, 404)
      }
      let room = seen(till)
      if (page !== 'now') return draw(shownHtml(house(), room.shown), 200, { at: `${DISPLAY_AT}${token}`, n: room.n })
      const n = Number(new URL(request.url).searchParams.get('n'))
      if (n === room.n && room.ears.size >= MOST_EARS) return new Response(JSON.stringify({ n, html: '' }), { status: 429, headers: { ...HEADERS, 'retry-after': String(LOOKS), 'content-type': 'application/json; charset=utf-8' } })
      if (n === room.n && !request.signal?.aborted) {
        await new Promise<void>((done) => {
          const end = () => { clearTimeout(timer); room.ears.delete(end); request.signal?.removeEventListener('abort', end); done() }, timer = setTimeout(end, WAITS)
          ;(timer as { unref?: () => void }).unref?.()
          room.ears.add(end); request.signal?.addEventListener('abort', end)
        })
        // The address may have gone while it waited.
        if (tillOf(key, token) !== till) return over()
        room = seen(till)
      }
      return new Response(JSON.stringify({ n: room.n, html: n === room.n ? '' : shownHtml(house(), room.shown) }), { headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8' } })
    },
    /** Nobody waits any more: the server stops. */
    close() { for (const room of rooms.values()) for (const wake of [...room.ears]) wake() },
  }
  function over() { return new Response('{}', { status: 404, headers: { ...HEADERS, 'content-type': 'application/json' } }) }
  function draw(body: string, status: number, live?: { at: string; n: number }): Response {
    const one = house(), nonce = randomBytes(16).toString('base64url'), t = shownWords(one.lang)
    return new Response(`<!doctype html><html lang="${one.lang}" ${wornTag(one.look, one.letters, one)}${one.mode === 'system' ? '' : ` data-mode="${safe(one.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><link rel="icon" href="data:,"><title>${safe(one.name)}</title><style>${fonts}${tokens}${looks}${SHOWN_CSS}html,body{block-size:100%;margin:0;background:var(--sys-surface)}#shown{block-size:100%}#shown[data-old] main{visibility:hidden}#off{position:fixed;inset-block-end:12px;inset-inline:0;margin:auto;inline-size:fit-content;padding:8px 16px;border-radius:99px;background:var(--sys-ink);color:var(--sys-surface);font:var(--sys-text-md)/1.4 var(--sys-font-body)}</style></head><body><div id="shown" aria-live="polite">${body}</div><p id="off" role="status" hidden></p>${live ? `<script nonce="${nonce}">${PAGE(live.at, live.n, t.off_)}</script>` : ''}</body></html>`,
      { status, headers: { ...HEADERS, 'content-security-policy': RULES(nonce), 'content-type': 'text/html; charset=utf-8' } })
  }
}
export type Displays = Awaited<ReturnType<typeof openDisplays>>
