// The example shop is one shop: opened in English and in Vietnamese it has the same orders, invoices, payments and pay. Only the words differ.
import { expect, it } from 'vitest'
import type { Kind, Start } from '../workspace/src/base/model.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const NOW = Date.parse('2026-12-30T10:50:00Z')
/** Pages, files and drawings are as long as their words; what a table is called decides what a ready role finds in it. */
const WORDS = new Set<string>(['doc', 'file', 'board', 'role', 'table'])
/** Everything that counts: numbers, yes or no, and numbers that are written down as text (a price, a rate of tax). Words, the ids made of chance and
 *  the names of a country's accounts (`ledger.own`: '711') are left out. */
const counted = (held: Start, kind: Kind) => JSON.stringify(held[kind], (key, value: unknown) => (key === 'own' || typeof value === 'string' && !/^-?\d+(\.\d+)?%?$/.test(value) ? undefined : value))

it.each(['USD', 'VND'])('says the same sums in both languages, in %s', async (currency) => {
  const [en, vi] = await Promise.all((['en', 'vi'] as const).map((lang) => shop({ now: NOW, house: { lang, currency } })))
  const due = (held: Start) => held.payrun!.map((run) => [run.month, run.lines.reduce((sum, line) => sum + line.due, 0)])
  expect(due(en!)).toHaveLength(2); expect(due(vi!)).toEqual(due(en!))
  const kinds = (Object.keys(en!) as Kind[]).filter((kind) => !WORDS.has(kind)); expect(kinds).toEqual(expect.arrayContaining(['order', 'bill', 'payment', 'payrun', 'week']))
  expect(kinds.filter((kind) => counted(en!, kind) !== counted(vi!, kind))).toEqual([])
}, 60_000)
