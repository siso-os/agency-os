// origin: siso build. A slip onto the roll of a receipt printer. The rows are the ones on the glass (`slip.ts`), so paper and screen never say two
// different things: drawn as a picture, dot for dot, or written in the letters the printer has itself.
import { DEFAULT_CODEPAGE_TABLES, EscPosBuilder, encodeCashDrawerKick, encodePictureJob, encodeReceiptText, formatTwoColumnRow, knownPort, PAPER_COLUMNS, PAPER_DOTS, wrapReceiptText, type Hardware, type PaperWidth, type PrinterPort, type ReceiptEncoding } from '../pos-hardware/index.ts'
import { withoutTone } from '../base/fold.ts'
import type { Payment } from '../base/model.ts'
import type { Slip } from './slip.ts'

/** The letters a printer has itself. */
export type RollLetters = Exclude<ReceiptEncoding, 'utf8'>
export type RollHow = 'picture' | RollLetters
export interface RollSet { paper: PaperWidth; how: RollHow; cut: boolean; drawer: boolean; /** Of a serial cable. Left out: nobody chose one, so it is the first of `SPEEDS`. */ speed?: number }
export const SPEEDS: readonly number[] = [9600, 19_200, 38_400, 115_200]
export const ROLL: RollSet = { paper: '80mm', how: 'picture', cut: true, drawer: true }
const HOWS: readonly RollHow[] = ['picture', 'tcvn3', 'cp1258', 'ascii-folded']
/** What this machine had, or as it comes. */
export function readRoll(text: string | null): RollSet {
  try { const one = JSON.parse(text ?? 'null') as Partial<RollSet> | null; return { paper: one?.paper === '58mm' ? '58mm' : '80mm', how: HOWS.includes(one?.how as RollHow) ? one!.how! : 'picture', cut: one?.cut !== false, drawer: one?.drawer !== false, ...(SPEEDS.includes(one?.speed as number) ? { speed: one!.speed! } : {}) } } catch { return ROLL }
}

/** Signs no printer has among its letters, and what stands for them. */
const SIGNS: Record<string, string> = { '×': 'x', '−': '-', '€': 'EUR', '£': 'GBP' }
const DONG: Record<RollLetters, string> = { tcvn3: 'đ', cp1258: '₫', 'ascii-folded': 'd' }
/** The text as the printer will really write it. Worked out before a line is laid: a sign that turned into three on the way would push the line over the edge. */
export function written(text: string, how: RollLetters): string {
  let out = ''
  for (const sign of text.normalize('NFC').replace(/\s/g, ' ')) {
    const one = sign === '₫' ? DONG[how] : SIGNS[sign] ?? sign, bytes = encodeReceiptText(one, how)
    if (bytes.every((byte) => byte < 0x7f)) { out += String.fromCharCode(...bytes); continue }
    // TCVN3 has no capitals with a tone: the capital alone comes out.
    const bare = withoutTone(one), same = encodeReceiptText(bare, how)
    out += same.length === bytes.length && same.every((byte, n) => byte === bytes[n]) ? bare : one
  }
  return out
}

/** The lines as they stand on the paper, so many letters across: what is shown beside the printer is what it is sent. */
export function rollLines(slip: Slip, paper: PaperWidth, how: RollLetters = 'ascii-folded'): { text: string; middle?: true; strong?: true }[] {
  const wide = PAPER_COLUMNS[paper], out: { text: string; middle?: true; strong?: true }[] = [], two = (left: string, right: string, strong?: true) => { for (const text of formatTwoColumnRow(left, right, wide)) out.push({ text: text.trimEnd(), ...(strong ? { strong } : {}) }) }
  const plain = (text: string) => written(text, how), middle = (words: string, strong?: true) => { for (const text of wrapReceiptText(plain(words), wide)) out.push({ text, middle: true, ...(strong ? { strong } : {}) }) }
  middle(slip.name, true)
  for (const one of slip.head) middle(one)
  two(plain(slip.title), plain(slip.when))
  out.push({ text: '-'.repeat(wide) })
  for (const { kind, left, right } of slip.rows) if (kind === 'rule') out.push({ text: '-'.repeat(wide) }); else two(`${kind === 'more' ? '  ' : ''}${plain(left)}`, plain(right ?? ''), kind === 'total' ? true : undefined)
  out.push({ text: '-'.repeat(wide) })
  if (slip.by) middle(slip.by)
  if (slip.foot) middle(slip.foot)
  return out
}

/** The cash that may still open the drawer: it came in for this sale, at this drawer, after this page was loaded, and has not opened it yet. That a sale was
 *  "just made" is read off the address, and an address says so again after a reload, or when somebody types an old one. */
export const cashNow = (payments: readonly Payment[], { order, drawer, since, opened }: { order: (id: string) => boolean; drawer: string | undefined; since: number; opened: ReadonlySet<string> }): Payment[] =>
  payments.filter((one) => one.way === 'cash' && one.dir === 'in' && !!drawer && one.drawer === drawer && one.at >= since && !opened.has(one.id) && !!one.order && order(one.order))

/** The same cash and what it comes to, as it lies in the drawer: with what was rounded for want of a coin. Nothing `came`: the drawer is nobody's business. */
export function kickOf(came: number | undefined, payments: readonly Payment[], by: Omit<Parameters<typeof cashNow>[1], 'since' | 'opened'>): { ids: string[]; cash: number } {
  const now = came ? cashNow(payments, { ...by, since: desk.since, opened: desk.opened }) : []
  return { ids: now.map((one) => one.id), cash: now.reduce((n, one) => n + one.amount + (one.round ?? 0), 0) }
}

/** When this page was loaded, the cash that opened the drawer since, and the printer: Bluetooth cannot be asked for again without a press. Kept here and
 *  nowhere else, so that a page loaded again opens nothing. */
export const desk: { readonly since: number; readonly opened: Set<string>; printer?: PrinterPort } = { since: Date.now(), opened: new Set() }
/** The printer of this page, or the one this browser may use without asking. One that was picked meanwhile stays. */
export async function printerHere(at: Hardware): Promise<PrinterPort | undefined> {
  if (desk.printer) return desk.printer
  const known = await knownPort(at)
  if (known) desk.printer ??= known
  return desk.printer
}
/** A slip went out: this cash has opened the drawer, and opens it no more. */
export function wentOut(printer: PrinterPort, set: RollSet, ids: readonly string[]): void {
  desk.printer = printer
  if (set.drawer) for (const id of ids) desk.opened.add(id)
}

export interface Take { set: RollSet; /** Cash that came in with it, in the smallest coin. Nothing: the drawer stays shut. */ cash: number }
export function textJob(slip: Slip, { set, cash }: Take): Uint8Array {
  const how = set.how === 'picture' ? 'ascii-folded' as const : set.how, job = new EscPosBuilder(set.paper, how).init()
  if (how !== 'ascii-folded') job.codepage(DEFAULT_CODEPAGE_TABLES[how])
  // They are laid already. Wrapping them once more would take the room out between what it is and what it costs.
  for (const { text, middle, strong } of rollLines(slip, set.paper, how)) job.align(middle ? 'center' : 'left').bold(!!strong).line(text)
  job.bold(false).align('left')
  if (set.cut) job.cut('partial', 3); else job.feed(4)
  if (set.drawer && cash > 0) job.raw(encodeCashDrawerKick({ cashReceivedMinor: BigInt(cash) }))
  return job.build()
}

type Pen = CanvasRenderingContext2D
function parted(pen: Pen, text: string, room: number): string[] {
  const lines: string[] = []; let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (pen.measureText(next).width <= room) { line = next; continue }
    if (line) lines.push(line)
    line = ''
    // A word longer than the paper is cut where the paper ends.
    for (const letter of word) { if (pen.measureText(line + letter).width > room && line) { lines.push(line); line = '' } line += letter }
  }
  return [...lines, line]
}
/** A phone draws no picture higher than this (4096 × 4096 dots in all, 576 across): it stays blank and says nothing. More than three and a half metres of paper. */
const MOST_ROWS = 29_000
/** The slip in black and white, as wide as the head has dots. Undefined: it is too long to be one picture, and nothing of it was drawn. */
export function drawRoll(slip: Slip, paper: PaperWidth, family: string, canvas: HTMLCanvasElement): HTMLCanvasElement | undefined {
  const wide = PAPER_DOTS[paper], size = paper === '58mm' ? 22 : 25, edge = 4, pen = canvas.getContext('2d', { willReadFrequently: true })!, font = (n: number, weight: number) => { pen.font = `${weight} ${n}px ${family}` }
  const put: { text: string; x: number; y: number; n: number; weight: number; at: CanvasTextAlign }[] = [], rules: number[] = []; let y = 8
  const middle = (text: string, n: number, weight: number) => { font(n, weight); for (const one of parted(pen, text, wide - edge * 2)) { put.push({ text: one, x: wide / 2, y, n, weight, at: 'center' }); y += Math.round(n * 1.35) } }
  const two = (left: string, right: string, n: number, weight: number, inset = 0) => {
    font(n, weight)
    const wideRight = right ? pen.measureText(right).width : 0, lines = parted(pen, left, Math.max(wide * 0.3, wide - edge * 2 - inset - (wideRight ? wideRight + 14 : 0))), step = Math.round(n * 1.35), apart = !!right && wideRight > wide * 0.68
    lines.forEach((text, at) => put.push({ text, x: edge + inset, y: y + at * step, n, weight, at: 'left' }))
    if (right) put.push({ text: right, x: wide - edge, y: y + (apart ? lines.length : lines.length - 1) * step, n, weight, at: 'right' })
    y += (lines.length + (apart ? 1 : 0)) * step
  }
  const rule = () => { rules.push(y + 5); y += 14 }
  middle(slip.name, Math.round(size * 1.35), 700)
  for (const one of slip.head) middle(one, size, 500)
  // The number of the receipt stays in one piece: the time goes under it when there is no room for both beside each other.
  y += 8; font(size, 600); if (pen.measureText(slip.title).width + 14 + pen.measureText(slip.when).width <= wide - edge * 2) two(slip.title, slip.when, size, 600); else { two(slip.title, '', size, 600); two('', slip.when, size, 600) }
  rule()
  for (const { kind, left, right } of slip.rows) if (kind === 'rule') rule(); else if (kind === 'total') two(left, right ?? '', Math.round(size * 1.28), 700); else two(left, right ?? '', kind === 'more' ? size - 2 : size, kind === 'line' ? 600 : 500, kind === 'more' ? 14 : 0)
  rule(); if (slip.by) middle(slip.by, size - 2, 500); if (slip.foot) middle(slip.foot, size, 600)
  if (y + 8 > MOST_ROWS) return undefined
  canvas.width = wide; canvas.height = y + 8
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, wide, canvas.height); pen.fillStyle = '#000'; pen.textBaseline = 'top'
  for (const one of put) { font(one.n, one.weight); pen.textAlign = one.at; pen.fillText(one.text, one.x, one.y) }
  for (const at of rules) for (let x = edge; x < wide - edge; x += 10) pen.fillRect(x, at, 6, 2)
  return canvas
}
export function pictureJob(canvas: HTMLCanvasElement, { set, cash }: Take): Uint8Array {
  const { width, height } = canvas, { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height)
  return encodePictureJob({ paperWidth: set.paper, dots: { width, height, data }, cut: set.cut, ...(set.drawer && cash > 0 ? { drawer: { cashReceivedMinor: BigInt(cash) } } : {}) })
}
