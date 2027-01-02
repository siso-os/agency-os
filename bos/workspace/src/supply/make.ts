// origin: a partner's rules, taken over as code and set on the box. A supplier's lines become things of ours: what would be made, what is there already, what
// has no price and what cannot be, all of it said before anything is. One code of theirs in several colours is one product with a choice; another colour
// of one we have joins it, and the same colour twice stops. The price comes from a rule of ours.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { newId, type Field, type Supply, type SupplyMakes, type Table } from '../base/model.ts'
import { MOST, axesOf, chosen, codesTaken, giveAxes, kindCode, wordFor } from '../goods/kinds.ts'
import { textIn, thingsOf, type Thing } from '../goods/list.ts'
import { marginFloorFor, provisionalPrice } from '../goods/margin.ts'
import { doneOf } from '../fields/values.ts'
import { homeOf, valuesOf } from './acts.ts'
import { take } from './pairs.ts'
import { gtin, plain } from './match/codes.ts'
import { coloursOf, nameWithout, type ColourList } from './match/colours.ts'
import { colourReadable } from './match/side.ts'
import { byHeadings } from './read.ts'
import type { Their } from './work.ts'

export type MakeStop = /** this colour stands there twice */ 'twice' | /** we have this colour already */ 'colour' | /** this colour cell cannot be read */ 'badColour' | /** ours, or the first of theirs, does not say its colour */ 'which' | /** no name */ 'name' | /** more kinds than one product can have */ 'many' | /** no table to put it in */ 'table' | /** it lists several colours, and nobody who may has said what that is */ 'several'
export interface Making { their: Their; name: string; colour: string; /** In whole cents of the house. */ cents?: number; /** True when `cents` came from the supplier's retail column rather than our markup rule — waits for owner yes. */ fromSupplierRetail?: true; cost?: number; picture?: string; /** Lines with the same word here become one product. */ group: string; /** Ours, that this colour joins. */ joins?: string; /** One of several colours that one line of theirs lists. */ apart?: true; stop?: MakeStop }
export interface MakePlan { make: Making[]; /** Matched already, or surely the same as one of ours: that one is matched, not made. */ there: Their[]; stop: Making[]; priceless: number; /** So many products they come to, each with its colours. */ products: number; /** Lines that list several colours, and what was said about each. */ several: Several[] }
export interface Several { their: Their; found: ColourList; apart?: boolean }
/** Whether the colours one line lists are a product each (`true`) or one product in all of them (`false`). Nothing said: it stays out. */
export type Apart = (one: Their, found: ColourList) => boolean | undefined
export const severalOf = ({ line }: Their): ColourList | undefined => coloursOf(line.name, line.colour)
/** One line of a supplier becomes several products of ours only when the owner or a deputy says so. */
export const maySplit = (box: Box): boolean => isDeputyOrOwner(box, box.one('person', box.me))

/** What a price is rounded up to: a whole unit, and where money has no cents a thousand, or a hundred for something small. */
const unitOf = (cents: number, currency: string) => { const small = minorDigits(currency); return small ? 10 ** small : cents >= 10_000 ? 1000 : 100 }
/** Their price and so much on top, then up to the next one that ends as ours do. */
export function ruled(cents: number, { percent = 0, plus = 0, end }: SupplyMakes, currency: string): number {
  const all = Math.round(cents * (1 + percent / 10_000)) + plus, unit = unitOf(all, currency); if (end === undefined) return all
  const last = Math.round((end * unit) / 100); return Math.max(0, Math.ceil((all - last) / unit)) * unit + last
}
export const hasRule = (makes: SupplyMakes | undefined): makes is SupplyMakes => !!makes && (makes.percent !== undefined || makes.plus !== undefined)
/** What we would ask for it: by the rule, else what they say it sells for. Never out of other money. */
export function priceFor(one: Their, makes: SupplyMakes | undefined, house: string): number | undefined {
  if (one.currency !== house) return undefined
  const cents = hasRule(makes) ? (one.line.price ? ruled(one.line.price, makes, house) : undefined) : one.line.sell; return cents || undefined
}
export const makesOf = (box: Pick<Box, 'one'>, one: Their): SupplyMakes | undefined => one.lists.map((list) => box.one('supply', list.id)?.makes).find(Boolean)
/** The column that says a product's colour, by its name. */
export const colourField = (table: Table): Field | undefined => { const named = byHeadings(axesOf(table).map((one) => one.name)).colour; return axesOf(table).find((one) => one.name === named) }
/** The code as they wrote it: `read.ts` tells several colours of one code apart by the colour behind it. */
export const codeOfTheirs = (one: Their) => one.line.of ?? one.code
const modelGroupKey = (one: Their, colour = one.line.colour): string | undefined => {
  const model = plain(one.line.model ?? '')
  if (!model || !colour?.trim() || !colourReadable(colour, true)) return undefined
  const brand = fold(one.line.brand ?? '').replace(/[^\p{L}\p{N}]+/gu, '')
  return `${one.seller}/m:${brand}|${model}`
}
const groupKeyOf = (one: Their): string => modelGroupKey(one) ?? `${one.seller}/${codeOfTheirs(one)}`

export function planMake(box: Box, picked: readonly Their[], theirs: readonly Their[], ruleFor: (one: Their) => SupplyMakes | undefined = (one) => makesOf(box, one), apart?: Apart): MakePlan {
  const house = box.one('house', 'house')!.currency, things = thingsOf(box), byRow = new Map(things.map((one) => [one.id, one])), there: Their[] = [], all: Making[] = [], seen = new Map<string, Set<string>>(), sizes = new Map<string, number>(), several: Several[] = [], allowed = maySplit(box)
  const families = new Map<string, Thing[]>(); for (const one of things) if (one.family) { const k = `${one.table.id}\0${fold(one.family)}`; const list = families.get(k); if (list) list.push(one); else families.set(k, [one]) }
  const colourByRow = new Map<string, string>(); for (const said of theirs) if (said.held?.row && said.line.colour && !colourByRow.has(said.held.row)) colourByRow.set(said.held.row, said.line.colour)
  const heldBy = new Map<string, Their[]>(), heldByModel = new Map<string, Their[]>()
  for (const one of theirs) if (one.held && !one.gone) {
    const key = `${one.seller}/${codeOfTheirs(one)}`; heldBy.set(key, [...(heldBy.get(key) ?? []), one])
    const mkey = modelGroupKey(one); if (mkey) heldByModel.set(mkey, [...(heldByModel.get(mkey) ?? []), one])
  }
  const sellerHome = new Map<string, Table | undefined>()
  const homeCached = (seller: string) => { if (!sellerHome.has(seller)) sellerHome.set(seller, homeOf(box, theirs, seller)); return sellerHome.get(seller) }
  // Where their own lines tell the colours of a code apart, "black/red" is likely one of those colours.
  const toldApart = new Set(theirs.flatMap((one) => (one.line.of ? [`${one.seller}/${one.line.of}`] : [])))
  for (const their of picked) {
    if ((their.held && !their.gone) || their.heap === 'sure') { there.push(their); continue }
    const { line } = their, read = line.twice ? undefined : severalOf(their), found: ColourList | undefined = read && !read.doubt && toldApart.has(`${their.seller}/${codeOfTheirs(their)}`) ? { ...read, doubt: 'mixed' } : read, says = found && allowed ? apart?.(their, found) : undefined; if (found) several.push({ their, found, ...(says === undefined ? {} : { apart: says }) })
    const colours = found && says ? found.colours : [line.colour?.trim() ?? ''], name = found && says ? nameWithout(line.name, found) : line.name.trim()
    const codeKey = `${their.seller}/${codeOfTheirs(their)}`, mkey = modelGroupKey(their, colours[0]), group = mkey ?? codeKey, makes = ruleFor(their), cents = priceFor(their, makes, house), fromSupplierRetail = !hasRule(makes) && cents !== undefined ? true as const : undefined
    const kin = [...(heldBy.get(codeKey) ?? []), ...(mkey ? (heldByModel.get(mkey) ?? []).filter((each) => !(heldBy.get(codeKey) ?? []).includes(each)) : [])]
    const first = kin.map((one) => byRow.get(one.held!.row)).find(Boolean)
    for (const colour of colours) {
      const one: Making = { their, name, colour, group, ...(found && says ? { apart: true as const } : {}), ...(cents === undefined ? {} : { cents }), ...(fromSupplierRetail ? { fromSupplierRetail } : {}), ...(their.currency === house && line.price ? { cost: line.price } : {}), ...(makes?.pictures && line.picture ? { picture: line.picture } : {}) }; all.push(one)
      if (!one.name) one.stop = 'name'; else if (!homeCached(their.seller)) one.stop = 'table'; else if (line.twice) one.stop = 'twice'; else if (found && says === undefined) one.stop = 'several'; else if (!one.apart && colour && !colourReadable(colour, true)) one.stop = 'badColour'
      if (one.stop) continue
      if (first) {
        const axis = colourField(first.table), family = first.family ? (families.get(`${first.table.id}\0${fold(first.family)}`) ?? []) : [], kinds = family.length ? family : [first], had = kinds.map((each) => fold((axis ? textIn(each.table, each.row, axis.id) : '') || colourByRow.get(each.id) || ''))
        one.joins = first.id; one.stop = !colour || had.some((each) => !each) ? 'which' : had.includes(fold(colour)) ? 'colour' : kinds.length + (sizes.get(group) ?? 0) >= MOST ? 'many' : undefined
      }
      const some = seen.get(group) ?? new Set<string>(); seen.set(group, some)
      if (!one.stop && some.has(fold(colour))) one.stop = colour ? 'twice' : 'which'
      if (!one.stop && !first && some.size >= MOST) one.stop = 'many'
      if (one.stop) continue
      some.add(fold(colour)); sizes.set(group, (sizes.get(group) ?? 0) + 1)
    }
  }
  // Several of one code, and one of them does not say its colour: which one that is, nobody can tell apart later.
  for (const one of all) if (!one.stop && !one.colour && (seen.get(one.group)?.size ?? 0) > 1) one.stop = 'which'
  const make = all.filter((one) => !one.stop); return { make, there, stop: all.filter((one) => one.stop), priceless: make.filter((one) => one.cents === undefined).length, products: new Set(make.map((one) => one.group)).size, several }
}
/** Returns the product group/row that an unmatched supplier line can join as a new colour variant, if readable and not already present. */
export const joinTargetOf = (box: Box, one: Their, theirs: readonly Their[]): Making | undefined => {
  if (one.held && !one.gone) return undefined
  const plan = planMake(box, [one], theirs, () => undefined)
  return plan.make.find((each) => each.their.key === one.key && !!each.joins)
}
/** Count distinct product groups across supplier lines (same code or same brand+model with readable colour). */
export const productGroupCount = (all: readonly Their[]): number => new Set(all.map(groupKeyOf)).size
const money = (cents: number, currency: string) => cents / 10 ** minorDigits(currency)
/** "Mug", "red" becomes "Mug, red"; a name that already names that colour (keeping accents, e.g. "Đèn" is not "Đen") stays as it is. */
const hasColourWord = (name: string, colour: string) => {
  const esc = colour.trim().toLowerCase().normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return !!esc && new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'u').test(name.toLowerCase().normalize('NFC'))
}
const withColour = (name: string, colour: string) => (!colour || hasColourWord(name, colour) ? name : `${name}, ${colour}`)
/** Each colour has a code of its own. Theirs is kept where it is one colour's alone; what several colours share gets the colour behind it. */
function giveCode(table: Table, values: Record<string, unknown>, { their, colour, apart }: Making, taken: Set<string>, kinds: readonly Making[]) {
  const id = table.sell?.code, field = table.fields.find((one) => one.id === id); if (!id || field?.type !== 'text') return
  const own = String(values[id] ?? '').trim()
  if (kinds.length && colour) {
    const code = codeOfTheirs(their), alone = (said: string | undefined) => !!said && !taken.has(plainCode(said)) && kinds.filter((one) => [codeOfTheirs(one.their), one.their.line.model?.trim(), one.their.line.bars?.trim()].includes(said)).length === 1
    const free = apart ? undefined : [gtin(their.line.bars) ? own : '', their.line.of ? '' : code, own].find(alone)
    values[id] = free ?? kindCode(their.line.model?.trim() || code, colour, taken)
  }
  if (values[id]) taken.add(plainCode(String(values[id])))
}
/** Makes them, matches each to its code, and matches those that were there: one step of undo. */
export function runMake(box: Box, plan: MakePlan, theirs: readonly Their[], words: { colour: string; family: string }): string[] {
  const house = box.one('house', 'house')!.currency, made: string[] = []
  return box.together(() => {
    const sure = plan.there.filter((one) => !one.held && one.found); if (sure.length) take(box, sure.map((one) => ({ seller: one.seller, code: one.code, row: one.found!.row, how: one.found!.how, score: one.found!.score })))
    const groups = new Map<string, Making[]>(); for (const one of plan.make) groups.set(one.group, [...(groups.get(one.group) ?? []), one])
    // Index existing products, family words, next row order and supplier colours once per batch instead of scanning the full catalogue per group.
    const things = thingsOf(box), byId = new Map(things.map((one) => [one.id, one]))
    const usedFamilies = new Map<string, Set<string>>()
    const lastOrder = new Map<string, number>()
    for (const one of things) {
      let set = usedFamilies.get(one.table.id)
      if (!set) usedFamilies.set(one.table.id, set = new Set())
      if (one.family) set.add(fold(one.family))
      const prev = lastOrder.get(one.table.id) ?? 0
      if (one.row.order > prev) lastOrder.set(one.table.id, one.row.order)
    }
    const putRowFast = (table: Table, values: Record<string, unknown>, from?: string) => {
      const next = (lastOrder.get(table.id) ?? 0) + 1
      lastOrder.set(table.id, next)
      const now = Date.now()
      const first = doneOf(table)?.field ?? table.fields.find((one) => one.type === 'choice')
      return box.put('row', { id: newId(), table: table.id, order: next, values: { ...(first?.options?.[0] && !(first.id in values) ? { [first.id]: first.options[0].id } : {}), ...values }, by: box.me, at: now, made: now, ...(from ? { colourOf: from } : {}) })
    }
    const sellerHome = new Map<string, Table | undefined>()
    const homeCached = (seller: string) => { if (!sellerHome.has(seller)) sellerHome.set(seller, homeOf(box, theirs, seller)); return sellerHome.get(seller) }
    const colourByRow = new Map<string, string>(); for (const said of theirs) if (said.held?.row && said.line.colour && !colourByRow.has(said.held.row)) colourByRow.set(said.held.row, said.line.colour.trim())
    const takeFreeWord = (table: Table, name: string): string => {
      let set = usedFamilies.get(table.id)
      if (!set) usedFamilies.set(table.id, set = new Set())
      let word = name
      for (let n = 2; set.has(fold(word)); n += 1) word = `${name} ${n}`
      set.add(fold(word))
      return word
    }
    const colourOfFast = (one: Thing, axis: Field): string => textIn(one.table, one.row, axis.id) || colourByRow.get(one.id) || ''
    // A code of theirs is one product of ours: of several colours on one line the first has it, and the others read the line through it (`shares.ts`).
    const held = new Map<string, string>(), taken = codesTaken(box)
    for (const some of groups.values()) {
      const first = some[0]!, joins = first.joins ? byId.get(first.joins) : undefined; let table = joins ? (box.one('table', joins.table.id) ?? joins.table) : homeCached(first.their.seller)!, word = '', axis: Field | undefined
      if (some.length > 1 || joins) {
        if (table.sell && (!axesOf(table).length || !colourField(table))) { giveAxes(box, table, [words.colour], words.family); table = box.one('table', table.id)! }
        axis = colourField(table) ?? axesOf(table).at(-1)
        word = !axis ? '' : joins?.family || (joins ? (usedFamilies.get(table.id)?.add(fold(joins.name)), wordFor(things, { ...joins, table })) : takeFreeWord(table, first.name))
      }
      const cells = axis ? chosen(box, table, [axis], [...some.map((one) => [one.colour]), ...(joins ? [[colourOfFast(joins, axis)]] : [])]) : undefined
      if (joins && axis && cells) { const row = box.one('row', joins.id)!, own = colourOfFast(joins, axis); if (!joins.family || !textIn(table, row, axis.id)) { const patched = { ...row.values, [table.sell!.family!]: word, ...(own ? cells([own]) : {}) }; box.patch('row', row.id, { values: patched, at: Date.now(), by: box.me }); byId.set(joins.id, { ...joins, table, family: word, row: { ...row, values: patched } }) } }
      for (const one of some) {
        const { sell } = table, values = valuesOf(box, table, one.their), price = sell && table.fields.find((each) => each.id === sell.price); values[table.fields[0]!.id] = withColour(one.name, one.colour)
        // A supplier's suggested retail price never goes live automatically: only an explicit markup rule writes a price here.
        if (price) {
          if (one.cents === undefined || one.fromSupplierRetail || (price.currency ?? house) !== house) delete values[price.id]
          else values[price.id] = money(one.cents, house)
        }
        if (one.picture && sell?.picture) values[sell.picture] = [one.picture]
        if (axis && cells) Object.assign(values, { [sell!.family!]: word }, cells([one.colour]))
        giveCode(table, values, one, taken, some.length > 1 || joins ? some : [])
        const from = held.get(one.their.key), row = putRowFast(table, values, from)
        if (one.fromSupplierRetail && one.cents !== undefined && (!price || (price.currency ?? house) === house)) {
          const floor = marginFloorFor(box.one('house', 'house'), table, row)
          const prov = provisionalPrice(one.cost, floor.pct, house)
          box.patch('row', row.id, {
            priceWait: {
              at: Date.now(),
              by: box.me,
              supplierRetail: one.cents,
              currency: house,
              ...(one.cost !== undefined ? { cost: one.cost } : {}),
              ...(prov !== undefined ? { provisional: prov } : {}),
              seller: one.their.seller,
              code: one.their.code,
            },
          })
        }
        if (!from) { held.set(one.their.key, row.id); take(box, [{ seller: one.their.seller, code: one.their.code, row: row.id, how: 'hand' }]) }
        made.push(row.id)
      }
    }
    return made
  })
}
const colourOf = (one: Thing, axis: Field, theirs: readonly Their[]): string => textIn(one.table, one.row, axis.id) || theirs.find((said) => said.held?.row === one.id)?.line.colour?.trim() || ''
const sameMakes = (a: SupplyMakes | undefined, b: SupplyMakes): boolean =>
  !!a && a.percent === b.percent && a.plus === b.plus && a.end === b.end && !!a.pictures === !!b.pictures
/** The rule is kept with the supplier's lists, for the next time. */
export const keepMakes = (box: Box, seller: string, makes: SupplyMakes) => box.together(() => { for (const one of box.all('supply') as Supply[]) if (one.seller === seller && !sameMakes(one.makes, makes)) box.patch('supply', one.id, { makes }) })
/** Those of a supplier's lines that can be, made without being asked about. */
export const makeNew = (box: Box, all: readonly Their[], theirs: readonly Their[], words = { colour: 'Colour', family: 'Family' }): string[] => runMake(box, planMake(box, all, theirs), theirs, words)
