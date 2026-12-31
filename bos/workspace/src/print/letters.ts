// origin: siso build. A paper that went to somebody as a link: kept as it was sent, with its SHA-256, so nobody can say later that it read
// otherwise. They open it, and where it asks them to, they sign it; from then on nothing about it changes. Another wording is another
// letter that says which one it stands instead of. Pure: the page, the server and the window of the workspace all ask here.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type House, type Lang, type Letter, type Signed } from '../base/model.ts'
import { isOver, newKey } from '../doors/keys.ts'
import { sayIn } from '../outside/say.ts'
import { zoneOf } from '../calendar/times.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import { dayKey } from '../fields/values.ts'
import { paperOf, type Wish } from './papers.ts'
import { canonical, oursOf, type PaperKind, type Sheet } from './sheet.ts'

const K = /* the first 32 bits of the cube roots of the first 64 primes */ (() => { const out: number[] = []; for (let n = 2; out.length < 64; n += 1) if (!Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, k) => k + 2).some((k) => n % k === 0)) out.push(Math.floor((Math.cbrt(n) % 1) * 2 ** 32)); return out })()
/** SHA-256 of words or bytes, at once: what is signed is hashed in the same step that keeps it. */
export function sha256(what: string | Uint8Array): string {
  const said = typeof what === 'string' ? new TextEncoder().encode(what) : what, bytes = new Uint8Array(((said.length + 8) >> 6) * 64 + 64), view = new DataView(bytes.buffer), w = new Int32Array(64)
  bytes.set(said); bytes[said.length] = 0x80; view.setUint32(bytes.length - 8, Math.floor(said.length / 2 ** 29)); view.setUint32(bytes.length - 4, (said.length << 3) >>> 0)
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], turn = (n: number, by: number) => (n >>> by) | (n << (32 - by))
  for (let at = 0; at < bytes.length; at += 64) {
    for (let n = 0; n < 16; n += 1) w[n] = view.getInt32(at + n * 4)
    for (let n = 16; n < 64; n += 1) { const a = w[n - 15]!, z = w[n - 2]!; w[n] = w[n - 16]! + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[n - 7]! + (turn(z, 17) ^ turn(z, 19) ^ (z >>> 10)) }
    let [a, b, c, d, e, f, g, i] = h as [number, number, number, number, number, number, number, number]
    for (let n = 0; n < 64; n += 1) { const one = (i + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[n]! + w[n]!) | 0, two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; i = g; g = f; f = e; e = (d + one) | 0; d = c; c = b; b = a; a = (one + two) | 0 }
    for (const [n, one] of [a, b, c, d, e, f, g, i].entries()) h[n] = (h[n]! + one) | 0
  }
  return h.map((one) => (one >>> 0).toString(16).padStart(8, '0')).join('')
}
/** What proves a paper: the hash of all that stands on it. */
export const sealOf = (sheet: Sheet) => sha256(canonical(sheet))

/** Papers somebody can be asked to put their name to. */
export const SIGNED: ReadonlySet<PaperKind> = new Set<PaperKind>(['quote', 'order', 'delivery', 'doc'])
/** A draft of an invoice that goes out counts as sent, with what stands under our name that day. */
export const asSent = (house: House): Partial<Bill> => ({ state: 'sent', ...(oursOf(house) ? { ours: oursOf(house) } : {}) })
/** The most one may weigh: it goes to every page that may see it. */
export const MOST = 300_000
export interface Asked extends Omit<Wish, 'of' | 'now'> { of: Letter['on']['of']; who: string; email?: string; row?: string; thread?: string; /** They are to sign it. */ sign?: boolean; /** The letter this one stands instead of. */ instead?: string; /** Who sends it, when that is not whoever is here. */ by?: string }
/** Whoever signs at the link has no use for a line to sign on by hand: it would stand there empty for good. */
const unlined = (sheet: Sheet): Sheet => (sheet.blocks.some((one) => one.is === 'sign') ? { ...sheet, blocks: sheet.blocks.filter((one) => one.is !== 'sign') } : sheet)
/** Makes the letter. Whoever has its address can read it; the one before it is shut. */
export function send(box: Box, { who, email, row, thread, sign, instead, by = box.me, ...wish }: Asked, now = Date.now(), /** Made ready before: its pictures are kept. */ ready?: Sheet): Letter | 'none' | 'heavy' {
  const drawn = ready ?? paperOf(box, { ...wish, now }), sheet = drawn && sign && SIGNED.has(drawn.kind) ? unlined(drawn) : drawn
  if (!sheet?.blocks.length) return 'none'
  if (canonical(sheet).length > MOST) return 'heavy'
  const letter: Letter = { id: newId(), key: newKey(), on: { of: wish.of, id: wish.id }, sheet, hash: sealOf(sheet), who: who.trim(), ...(email?.trim() ? { email: email.trim() } : {}), ...(row ? { row } : {}), ...(thread ? { thread } : {}), by, at: now, ...(sign && SIGNED.has(sheet.kind) ? { sign: true } : {}), ...(wish.until ? { until: wish.until } : {}), ...(instead ? { instead } : {}) }
  box.together(() => { const before = box.one('letter', instead); if (before && !before.signed && !before.off) box.patch('letter', before.id, { off: now }); box.put('letter', letter) })
  return letter
}
/** What stands on the paper now is no longer what was sent. */
export function changed(box: Box, letter: Letter): boolean {
  const now = paperOf(box, { ...letter.on, kind: letter.sheet.kind, ...(letter.until ? { until: letter.until } : {}), now: letter.made ?? letter.at }), said = (one: Sheet) => canonical([one.title, (letter.sign ? unlined(one) : one).blocks.map((block) => (block.is === 'picture' ? { ...block, url: block.from ?? block.url, from: undefined } : block))])
  return !!now && said(now) !== said(letter.sheet)
}
export const lettersOf = (box: Pick<Box, 'all'>, of: string, id: string): Letter[] => box.all('letter').filter((one) => one.on.of === of && one.on.id === id).sort((a, z) => z.at - a.at)

const AGAIN = 10 * 60_000
/** Somebody opened it. Looking again within ten minutes is the same look. */
export function opened(box: Box, letter: Letter, now: number): void {
  const was = letter.opened
  if (was && now - was.last < AGAIN) return
  box.patch('letter', letter.id, { opened: was ? { first: was.first, last: now, many: was.many + 1 } : { first: now, last: now, many: 1 } })
  if (!was) tell(box, letter, now, box.one('house', 'house')?.lang === 'vi' ? `${letter.who || 'Người nhận'} đã mở ${letter.sheet.title}` : `${letter.who || 'Somebody'} opened ${letter.sheet.title}`)
}
/** What an agent sent is of whoever said yes to it. */
const senderOf = (box: Box, letter: Letter) => { const by = box.one('person', letter.by); return by?.agent ? box.all('deed').find((one) => one.changes.some((each) => each.of === 'letter' && each.item === letter.id))?.said?.by ?? by.boss : by?.id }
function tell(box: Box, letter: Letter, now: number, words: string) { const to = senderOf(box, letter); if (to) box.put('notice', { id: newId(), to, by: '', at: now, words, on: letter.on }) }

/** A line of a finger is moves and strokes, whole numbers, in a box 300 wide and 100 high; anything else is not drawn. */
export const DRAWN = /^(?:M-?\d{1,3} -?\d{1,3}(?:L-?\d{1,3} -?\d{1,3})+)+$/
/** Their name under it, once and for good. Nothing when it cannot be signed any more. */
export function signLetter(box: Box, letter: Letter, { name, drawn, from, on }: Omit<Signed, 'at'>, now: number): Letter | undefined {
  if (!letter.sign || letter.signed || letter.off || isOver(letter, dayKey(now)) || name.trim().length < 2 || letter.hash !== sealOf(letter.sheet)) return
  if (!letter.opened) opened(box, letter, now)
  const signed: Signed = { name: name.trim().slice(0, 120), at: now, ...(drawn && drawn.length < 20_000 && DRAWN.test(drawn) ? { drawn } : {}), from, ...(on ? { on } : {}) }
  let next: Letter | undefined
  box.together(() => { next = box.patch('letter', letter.id, { signed }) as Letter | undefined; tell(box, letter, now, box.one('house', 'house')?.lang === 'vi' ? `${signed.name} đã ký ${letter.sheet.title}` : `${signed.name} signed ${letter.sheet.title}`) })
  return next ?? box.one('letter', letter.id)
}
/** A browser by the name people know it by. */
export function deviceOf(agent: string): string {
  const first = (...all: [RegExp, string][]) => all.find(([like]) => like.test(agent))?.[1] ?? ''
  return [first([/Edg/, 'Edge'], [/OPR\//, 'Opera'], [/Firefox|FxiOS/, 'Firefox'], [/SamsungBrowser/, 'Samsung Internet'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']), first([/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux'])].filter(Boolean).join(', ')
}

const SAY = {
  en: { title: 'Signature', on: 'signed on {when}', paper: 'What was signed', sentTo: 'Sent to', sent: 'Sent', opened: 'First opened', from: 'Signed from', mark: 'SHA-256 of what they saw', why: 'The pages before this one are what {name} read and signed, unchanged. The same paper is inside this file as paper.json: its SHA-256 is the number above, which any computer can work out again.' },
  vi: { title: 'Chữ ký', on: 'đã ký lúc {when}', paper: 'Nội dung đã ký', sentTo: 'Gửi cho', sent: 'Đã gửi', opened: 'Mở lần đầu', from: 'Ký từ', mark: 'SHA-256 của nội dung đã xem', why: 'Các trang trước trang này là đúng nội dung mà {name} đã đọc và ký, không thay đổi. Chính nội dung đó nằm trong tệp này dưới tên paper.json: SHA-256 của nó là dãy số ở trên, máy tính nào cũng tính lại được.' },
} as const
/** The moment, with the clock it was read on. */
export const moment = (at: number, lang: Lang, zone: string) => sayIn(lang, zone, at, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset' }).replace(/^lúc /, '')
/** The page that goes behind a signed paper: who, when, from where, and the hash of what they saw. */
export function proofOf(box: Pick<Box, 'one'>, letter: Letter): Sheet | undefined {
  const { sheet, signed } = letter
  if (!signed) return undefined
  const t = SAY[sheet.lang], zone = zoneOf(box), when = (at: number) => moment(at, sheet.lang, zone)
  return { kind: 'doc', lang: sheet.lang, size: sheet.size, title: t.title, ink: sheet.ink, ...(sheet.head ? { head: sheet.head } : {}), ...(sheet.foot ? { foot: sheet.foot } : {}), blocks: [
    { is: 'hand', name: signed.name, ...(signed.drawn ? { drawn: signed.drawn } : {}) },
    { is: 'words', bits: [{ text: signed.name, bold: true }, { text: `, ${t.on.replace('{when}', when(signed.at))}` }] },
    { is: 'facts', list: [{ name: t.paper, lines: [sheet.title] }, { name: t.from, lines: [signed.from, signed.on ?? ''].filter(Boolean) }] },
    { is: 'facts', list: [{ name: t.sentTo, lines: [letter.who, letter.email ?? ''].filter(Boolean) }, { name: t.sent, lines: [when(letter.at)] }, ...(letter.opened ? [{ name: t.opened, lines: [when(letter.opened.first)] }] : [])] },
    { is: 'words', bits: [{ text: t.mark, bold: true }], as: 3 }, { is: 'words', bits: [{ text: letter.hash, code: true }], as: 'code' }, { is: 'words', bits: [{ text: t.why.replace('{name}', signed.name) }], as: 'small' }] }
}

export interface Step { is: 'made' | 'sent' | 'opened' | 'signed' | 'paid' | 'off' | 'over'; at?: number; who?: string; many?: number }
/** What became of a paper, in the order it happened: made, sent, opened, signed, paid. */
export function wentHow(box: Box, of: Letter['on']['of'], id: string, now: number, letter = lettersOf(box, of, id)[0]): Step[] {
  const bill = of === 'bill' ? box.one('bill', id) : undefined, order = of === 'order' ? box.one('order', id) : undefined, doc = of === 'doc' ? box.one('doc', id) : undefined, till = tillOf(box), pot = bill ? till.bill(bill) : order ? till.order(order) : undefined, made = order?.at ?? doc?.made ?? (bill ? Date.parse(bill.sent) : undefined), paid = pot && pot.worth > 0 && (bill?.state === 'paid' || pot.owes <= 0) ? standingIn(pot.entries).at(-1)?.at ?? (bill?.paid ? Date.parse(bill.paid) : undefined) : undefined
  return [{ is: 'made', ...(made ? { at: made } : {}) }, ...(letter ? [{ is: 'sent' as const, at: letter.at, who: letter.who }] : bill?.state === 'sent' || bill?.state === 'paid' ? [{ is: 'sent' as const, at: Date.parse(bill.sent) }] : []), ...(letter?.opened ? [{ is: 'opened' as const, at: letter.opened.last, many: letter.opened.many }] : []), ...(letter?.signed ? [{ is: 'signed' as const, at: letter.signed.at, who: letter.signed.name }] : []),
    ...(letter?.off && !letter.signed ? [{ is: 'off' as const, at: letter.off }] : letter && isOver(letter, dayKey(now)) ? [{ is: 'over' as const }] : []), ...(paid ? [{ is: 'paid' as const, at: paid }] : [])]
}
