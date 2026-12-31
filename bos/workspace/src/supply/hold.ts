// origin: siso build. A read that looks wrong is kept beside the list and changes nothing until a person has said so: much shorter than the last one, prices
// that jumped, or no prices any more. What is odd is worked out from the two lists, so whoever may not see prices is not told one here either.
import type { Box } from '../base/box.ts'
import { newId, type Supply, type SupplyHeld, type SupplyLine, type SupplyRead } from '../base/model.ts'
import { readInto, READS } from './lists.ts'
import type { List } from './read.ts'
import { feederOf } from './review.ts'

/** A list of at least so many lines may be too short; a price moved by so much has jumped, and by so much it is a slip of the pen. */
const LONG = 6, JUMP = 1 / 3, SLIP = 5, FEW = 3, PART = .1
export interface Jump { code: string; name: string; was: number; now: number }
export type Strange = { what: 'few'; was: number; now: number } | { what: 'missing'; was: number; now: number; missing: number } | { what: 'jump'; n: number; of: number; /** The widest ones first. */ some: Jump[] } | { what: 'bare'; was: number; now: number } | { what: 'blind'; was: number }
/** Less than half of a list that had some length: a broken file more often than an empty warehouse. */
export const shrunk = (was: readonly SupplyLine[], now: readonly SupplyLine[]): boolean => was.length >= LONG && now.length * 2 < was.length
const wide = (one: Jump) => Math.max(one.now / one.was, one.was / one.now)
/** What is odd about a read beside the one before, the gravest first. Nothing: it may be taken. */
export function strange(was: readonly SupplyLine[], now: readonly SupplyLine[]): Strange[] {
  const out: Strange[] = [], had = new Map(was.map((one) => [one.code, one])), priced = (all: readonly SupplyLine[]) => all.filter((one) => one.price).length
  if (shrunk(was, now)) out.push({ what: 'few', was: was.length, now: now.length })
  // How many of a hundred say a price: a list with half the lines may have half the prices.
  const before = priced(was), after = priced(now); if (before >= FEW && after / (now.length || 1) < before / was.length / 2) out.push({ what: 'bare', was: before, now: after })
  const counts = (all: readonly SupplyLine[]) => all.filter((one) => one.left !== undefined || one.has !== undefined).length, told = counts(was); if (told >= FEW && told * 2 >= was.length && !counts(now)) out.push({ what: 'blind', was: told })
  const both = now.flatMap((one): Jump[] => { const old = had.get(one.code); return old?.price && one.price ? [{ code: one.code, name: one.name, was: old.price, now: one.price }] : [] }), far = both.filter((one) => Math.abs(one.now / one.was - 1) > JUMP).sort((a, z) => wide(z) - wide(a))
  if (far.length && (wide(far[0]!) >= SLIP || far.length >= Math.max(FEW, both.length * PART))) out.push({ what: 'jump', n: far.length, of: both.length, some: far.slice(0, FEW) })
  return out
}
/** Oddities to show for a held delivery, including missing codes when the pull was held for them. */
export function heldStrange(one: Supply, held: SupplyHeld): Strange[] {
  const odd = strange(one.lines, held.lines)
  if (one.reads.at(-1)?.wrong === 'missing' && !odd.some((each) => each.what === 'few')) {
    const prevCodes = new Set(one.lines.map((line) => line.code)), nextCodes = new Set(held.lines.map((line) => line.code))
    const missing = [...prevCodes].filter((code) => !nextCodes.has(code)).length
    if (missing) odd.unshift({ what: 'missing', was: prevCodes.size, now: nextCodes.size, missing })
  }
  return odd
}
/** It waits: the list stays as it was, and beside it lies what came, with who brought it. */
export function hold(one: Supply, list: Pick<List, 'lines' | 'odd' | 'map' | 'currency' | 'prices'>, why: Strange[], { by, at, file }: { by: string; at: number; file?: string }, extra?: { checksum?: string }): Supply {
  const { ask: _ask, ...left } = one, held: SupplyHeld = { id: newId(), at, by, lines: list.lines, map: list.map, currency: list.currency, ...(file ? { file } : {}), ...(list.odd.length ? { odd: list.odd.length } : {}), ...(list.prices ? { prices: true } : {}), ...(extra?.checksum ? { checksum: extra.checksum } : {}) }
  return { ...left, held, reads: [...one.reads, { id: held.id, at, by, many: list.lines.length, wrong: why[0]!.what, ...(file ? { file } : {}) }].slice(-READS) }
}
const without = ({ held: _held, ...one }: Supply, no = false): Supply => ({ ...one, ...(no && _held ? { reads: one.reads.map((read): SupplyRead => (read.id === _held.id ? { ...read, no: true } : read)) } : {}) })
/** Somebody looked, and it is right: it is the list from now on. The day it came stays the day it is from. */
export function takeHeld(box: Box, id: string, replaceList?: boolean): Supply | undefined {
  const one = box.one('supply', id), held = one?.held; if (!one || !held) return undefined
  const next = readInto(without(one, true), { ...held, odd: [], prices: !!held.prices }, { by: box.me, fed: held.by === 'server' ? feederOf(one) : held.by, at: Date.now(), replaceList, ...(held.file ? { file: held.file } : {}) })
  const fileId = one.reads.find(r=>r.id === held.id)?.fileId
  if (fileId) next.reads.at(-1)!.fileId = fileId
  return box.put('supply', { ...next, read: held.at, ...(held.checksum ? { lastChecksum: held.checksum } : {}) })
}
/** It is wrong: yesterday's stays, and the next one is looked at like any other. */
export function leaveHeld(box: Box, id: string): Supply | undefined { const one = box.one('supply', id); return one?.held && box.put('supply', without(one, true)) }
/** Taken by itself once somebody switched it on. A list from before there was a switch was read every morning, and stays so. */
export const comesAlone = (one: Supply): boolean => one.daily ?? (one.way === 'link' && one.reads.some((read) => read.by === 'server'))
