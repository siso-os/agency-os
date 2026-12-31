// origin: siso build. Whom a question names: a customer, a supplier, or somebody who works here. An answer that cannot be given for that one alone is not
// given at all: the whole shop's money under one customer's name is a wrong answer that looks like a right one.
import type { Box } from '../base/box.ts'
import { foldVi } from '../base/fold.ts'
import { rowName } from '../base/href.ts'
import { works } from '../base/line.ts'
import { customerKeyOf, orderThread, peopleTables, stockOf } from './from.ts'
import type { About } from './about.ts'

export interface Named { id: string; name: string; is: 'customer' | 'supplier' | 'person'; /** What a sum is narrowed by. */ about?: About }

/** Everybody who can be named, once each. */
function everybody(box: Box): Named[] {
  const out = new Map<string, Named>(), put = (one: Named) => { if (one.name.trim() && !out.has(one.id)) out.set(one.id, one) }
  const customer = (key: string, name: string, row?: string) => put({ id: key, name, is: 'customer', about: { id: key, name, customer: { key, ...(row ? { row } : {}) } } })
  const tables = box.all('table'), buys = new Set(peopleTables(box).map((one) => one.id)), sells = new Set(tables.flatMap((one) => { const from = stockOf(one)?.from, field = one.fields.find((each) => each.id === from); return field?.type === 'link' && field.to ? [field.to] : [] }))
  for (const row of box.all('row')) { if (row.bin) continue; if (buys.has(row.table)) customer(row.id, rowName(box, row.id), row.id); else if (sells.has(row.table)) put({ id: row.id, name: rowName(box, row.id), is: 'supplier' }) }
  // Somebody who bought once and has no page of their own.
  for (const order of box.all('order')) { if (order.row || !order.who) continue; const { key, named } = customerKeyOf(order, orderThread(order)); if (named) customer(key, order.who) }
  for (const person of box.all('person')) if (works(person)) put({ id: person.id, name: person.name, is: 'person' })
  return [...out.values()]
}

/** Every sentence begins with a capital, so its first word is a name only before one of these: "Petra mai có đi làm không?", "Owen is off today?". */
const AFTER = /^(is|was|has|had|works?|worked|does|did|mai|co|dang|hom|nghi|lam|ban)$/
interface Word { typed: string; flat: string; /** Written as a name is: with a capital inside the sentence, or as somebody's. */ named: boolean }
const wordsIn = (text: string): Word[] => { const all = text.normalize('NFC').replace(/[’`]/g, "'").split(/[^\p{L}\p{N}']+/u).filter(Boolean), quiet = !all.some((one) => /^\p{Lu}/u.test(one)); return all.map((one, n) => { const typed = one.replace(/'s?$/, ''), of = typed !== one; return { typed: typed.toLowerCase(), flat: foldVi(typed), named: of || (/^\p{Lu}/u.test(one) && (n > 0 || AFTER.test(foldVi(all[1] ?? '')))) || (quiet && typed.length > 3) } }) }
/** Typed with its marks, a word is only itself: "mai" is tomorrow, "Mai" may be her, and "mật" is never "mặt". */
const same = (said: Word, name: Word) => said.flat === name.flat && (said.typed === said.flat || said.typed === name.typed)

/** Those the words name. A whole name is meant wherever it stands; one word of it only when it is written as a name and nobody else has it. */
export function namedIn(box: Box, asked: string): Named[] {
  const said = wordsIn(asked); if (!said.length) return []
  const all = everybody(box).map((one) => ({ one, name: wordsIn(one.name) })).filter(({ name }) => name.length)
  const whole = all.filter(({ name }) => said.some((_, at) => name.every((part, n) => said[at + n] && same(said[at + n]!, part)) && (name.length > 1 || said[at]!.named)))
  if (whole.length) { const longest = Math.max(...whole.map(({ name }) => name.length)); return whole.filter(({ name }) => name.length === longest).map(({ one }) => one) }
  // In small letters throughout only somebody who works here is known by one word; a customer called "Slate Homes" is not every slate.
  const quiet = !/\p{Lu}/u.test(asked), out = new Set<Named>()
  for (const word of said) if (word.named && word.typed.length > 1) { const some = all.filter(({ one, name }) => (!quiet || one.is === 'person') && name.some((part) => same(word, part))); if (some.length && some.length <= 3) for (const { one } of some) out.add(one) }
  return [...out]
}
