// A list of invoice references is an instruction. Never replace it with an amount-only guess.
import { stripDiacritics } from '../base/fold.ts'
import type { Due, Guess, Told, World } from './match.ts'

export type Issue = 'unknown_code' | 'already_paid' | 'supplier_collected' | 'mixed_customers' | 'short' | 'over' | 'multiple_groups'
export interface References { namedRefs?: string[]; refIssue?: Issue; difference?: number }
const normalize = (text: string) => stripDiacritics(text).toUpperCase()
const distinct = (codes: string[]) => [...new Set(codes)]

function groups(text: string, known: Set<string>, prefixes: Set<string>): string[][] {
  const looksLikeCode = (token: string) => prefixes.has(/^([A-Z]+)-?\d/.exec(token)?.[1] ?? '')

  const whole: string[] = [], sets: string[][] = []
  for (const token of normalize(text).match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g) ?? []) {
    if (known.has(token)) { whole.push(token); continue }
    // Invoice numbers may themselves contain a dash. Take the longest known code before splitting.
    const parts = token.split('-'), codes: string[] = []
    for (let i = 0; i < parts.length;) {
      let end = Math.min(parts.length, i + 8)
      while (end > i && !known.has(parts.slice(i, end).join('-'))) end--
      if (end === i) end = i + (/^[A-Z]+$/.test(parts[i]!) && /^\d+$/.test(parts[i + 1] ?? '') ? 2 : 1)
      codes.push(parts.slice(i, end).join('-'))
      i = end
    }
    const unique = distinct(codes)
    if (unique.length > 1 && unique.some(code => known.has(code) || looksLikeCode(code))) sets.push(unique)
    else if (unique.length === 1 && (looksLikeCode(token) || known.has(unique[0]!))) whole.push(unique[0]!)
  }
  if (whole.length) sets.push(distinct(whole))
  return sets
}

function indexOf(world: World) {
  const known = new Set<string>(), dues = new Map<string, Due>(), repeated = new Set<string>(), paid = new Set<string>()
  for (const one of world.dues) if (one.way === 'in' && one.of === 'bill' && one.number) {
    const code = normalize(one.number)
    if (known.has(code)) repeated.add(code)
    known.add(code)
    dues.set(code, one)
  }
  for (const one of world.spent) if (one.of === 'bill' && one.number) { const code = normalize(one.number); known.add(code); paid.add(code) }
  const prefixes = new Set(['INV'])
  for (const code of known) {
    const prefix = /^([A-Z]+)-?\d/.exec(code)?.[1]
    if (prefix) prefixes.add(prefix)
  }
  return { known, dues, repeated, paid, prefixes }
}
// worldOf produces an immutable snapshot for an entire statement. A reduced set of candidate dues gets a fresh index.
const indexes = new WeakMap<World, ReturnType<typeof indexOf>>()
export function indexed(world: World): World {
  indexes.set(world, indexOf(world))
  return world
}

export function namedTransfer(line: Told, world: World): (References & { guess?: Guess }) | undefined {
  if (line.cents <= 0 || !line.words) return
  const { known, dues, repeated, paid, prefixes } = indexes.get(world) ?? indexOf(world)
  const sets = groups(line.words, known, prefixes), namedRefs = distinct(sets.flat())
  if (namedRefs.length < 2) return
  const refuse = (refIssue: Issue, difference?: number) => ({ namedRefs, refIssue, ...(difference ? { difference } : {}) })
  if (sets.length > 1) return refuse('multiple_groups')
  const bills = namedRefs.flatMap(code => dues.get(code) ?? [])
  if (namedRefs.some(code => !known.has(code) || repeated.has(code)) || bills.some(one => (one.currency ?? world.currency) !== (line.currency ?? world.currency))) return refuse('unknown_code')
  if (namedRefs.some(code => paid.has(code)) || bills.some(one => one.cents <= 0)) return refuse('already_paid')
  if (bills.some(one => one.supplierCollected)) return refuse('supplier_collected')
  // A customer without a record or a code of their own is who the invoice says.
  const customers = new Set(bills.map(one => one.customer ?? one.code ?? normalize(one.who).trim()))
  if (customers.size !== 1 || ![...customers][0]) return refuse('mixed_customers')
  const difference = bills.reduce((n, one) => n + BigInt(one.cents), 0n) - BigInt(line.cents)
  if (difference) return refuse(difference > 0n ? 'short' : 'over', Math.abs(Number(difference)))
  return { namedRefs, guess: { sure: true, worth: 100, acts: bills.map(one => ({ do: 'pay', of: 'bill', id: one.id, cents: one.cents })),
    why: [{ say: 'sum', many: bills.length }, ...bills.map(one => ({ say: 'number' as const, about: one.number }))] } }
}
