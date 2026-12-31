// origin: siso build. A live value in a sentence: what a row says in a field, whom somebody answers to, whether a rule is on, how much a manager
// may agree to. It remembers what it was when somebody last read the sentence, so the page knows by itself when that is no longer true.
// It is written as a mention, `@[fact:row/abc/price=%C2%A312;12]`, so it goes wherever a mention goes. The value itself stands behind the words:
// $32,000 and 32.000 $ are the same money.
import { getLocale } from '@siso-blocks/ui'
import { minor } from '../money/sums.ts'
import { lineOf } from './line.ts'
import { read, say } from '../fields/values.ts'
import type { Box } from './box.ts'
import { rowName } from './links.ts'
import { same } from './merge.ts'
import type { Doc } from './model.ts'
import type { Bit, Block } from '../docs/write.ts'

export interface Fact { of: 'row' | 'person' | 'rule' | 'house'; id: string; field: string; /** In words, as it was read. */ was: string; /** The value itself, the same in both languages. */ is?: string }
const inVi = () => getLocale() === 'vi', PERSON = { boss: ['answers to', 'cấp trên'], role: ['role', 'chức danh'], phone: ['phone', 'điện thoại'], email: ['email', 'email'] } as const
const word = ([en, vi]: readonly [string, string]) => (inVi() ? vi : en)
export const factId = ({ of, id, field, was, is }: Fact) => `${of}/${encodeURIComponent(id)}/${encodeURIComponent(field)}=${encodeURIComponent(was)}${is === undefined ? '' : `;${encodeURIComponent(is)}`}`
export function readFact(said: string): Fact | null {
  const found = /^(row|person|rule|house)\/([^/]+)\/([^=]+)=([^;]*)(?:;(.*))?$/.exec(said)
  try { return found ? { of: found[1] as Fact['of'], id: decodeURIComponent(found[2]!), field: decodeURIComponent(found[3]!), was: decodeURIComponent(found[4]!), ...(found[5] === undefined ? {} : { is: decodeURIComponent(found[5]) }) } : null } catch { return null }
}
/** What it is now, as a person reads it. Null: there is no such thing any more, or it is not for this person. */
export function factNow(box: Box, fact: Fact | null): string | null {
  if (!fact) return null
  if (fact.of === 'row') { const row = box.one('row', fact.id), table = box.one('table', row?.table), field = table?.fields.find((one) => one.id === fact.field); return row && !row.bin && table && field ? say(box, table, row, field) || '–' : null }
  if (fact.of === 'person') { const one = box.one('person', fact.id); if (!one || one.left) return null; return fact.field === 'boss' ? box.one('person', lineOf(box.all('person')).boss.get(one.id))?.name ?? '–' : String(one[fact.field as 'role' | 'phone' | 'email'] ?? '') || '–' }
  if (fact.of === 'rule') { const one = box.one('rule', fact.id); return one ? word(one.on ? ['on', 'đang bật'] : ['off', 'đang tắt']) : null }
  const house = box.one('house', 'house'); return house?.upTo === undefined ? null : minor(house.upTo, house.currency)
}
const PLAIN = new Set(['money', 'percent', 'number', 'sum', 'date'])
/** The value of now without a language: what two readings are held against each other by. */
function plainNow(box: Box, fact: Fact): string | null {
  if (fact.of === 'row') { const row = box.one('row', fact.id), table = box.one('table', row?.table), field = table?.fields.find((one) => one.id === fact.field); return row && table && field && PLAIN.has(field.type) ? JSON.stringify([read(box, table, row, field) ?? null, field.currency ?? '']) : factNow(box, fact) }
  if (fact.of === 'rule') return String(box.one('rule', fact.id)?.on ?? false)
  if (fact.of === 'house') { const house = box.one('house', 'house'); return JSON.stringify([house?.upTo ?? null, house?.currency ?? '']) }
  return factNow(box, fact)
}
/** The same sentence with what it says now, for whoever writes it or has just read it. */
export const asNow = (box: Box, fact: Fact): Fact => ({ ...fact, was: factNow(box, fact) ?? '', is: plainNow(box, fact) ?? '' })
/** It still says what it said when somebody last looked. */
export const stands = (box: Box, fact: Fact): boolean => { const now = factNow(box, fact); return now !== null && (fact.is === undefined ? now === fact.was : plainNow(box, fact) === fact.is) }
/** Whose value it is, and which. */
export function factName(box: Box, fact: Fact): [whose: string, what: string] {
  if (fact.of === 'row') { const row = box.one('row', fact.id); return [rowName(box, fact.id), box.one('table', row?.table)?.fields.find((one) => one.id === fact.field)?.name ?? ''] }
  if (fact.of === 'person') return [box.one('person', fact.id)?.name ?? '', word(PERSON[fact.field as keyof typeof PERSON] ?? ['', ''])]
  if (fact.of === 'rule') return [box.one('rule', fact.id)?.name ?? '', word(['rule', 'tự động hoá'])]
  return [word(['A manager may agree to', 'Quản lý được duyệt tới']), '']
}
export function factHref(box: Box, fact: Fact): string { return fact.of === 'row' ? `#/tables/${box.one('row', fact.id)?.table}/row/${fact.id}` : fact.of === 'person' ? `#/people/${fact.id}` : fact.of === 'rule' ? `#/rules/${fact.id}` : '#/settings' }
/** Everything that can stand in a sentence, for whoever is choosing. */
export function factsFor(box: Box): Fact[] {
  const some: Omit<Fact, 'was'>[] = [
    ...box.all('person').filter((one) => !one.left).flatMap((one) => (Object.keys(PERSON) as (keyof typeof PERSON)[]).filter((field) => field === 'boss' || one[field]).map((field) => ({ of: 'person' as const, id: one.id, field }))),
    ...box.all('row').filter((one) => !one.bin).flatMap((row) => (box.one('table', row.table)?.fields ?? []).slice(1).filter((field) => !['long', 'picture', 'file'].includes(field.type) && (field.type === 'sum' || row.values[field.id] !== undefined)).map((field) => ({ of: 'row' as const, id: row.id, field: field.id }))),
    ...box.all('rule').filter((one) => one.name).map((one) => ({ of: 'rule' as const, id: one.id, field: 'on' })), { of: 'house', id: 'house', field: 'upTo' },
  ]
  return some.flatMap((one) => { const now = asNow(box, { ...one, was: '' }); return !now.was || now.was === '–' ? [] : [now] })
}

const factOf = (bit: Bit) => (bit.type === 'mention' && bit.props.of === 'fact' ? readFact(bit.props.id) : null)
export interface Untrue { block: string; fact: Fact; /** Null: it is gone. */ now: string | null }
/** The sentences that say something else than when somebody last looked at them. */
export function untrue(box: Box, body: unknown[]): Untrue[] {
  return (body as Block[]).flatMap((block) => [...(Array.isArray(block.content) ? block.content : []).flatMap((bit) => { const fact = factOf(bit), now = fact && factNow(box, fact); return fact && !stands(box, fact) ? [{ block: block.id, fact, now }] : [] }), ...untrue(box, block.children ?? [])])
}
/** Somebody has looked: from here on it is right as it says now. One sentence, or the whole page. */
export function agreed(box: Box, doc: Doc, only?: string) {
  const walk = (blocks: Block[]): Block[] => blocks.map((block) => ({ ...block, ...(Array.isArray(block.content) && (!only || only === block.id) ? { content: block.content.map((bit) => { const fact = factOf(bit), now = fact && factNow(box, fact); return fact && now !== null && !stands(box, fact) ? { type: 'mention' as const, props: { of: 'fact', id: factId(asNow(box, fact)) } } : bit }) } : {}), ...(block.children?.length ? { children: walk(block.children) } : {}) }))
  const body = walk(doc.body as Block[])
  if (!same(body, doc.body)) box.patch('doc', doc.id, { body, by: box.me, at: Date.now() })
}
