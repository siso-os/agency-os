// origin: a partner's export, taken over and set on the box. The journal of some days as a file for the accountant, and for his package. A file is kept as it was
// sent, with the sum of its bytes; and it says so when one of its entries is not what it was. Who somebody is stands in none of them: the papers go by their number.
import { minorDigits, toCsv } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Handed, type JournalEntry } from '../base/model.ts'
import { markOf } from '../profit/closing.ts'
import type { Here } from '../profit/earned.ts'
import type { Span } from '../profit/period.ts'
import { zipOf } from '../print/zip.ts'
import { accountsOf, type Accounts } from './accounts.ts'
import type { Entry } from './journal.ts'
import { namedIn } from './named.ts'
import { misa } from './out-misa.ts'
import type { Cell } from './xlsx.ts'

export interface Made { name: string; bytes: Uint8Array; rows: Cell[][] }
export interface Ask { entries: readonly Entry[]; /** Papers that stood before these days. */ before: Set<string>; amount: (cents: number) => number; about: (paper: string) => { name: string; words: string }; at: number }
export interface Words { head: string[]; what: (paper: string) => string; file: string }
/** `list`: only for whoever keeps this list of accounts. */
export const WAYS = { csv: {}, misa: { list: 'vn' } } as const
export type Way = keyof typeof WAYS

const within = <T extends JournalEntry>(entries: readonly T[], span: Span) => entries.filter((one) => one.day >= span.from && one.day <= span.until)
/** What stood in the journal on these days. The number of an entry is not in it: it comes a night later. */
export const printOf = (entries: readonly JournalEntry[], span: Span): string => markOf(within(entries, span).map((one) => `${one.day}|${one.paper}|${JSON.stringify([...one.lines].sort(([a], [z]) => (a < z ? -1 : 1)))}`).sort())
export const changed = (entries: readonly JournalEntry[], one: Handed): boolean => printOf(entries, one) !== one.print

/** Formats whole minor units as exact decimal text using BigInt placement (no float division or toFixed). */
const decimalOf = (minor: number, digits: number): string => {
  const value = BigInt(Math.round(minor))
  if (digits === 0) return value.toString()
  const sign = value < 0n ? '-' : ''
  const raw = (value < 0n ? -value : value).toString().padStart(digits + 1, '0')
  return `${sign}${raw.slice(0, -digits)}.${raw.slice(-digits)}`
}

export function filesOf(here: Here, all: readonly Entry[], span: Span, way: Way, words: Words, at: number): Made[] {
  const entries = within(all, span), named = namedIn(here), accounts: Accounts = accountsOf(here), digits = minorDigits(here.one('house', 'house')!.currency), amount = (cents: number) => Number(decimalOf(cents, digits))
  const about = (paper: string) => { const { name } = named(paper); return { name, words: [words.what(paper), name].filter(Boolean).join(' ') } }
  if (way === 'misa') return misa({ entries, before: new Set(all.filter((one) => one.day < span.from).map((one) => one.paper)), amount, about, at }, accounts, here.one('house', 'house')?.misaItem)
  const lines = entries.flatMap((one) => one.lines.map(([to, cents]) => { const { no, name } = accounts.of(to); return { head: [one.day, one.no ?? '', about(one.paper).words, one.own ?? one.day, no, name] as const, cents } }))
  const rows: Cell[][] = lines.map(({ head, cents }) => [...head, cents > 0 ? amount(cents) : undefined, cents < 0 ? amount(-cents) : undefined])
  const csvRows: Cell[][] = lines.map(({ head, cents }) => [...head, cents > 0 ? decimalOf(cents, digits) : undefined, cents < 0 ? decimalOf(-cents, digits) : undefined])
  return [{ name: `${words.file}.csv`, bytes: new TextEncoder().encode(toCsv(words.head, csvRows)), rows }]
}

const through = async (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer())
const sumOf = async (bytes: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((one) => one.toString(16).padStart(2, '0')).join('')
const text = (bytes: Uint8Array) => { let out = ''; for (let n = 0; n < bytes.length; n += 0x8000) out += String.fromCharCode(...bytes.subarray(n, n + 0x8000)); return btoa(out) }
/** Builds the file, and keeps it as it goes out. Several go as one. */
export async function handOut(box: Box, all: readonly Entry[], span: Span, way: Way, words: Words, at = Date.now()): Promise<Handed | undefined> {
  const files = filesOf(box, all, span, way, words, at); if (!files.length || !files[0]!.rows.length) return undefined
  const [first] = files, bytes = new Uint8Array(way === 'csv' ? first!.bytes : zipOf(files, at))
  return box.put('handed', { id: newId(), as: way, name: way === 'csv' ? first!.name : `${words.file}.zip`, from: span.from, until: span.until, many: within(all, span).length, size: bytes.length, print: printOf(all, span), sum: await sumOf(bytes), packed: text(await through(bytes, new CompressionStream('deflate-raw'))), by: box.me, at })
}
/** The very bytes that went out. Nothing when they are not what was kept, or cannot be read. */
export async function opened(one: Handed): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try { const packed = Uint8Array.from(atob(one.packed), (each) => each.charCodeAt(0)), bytes = await through(packed, new DecompressionStream('deflate-raw')); return (await sumOf(bytes)) === one.sum ? bytes : undefined } catch { return undefined }
}
