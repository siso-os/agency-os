// origin: a partner's screen, taken over as code and set on the box.
// What an empty box most likely says, read off the products beside it, and why. It fills nothing in by itself: somebody takes it, or does not.
import { minorDigits, parseDecimal, roundHalfUpDiv } from '@siso-blocks/bos'
import type { Field } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { costOf } from '../stock/shelf.ts'
import { textIn, type Need, type Thing } from './list.ts'

/** `named`: the name says it. `family`: the others of its family say it. `alike`: products with a name like it. `next`: the next code in the row. `usual`: what the group adds to its cost. `facts`: put together of what is known. */
export type Why = 'named' | 'family' | 'alike' | 'next' | 'usual' | 'facts'
export interface Guess { field: string; name: string; /** Which of the things a product needs, when it is one. */ need?: Need; /** What goes into the cell. */ value: unknown; says: string; why: Why; /** The products or the figure it was read off. */ from?: string }

const wordsOf = (name: string) => fold(name).split(/[^\p{L}\p{N}]+/u).filter((one) => one.length > 1 && !/^\d/.test(one))
/** The words of every name, read once for a list. */
const read = new WeakMap<Thing[], { named: { each: Thing; words: Set<string> }[]; seen: Map<string, number> }>()
function namesIn(all: Thing[]) {
  let had = read.get(all)
  if (!had) { const seen = new Map<string, number>(), named = all.map((each) => ({ each, words: new Set(wordsOf(each.name)) })); for (const { words } of named) for (const word of words) seen.set(word, (seen.get(word) ?? 0) + 1); read.set(all, had = { named, seen }) }
  return had
}
/** How much two names share: a word that few products have says more than one that many have. */
function nearest(all: Thing[], one: Thing) {
  const { named, seen } = namesIn(all), own = [...new Set(wordsOf(one.name))]
  return named.flatMap(({ each, words }) => { if (each.id === one.id || each.table.id !== one.table.id) return []; const near = own.reduce((n, word) => (words.has(word) ? n + 1 / seen.get(word)! : n), 0); return near > 0 ? [{ each, near }] : [] }).sort((a, z) => z.near - a.near).slice(0, 5)
}
/** What most of them say, when most of them do. */
function most(list: { said: string; near: number }[], part = .6): string | undefined {
  const sum = new Map<string, number>(); let all = 0
  for (const { said, near } of list) { all += near; sum.set(said, (sum.get(said) ?? 0) + near) }
  const top = [...sum].sort((a, z) => z[1] - a[1])[0]
  return top && top[1] / all >= part ? top[0] : undefined
}
interface Ratio { num: bigint; den: bigint }
const decimalOf = (value: number): { value: bigint; scale: bigint } | undefined => {
  if (!Number.isFinite(value) || value <= 0) return undefined
  try { return parseDecimal(value, { maxDecimals: 18 }) } catch { return undefined }
}
const middleRatio = (list: Ratio[]): Ratio => [...list].sort((a, z) => {
  const diff = a.num * z.den - z.num * a.den
  return diff < 0n ? -1 : diff > 0n ? 1 : 0
})[Math.floor(list.length / 2)]!
/** The code after the last one that begins like the others of this brand and group: TAVPN0009 after TAVPN0008. */
export function nextCode(all: Thing[], one: Thing): { code: string; after: string } | undefined {
  const parts = (each: Thing) => /^(.*?)(\d{2,8})$/.exec(each.code.split(/[,;]/)[0]!.trim()), taken = new Set(all.flatMap((each) => each.codes))
  for (const near of [all.filter((each) => one.brand && one.group && each.brand === one.brand && each.group === one.group), all.filter((each) => one.group && each.group === one.group)]) {
    const heads = near.flatMap((each) => { const said = parts(each); return said?.[1] ? [said[1]] : [] }), head = most(heads.map((said) => ({ said, near: 1 })), .5); if (!head) continue
    const last = all.flatMap((each) => { const said = parts(each); return said?.[1] === head ? [said] : [] }).sort((a, z) => Number(a[2]) - Number(z[2])).at(-1)!
    for (let n = Number(last[2]) + 1; n < Number(last[2]) + 500; n += 1) { const code = `${head}${String(n).padStart(last[2]!.length, '0')}`; if (!taken.has(code.toUpperCase())) return { code, after: last[0] } }
  }
  return undefined
}
const cellFor = (field: Field, says: string): unknown => (field.type === 'choice' ? field.options?.find((one) => one.label === says)?.id : field.type === 'number' || field.type === 'percent' ? Number(says) : says)

export function guessesFor(all: Thing[], one: Thing): Guess[] {
  const { table, row } = one, sell = table.sell!, out: Guess[] = [], at = (id: string | undefined) => table.fields.find((each) => each.id === id), near = nearest(all, one), kin = one.family ? all.filter((each) => each.id !== one.id && each.table.id === table.id && each.family === one.family) : []
  const add = (id: string | undefined, says: string | undefined, why: Why, need?: Need, from?: string, value?: unknown) => { const field = at(id); if (!field || !says || out.some((each) => each.field === field.id)) return; const cell = value ?? cellFor(field, says); if (cell !== undefined) out.push({ field: field.id, name: field.name, ...(need ? { need } : {}), value: cell, says, why, ...(from ? { from } : {}) }) }
  const alike = (id: string, need?: Need) => {
    const blood = kin.map((each) => ({ said: textIn(table, each.row, id), near: 1 })).filter((each) => each.said), said = blood.length ? most(blood, .9) : undefined
    if (said) return add(id, said, 'family', need, kin[0]!.name)
    const some = near.filter(({ near: how }) => how >= .3).map(({ each, near: how }) => ({ said: textIn(table, each.row, id), near: how, name: each.name })).filter((each) => each.said), top = some.length ? most(some) : undefined
    add(id, top, 'alike', need, some.find((each) => each.said === top)?.name)
  }
  if (one.missing.includes('brand')) {
    const brands = [...new Set(all.map((each) => each.brand).filter(Boolean))], words = ` ${wordsOf(one.name).join(' ')} `
    const said = brands.filter((brand) => words.includes(` ${wordsOf(brand).join(' ')} `) && wordsOf(brand).length).sort((a, z) => z.length - a.length)[0]
    if (said) add(sell.brand, said, 'named', 'brand'); else alike(sell.brand!, 'brand')
  }
  if (one.missing.includes('group')) {
    const field = at(sell.group), said = field?.options?.find((each) => { const words = wordsOf(each.label); return words.length > 0 && words.every((word) => wordsOf(one.name).some((own) => own === word || `${own}s` === word)) })
    if (said) add(sell.group, said.label, 'named', 'group'); else alike(sell.group!, 'group')
  }
  if (one.missing.includes('code')) { const next = nextCode(all, one); add(sell.code, next?.code, 'next', 'code', next?.after) }
  const cost = costOf(table), paid = cost && row.values[cost.id]
  if (one.missing.includes('price') && typeof paid === 'number' && paid > 0) {
    const paidDec = decimalOf(paid)
    // What the group adds to what it pays: nothing is said of a group with fewer than three prices.
    const adds: Ratio[] = paidDec ? all.flatMap((each) => {
      if (each.table.id !== table.id || each.group !== one.group) return []
      const own = each.row.values[cost!.id], price = each.row.values[sell.price]
      if (typeof own !== 'number' || typeof price !== 'number') return []
      const ownDec = decimalOf(own), priceDec = decimalOf(price)
      return ownDec && priceDec ? [{ num: priceDec.value * ownDec.scale, den: priceDec.scale * ownDec.value }] : []
    }) : []
    const by = adds.length >= 3 ? middleRatio(adds) : undefined
    if (by && paidDec) {
      const targetNum = paidDec.value * by.num, targetDen = paidDec.scale * by.den
      const markupPct = roundHalfUpDiv((by.num - by.den) * 100n, by.den).toString()
      if (minorDigits(one.currency) === 0) {
        const rounded = roundHalfUpDiv(targetNum, targetDen * 1000n) * 1000n
        add(sell.price, rounded.toString(), 'usual', 'price', markupPct, Number(rounded))
      } else {
        const ceilWhole = (targetNum + targetDen - 1n) / targetDen
        const says = `${ceilWhole - 1n}.9`
        add(sell.price, says, 'usual', 'price', markupPct, Number(says))
      }
    }
  }
  for (const id of [...(sell.facts ?? []), sell.tax]) if (id && at(id) && at(id)!.type !== 'check' && !textIn(table, row, id) && row.values[id] !== 0) alike(id)
  if (one.missing.includes('words')) { const facts = (sell.facts ?? []).map((id) => textIn(table, row, id)).filter(Boolean); if (facts.length) add(sell.words, `${one.name}${one.brand ? `, ${one.brand}` : ''}. ${facts.join('. ')}.`, 'facts', 'words') }
  return out
}
