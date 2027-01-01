// origin: siso build. One thing as a brand's shop shows it: the row that is sold, in the columns its table names (`Sells`), with its choices
// beside it. Nothing here is a second product: the till, stock and the big shop read the same row.
import type { World } from '../base/line.ts'
import { goodsIn, type Goods } from '../shop/goods.ts'

/** A picture by its address. `set`: the same one in other widths; `tall`: the one a phone gets where it fills the screen; `ground`: the colour behind a studio picture, so its edge never shows. */
export interface Shot { src: string; w?: number; h?: number; set?: [src: string, wide: number][]; alt?: string; ground?: string; /** It was looked at and runs to its edge: a scene, with no plain ground round the thing. `near`: a part of it, no room. */ scene?: true | 'near'; tall?: Shot; /** Somebody has it on, or it is in use. */ worn?: boolean }
export interface Choice { ask?: true; id: string; /** "M", "Blue / 40 cm": what makes it another one. */ name: string; /** The same, column by column. */ parts: string[]; price?: number; was?: number; gone?: boolean; shots: Shot[] }
export interface Good { id: string; name: string; group: string; brand?: string; /** The first line under its name. */ line?: string; words?: string; facts: [string, string][]; price?: number; was?: number; shots: Shot[]
  /** A colour of its own: its card and its page wear it. */ tint?: string
  /** Column by column what can be chosen, when there is more than one. */ options: { name: string; of: string[] }[]; choices: Choice[]; gone?: boolean; soon?: boolean }

/** Which picture an id is. */
export type Shows = (id: string, name: string) => Shot | undefined
/** The first line of what is told about a thing, and the rest of it. The marks of a text that is written with marks are left out. */
function told(words: string): { line?: string; words?: string } {
  const plain = words.replace(/^[ \t]*(#+|[-*>]|\d+\.)[ \t]+/gm, '').replace(/\*\*/g, '').trim(), cut = plain.search(/\n|(?<=[.!?])\s/), rest = cut < 0 ? '' : plain.slice(cut).trim()
  return plain ? { line: cut < 0 ? plain : plain.slice(0, cut).trim(), ...(rest ? { words: rest } : {}) } : {}
}
/** The products of the big shop (`../goods.ts`), as a brand shows them: the same rows, prices and stock, in other clothes. */
export const goodsOf = (here: World, shot?: Shows): Good[] => dressed(goodsIn(here), shot)
export function dressed({ products, groupBy }: Goods, shot: Shows = (src, alt) => ({ src, alt })): Good[] {
  return products.map((of) => {
    const seen = new Map(of.photos.map((ref) => [ref, shot(ref, of.name)] as const)), at = (n: number) => { const one = seen.get(of.photos[n] ?? ''); return one ? [one] : [] }, options = of.variants.length > 1 ? of.options.filter((one) => one.values.length > 1) : []
    // What a choice is, column by column, stands in its name in the same order. Where a column is empty the choice is asked for by its whole name.
    const split = of.variants.map((one) => { const said = one.label.split(' · '); return said.length === of.options.length && said.every((each, n) => of.options[n]!.values.includes(each)) ? said.filter((_, n) => of.options[n]!.values.length > 1) : null }), whole = split.every((one) => one !== null)
    const choices = of.variants.map((one, n): Choice => ({ id: one.id, name: one.label.replaceAll(' · ', ' / ') || of.name, parts: whole ? split[n]! : [], ...(one.price === null ? {} : { price: one.price }), ...(one.was === null ? {} : { was: one.was }), ...(one.supply?.askDays !== undefined ? { gone: true, ask: true as const } : one.state === 'out' ? { gone: true } : {}), shots: at(one.photoAt) })), gone = choices.every((one) => one.gone)
    return { id: of.id, name: of.name, group: groupBy.get(of.group)?.name ?? '', ...(of.brand ? { brand: of.brand } : {}), ...told(of.words), facts: of.facts.map(({ label, value }): [string, string] => [label, value]), ...(of.price === null ? {} : { price: of.price }), ...(of.was === null ? {} : { was: of.was }), shots: [...seen.values()].filter((one) => one !== undefined), options: whole ? options.map(({ name, values }) => ({ name, of: values })) : [], choices, ...(gone ? { gone } : {}) }
  })
}
/** The cheapest one that is there: what one press on "add" takes when nothing has to be chosen. Nothing: it has to be chosen, or it is gone. */
export const only = (good: Good): Choice | undefined => { const there = good.choices.filter((one) => !one.gone); return good.choices.length === 1 && !good.soon && good.price !== undefined ? there[0] : undefined }
/** Which one is meant by what was chosen, column by column. A page without a script sends it like this. */
export const chosen = (good: Good, took: Record<string, string | undefined>): Choice | undefined => (good.choices.length === 1 ? good.choices[0] : good.options.length ? good.choices.find((one) => good.options.every(({ name }, n) => !!took[name] && one.parts[n] === took[name])) : good.choices.find((one) => one.id === took['']))
