// origin: a partner's screen, taken over as code and set on the box.
// What is sent to a customer about a product: its name, what it is, the facts it has and what it costs. Only what is known stands in it.
import { minor } from '../money/sums.ts'
import { textIn, type Thing } from './list.ts'

export interface Say { facts: string; brand: string; ask: string; left: string; none: string }
export const factsOf = (one: Pick<Thing, 'table' | 'row'>): { id: string; name: string; says: string }[] => (one.table.sell?.facts ?? []).flatMap((id) => { const field = one.table.fields.find((each) => each.id === id); return field ? [{ id, name: field.name, says: field.type === 'check' ? '' : textIn(one.table, one.row, id) }] : [] })
/** `channel`: at which price; the counter's when left out. `at`: its page in the shop. */
export function messageFor(one: Thing, say: Say, { channel, at, own = true }: { channel?: string; at?: string; own?: boolean } = {}): string {
  const facts = [...(one.brand ? [`- ${say.brand}: ${one.brand}`] : []), ...factsOf(one).filter((each) => each.says).map((each) => `- ${each.name}: ${each.says}`)], price = one.prices.find((each) => each.id === (channel ?? 'price')) ?? one.prices[0]!
  return [one.name, one.words, facts.length ? `${say.facts}:\n${facts.join('\n')}` : '', price.cents === undefined ? `${price.name}: ${say.ask}` : `${price.name}: ${minor(price.cents, one.currency, own, true)}`, at ?? ''].filter(Boolean).join('\n\n')
}
/** Several in one message, a line each: "Everyday pan, 26 cm: £31, 12 left". */
export const listFor = (some: Thing[], say: Say, { channel, counts = false, own = true }: { channel?: string; counts?: boolean; own?: boolean } = {}): string => some.map((one) => {
  const price = one.prices.find((each) => each.id === (channel ?? 'price')) ?? one.prices[0]!
  return `${one.name}: ${price.cents === undefined ? say.ask : minor(price.cents, one.currency, own, true)}${counts && one.free !== undefined ? `, ${one.free > 0 ? `${one.free} ${say.left}` : say.none}` : ''}`
}).join('\n')
