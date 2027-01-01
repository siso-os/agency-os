// origin: siso build. A paper as words and figures, before anybody says where a page ends: an invoice, a quote, a page of writing. From
// this one description come the file, the picture on the page and what the other side reads on their phone. Plain data, so it is kept as it
// was sent and has one hash.
import { vnBankName } from '@siso-blocks/bos'
import type { House, Lang } from '../base/model.ts'
import { inFours } from '../proof/payee.ts'

export type PaperKind = 'invoice' | 'bill' | 'quote' | 'order' | 'delivery' | 'purchase' | 'receipt' | 'statement' | 'doc' | 'table' | 'payslip'
export type Size = 'A4' | 'Letter' | 'A5' | '80mm'
/** In points, 72 to an inch. For 80mm till paper, height shrinks to fit the content when laid out. */
export const SIZES: Record<Size, [number, number]> = { A4: [595.28, 841.89], Letter: [612, 792], A5: [419.53, 595.28], '80mm': [226.77, 841.89] }

export interface Bit { text: string; bold?: boolean; slant?: boolean; strike?: boolean; code?: boolean; href?: string }
/** `end`: figures, set to the right and never broken. `grow`: the words of the paper, which take what room is over. */
export interface Col { name: string; end?: boolean; grow?: boolean }
/** `small` stands under it, quieter. */
export interface Cell { text: string; small?: string; bold?: boolean }
export interface Line { name: string; value: string; /** What it all comes to. */ strong?: boolean }
export type Block =
  /** The one bold thing on a paper: what is owed, and by when. */
  | { is: 'big'; value: string; by?: string }
  | { is: 'facts'; list: { name: string; lines: string[] }[] }
  /** The sums stand under their rows and never alone on a page. */
  | { is: 'rows'; cols: Col[]; rows: Cell[][]; sums?: Line[] }
  | { is: 'words'; bits: Bit[]; as?: 1 | 2 | 3 | 'quote' | 'code' | 'small'; /** A bullet, a number, a box to tick. */ mark?: string; /** How far in it stands. */ deep?: number }
  | { is: 'picture'; url: string; wide?: number; /** Where it was taken from, when it was kept anew to go out. */ from?: string }
  | { is: 'rule' }
  /** The name somebody signed with: the line of their finger, or what they typed. */
  | { is: 'hand'; name: string; drawn?: string }
  /** A line to sign on by hand, one for each. */
  | { is: 'sign'; who: string[] }
  /** A bank transfer QR block drawn locally as crisp vector squares. */
  | { is: 'qr'; payload: string; title?: string; lines?: string[] }

/** What stands at the top of every paper of the business. */
export interface Head { name: string; /** A picture by its address, and how wide it is for a height of one. */ logo?: { url: string; wide: number }; lines: string[] }
export interface Sheet { kind: PaperKind; lang: Lang; size: Size; /** On its side. */ wide?: boolean
  /** What it is called, with its number: "Invoice INV-0042". */
  title: string
  /** The colour of the business, readable on white. */
  ink: string; head?: Head; /** At the foot of every page: how to pay, where the business is registered. */ foot?: string; blocks: Block[] }

/** The words of it, top to bottom, for a search, an agent, a reader of the test. */
export function sheetWords(sheet: Sheet): string {
  const out = [sheet.head?.name ?? '', ...(sheet.head?.lines ?? []), sheet.title]
  for (const one of sheet.blocks) {
    if (one.is === 'big') out.push(one.value, one.by ?? '')
    else if (one.is === 'facts') for (const fact of one.list) out.push(`${fact.name}: ${fact.lines.join(', ')}`)
    else if (one.is === 'rows') out.push(one.cols.map((col) => col.name).join(' | '), ...one.rows.map((row) => row.map((cell) => [cell.text, cell.small].filter(Boolean).join(' ')).join(' | ')), ...(one.sums ?? []).map((sum) => `${sum.name}: ${sum.value}`))
    else if (one.is === 'words') out.push(`${one.mark ? `${one.mark} ` : ''}${one.bits.map((bit) => bit.text).join('')}`)
    else if (one.is === 'hand') out.push(one.name)
    else if (one.is === 'sign') out.push(one.who.join(', '))
    else if (one.is === 'qr') out.push(one.title ?? '', ...(one.lines ?? []))
  }
  return [...out, sheet.foot ?? ''].filter(Boolean).join('\n')
}
/** The same thing is always written the same way: keys in order, nothing that is not there. This is what is hashed and what goes along in the file. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((one) => canonical(one ?? null)).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([, one]) => one !== undefined).sort(([a], [z]) => (a < z ? -1 : 1)).map(([key, one]) => `${JSON.stringify(key)}:${canonical(one)}`).join(',')}}`
  return JSON.stringify(value)
}
/** A name a computer takes for a file. */
export const fileOf = (sheet: Pick<Sheet, 'title'>, ending = 'pdf') => `${sheet.title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'paper'}.${ending}`
/** Every picture on it, the logo too. */
export const picturesOf = (sheet: Sheet): string[] => [...(sheet.head?.logo ? [sheet.head.logo.url] : []), ...sheet.blocks.flatMap((one) => (one.is === 'picture' ? [one.url] : []))]
/** What stands under the name: the lines somebody wrote, and the tax number. An invoice that was sent keeps what stood on it then. */
/** Our address, our tax number and the account they pay into, as they stand on every invoice. */
export const oursOf = (house: Pick<House, 'head' | 'paper' | 'payto'>) => [house.head?.trim(), house.paper?.tax?.trim(), house.payto && house.payto !== 'cash' ? [house.payto.holder, vnBankName(house.payto.bank) ?? house.payto.bank, inFours(house.payto.number)].filter(Boolean).join(' · ') : undefined].filter(Boolean).join('\n')
