// origin: a partner's matching engine, taken over as code. One line of a supplier against one thing of ours, one question at a time: who makes it, which model,
// the bars, what kind, how large and which colour. Each answer is the same, different or not said, with its reason. The maker is a gate and the model weighs
// most; anything that differs is a no, whatever the names look like; and what only one side says makes it a look, never a sure one.
import { alike, alikeWhole, plain } from './codes.ts'
import { goTogether, sameColour } from './known.ts'
import { letters, type Measure, type Side } from './side.ts'

export type Is = 'same' | 'differs' | 'missing' | 'aside'
export type Fact = Measure | 'box' | 'set' | 'unit' | 'pack' | 'pieces' | 'colour' | 'tail' | 'number' | 'age'
/** `lone`: only one side says it, in a way that a person has to settle. */
export interface Point { of: 'brand' | 'model' | 'barcode' | 'kind' | 'fact' | 'name'; fact?: Fact; is: Is; theirs: string[]; ours: string[]; why: Why; lone?: true; score?: number }
export type Why = 'same' | 'differs' | 'brand-other' | 'brand-unsaid' | 'brand-ours-unsaid' | 'brand-seller' | 'model-near' | 'model-words' | 'no-gtin' | 'group' | 'apart' | 'theirs-unsaid' | 'ours-unsaid' | 'unsaid' | 'name'
/** What a refusal says was wrong. The same supplier is then held to it for that family of things. */
export const CHIPS = ['colour', 'size', 'kind', 'model', 'brand'] as const
export type Chip = (typeof CHIPS)[number]
export type Heap = 'sure' | 'look' | 'none'
export type How = 'hand' | 'barcode' | 'model' | 'code' | 'name'
export type Reason = { why: 'gtin' | 'gtin-brand' | 'gtin-differs' | 'differs' | 'taught' | 'lone' | 'model' | 'near' | 'words' | 'names' | 'seller' | 'code' | 'brand' | 'low' | 'rivals'; point?: Point; points?: Point[]; chip?: Chip; codes?: string[] }
export interface Verdict { heap: Heap; score: number; how?: How; reason: Reason; points: Point[] }

export const chipOf = (point: Pick<Point, 'of' | 'fact'>): Chip | undefined => (point.of === 'brand' ? 'brand' : point.of === 'model' ? 'model' : point.of === 'kind' ? 'kind' : point.of !== 'fact' ? undefined : point.fact === 'colour' ? 'colour' : point.fact === 'tail' || point.fact === 'number' || point.fact === 'age' ? 'model' : 'size')
const list = (set: Iterable<string | number>) => [...set].map(String)
const spelled = (one: Side, code: string) => code.length > 4 && one.joined.has(code) && /[A-Z]/.test(code)
/** The one with something behind it. Two plain numbers are never near each other. */
const nearly = (a: string, b: string) => a.length > 4 && b.length > 4 && (a.startsWith(b) || b.startsWith(a)) && !(/^\d+$/.test(a) && /^\d+$/.test(b))
const sharedCodes = (a: Side, b: Side): string[] => [...new Set([...[...a.codes].filter((one) => b.codes.has(one) || spelled(b, one)), ...[...b.codes].filter((one) => spelled(a, one))])]

function facts(line: Side, thing: Side): Point[] {
  const out: Point[] = [], put = <V extends string | number>(fact: Fact, a: ReadonlySet<V>, b: ReadonlySet<V>, same = (x: V, y: V) => x === y) => {
    if (!a.size && !b.size) return
    const is: Is = a.size && b.size ? ([...a].some((x) => [...b].some((y) => same(x, y))) ? 'same' : 'differs') : 'missing'
    out.push({ of: 'fact', fact, is, theirs: list(a), ours: list(b), why: is === 'missing' ? (a.size ? 'ours-unsaid' : 'theirs-unsaid') : is, ...(is === 'missing' && a.size ? { lone: true as const } : {}) })
  }
  for (const what of ['power', 'volume', 'length', 'weight', 'storage', 'charge'] as const) put(what, line.measures.get(what) ?? new Set<number>(), thing.measures.get(what) ?? new Set<number>(), (x, y) => Math.abs(x - y) <= Math.max(x, y) * .004)
  if (line.box && thing.box && line.box.length === thing.box.length) { const is = line.box.every((one, n) => Math.abs(one - thing.box![n]!) <= 1) ? 'same' : 'differs'; out.push({ of: 'fact', fact: 'box', is, theirs: list(line.box), ours: list(thing.box), why: is }) }
  if (line.set !== thing.set) out.push({ of: 'fact', fact: 'set', is: 'differs', theirs: [line.set ? 'set' : 'one'], ours: [thing.set ? 'set' : 'one'], why: 'differs' })
  if (line.unit && thing.unit && line.unit !== thing.unit) out.push({ of: 'fact', fact: 'unit', is: 'differs', theirs: [line.unit], ours: [thing.unit], why: 'differs' })
  if (line.pack && thing.pack && line.pack !== thing.pack) out.push({ of: 'fact', fact: 'pack', is: 'differs', theirs: [String(line.pack)], ours: [String(thing.pack)], why: 'differs' })
  put('pieces', line.pieces, thing.pieces); put('age', line.age, thing.age); put('colour', line.colours, thing.colours, sameColour)
  for (const one of out) if (one.is === 'missing' && ((one.fact === 'colour' && thing.said.size && !line.colours.size) || one.fact === 'age')) one.lone = true
  return out
}
/** What stands behind the slash ("HR2041/50" is not "/10"), and numbers in two names that share none though a code agrees. */
function tails(line: Side, thing: Side, sameModel: boolean, sameBrand: boolean): Point[] {
  const out: Point[] = []; let worst: Point | undefined
  for (const base of new Set([...line.tails.keys(), ...thing.tails.keys()])) {
    const a = line.tails.get(base), b = thing.tails.get(base), is: Is | undefined = a && b ? ([...a].some((one) => b.has(one)) ? 'same' : 'differs') : (a && thing.codes.has(base)) || (b && line.codes.has(base)) ? 'missing' : undefined
    if (is && (!worst || is === 'differs' || worst.is === 'same')) worst = { of: 'fact', fact: 'tail', is, theirs: a ? [...a].map((one) => `${base}/${one}`) : [base], ours: b ? [...b].map((one) => `${base}/${one}`) : [base], why: is === 'missing' ? (a ? 'ours-unsaid' : 'theirs-unsaid') : is, ...(is === 'missing' ? { lone: true as const } : {}) }
  }
  if (worst) out.push(worst)
  const close = (a: string, b: string) => a === b || (Math.min(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a)))
  if (sameModel && sameBrand && line.numbers.size && thing.numbers.size && ![...line.numbers].some((a) => [...thing.numbers].some((b) => close(a, b)))) out.push({ of: 'fact', fact: 'number', is: 'missing', theirs: list(line.numbers), ours: list(thing.numbers), why: 'differs', lone: true })
  return out
}

/** `brandless`: the business keeps no brands at all, so there is none to ask for. Then only the bars make it sure. `quick`: whoever goes through a whole list does
 *  not ask how alike the names of two different things are. */
export function score(line: Side, thing: Side, { taught, brandless = false, quick = false }: { taught?: ReadonlySet<Chip>; brandless?: boolean; quick?: boolean } = {}): Verdict {
  const points: Point[] = [], theirs = line.brand, ours = thing.brand, said = (one: string | undefined) => (one ? [one] : [])
  const brand: Point = theirs && ours ? theirs.key === ours.key ? { of: 'brand', is: 'same', theirs: [ours.name], ours: [ours.name], why: theirs.by === 'seller' ? 'brand-seller' : 'same' } : { of: 'brand', is: 'differs', theirs: [theirs.name], ours: [ours.name], why: theirs.ours ? 'differs' : 'brand-other' }
    : { of: 'brand', is: theirs && !theirs.ours && !brandless ? 'differs' : 'missing', theirs: said(theirs?.name), ours: said(ours?.name), why: theirs && !theirs.ours && !brandless ? 'brand-other' : theirs ? 'brand-ours-unsaid' : 'brand-unsaid' }
  const a = line, b = thing, shared = sharedCodes(a, b), near = !shared.length && [...a.codes].some((x) => [...b.codes].some((y) => nearly(x, y)))
  if (quick && a.codes.size && b.codes.size && !shared.length && !near && (!a.gtin || a.gtin !== b.gtin)) return { heap: 'none', score: 0, reason: { why: 'low' }, points }
  const model: Point = shared.length ? { of: 'model', is: 'same', theirs: list(a.codes), ours: list(b.codes), why: 'same' } : a.codes.size && b.codes.size ? { of: 'model', is: near ? 'missing' : 'differs', theirs: list(a.codes), ours: list(b.codes), why: near ? 'model-near' : 'differs' }
    : { of: 'model', is: 'missing', theirs: list(a.codes), ours: list(b.codes), why: a.codes.size ? 'ours-unsaid' : b.codes.size ? 'theirs-unsaid' : 'unsaid' }
  // No code to hold beside each other: then the words that name the model have to share one. "Kilburn" is no "Emberton".
  const words = [...a.own].filter((one) => b.own.has(one)), gate = brand.is === 'same' || (brandless && brand.is === 'missing')
  if (model.is === 'missing' && gate && a.own.size && b.own.size && !words.length) Object.assign(model, { is: 'differs', theirs: list(a.own), ours: list(b.own), why: 'differs' })
  const both = line.gtin && thing.gtin, bars: Point = { of: 'barcode', is: both ? (line.gtin === thing.gtin ? 'same' : 'differs') : 'missing', theirs: said(line.code), ours: said(thing.code), why: both ? (line.gtin === thing.gtin ? 'same' : 'differs') : (line.code && !line.gtin) || (thing.code && !thing.gtin) ? 'no-gtin' : line.gtin ? 'ours-unsaid' : thing.gtin ? 'theirs-unsaid' : 'unsaid' }
  const kinds = line.kinds.length && thing.kinds.length, fits = line.kinds.some((x) => thing.kinds.some((y) => goTogether(x, y))), apart = line.apart !== thing.apart, groups = line.group && thing.group
  const kind: Point = kinds && !fits ? { of: 'kind', is: 'differs', theirs: line.kinds, ours: thing.kinds, why: 'differs' } : apart ? { of: 'kind', is: 'differs', theirs: line.kinds, ours: thing.kinds, why: 'apart' }
    : groups && line.group !== thing.group ? { of: 'kind', is: 'differs', theirs: said(line.group), ours: said(thing.group), why: 'group' } : kinds ? { of: 'kind', is: 'same', theirs: line.kinds, ours: thing.kinds, why: 'same' }
      : groups ? { of: 'kind', is: 'same', theirs: said(line.group), ours: said(thing.group), why: 'group' } : { of: 'kind', is: 'missing', theirs: line.kinds, ours: thing.kinds, why: line.kinds.length ? 'ours-unsaid' : thing.kinds.length ? 'theirs-unsaid' : 'unsaid', ...(line.kinds.length ? { lone: true as const } : {}) }
  const more = [...facts(a, b), ...tails(a, b, model.is === 'same', brand.is === 'same')]
  const clash = [brand, model, kind, ...more].find((one) => one.is === 'differs' && !(one.why === 'group' && model.is === 'same'))
  const like = quick && clash && bars.is !== 'same' ? 0 : Math.round(Math.max(alike(line.words, thing.words), ...[line.other, thing.other].flatMap((one, n) => (one ? [alike(one, (n ? line : thing).words)] : [])), line.other && thing.other ? alike(line.other, thing.other) : 0))
  points.push(brand, model, bars, kind, ...more, { of: 'name', is: 'aside', theirs: said(line.name), ours: said(thing.name), why: 'name', score: like })
  const end = (heap: Heap, n: number, how: How | undefined, reason: Reason): Verdict => ({ heap, score: n, ...(how ? { how } : {}), reason, points })

  if (bars.is === 'same') {
    // One number on a set and on a single piece: it was typed wrongly somewhere, so it names nothing.
    const off = more.find((one) => one.is === 'differs' && (one.fact === 'set' || one.fact === 'unit' || one.fact === 'pack'))
    return off ? end('none', like, undefined, { why: 'gtin-differs', point: off }) : brand.is === 'differs' ? end('look', 90, 'name', { why: 'gtin-brand', point: brand }) : end('sure', 100, 'barcode', { why: 'gtin' })
  }
  if (clash) return end('none', like, undefined, { why: 'differs', point: clash })
  for (const chip of taught ?? []) { const held = points.filter((one) => chipOf(one) === chip); if (!held.length || !held.every((one) => one.is === 'same')) return end('none', like, undefined, { why: 'taught', chip }) }
  const lone = points.filter((one) => one.of !== 'brand' && one.of !== 'model' && (one.lone || (one.of === 'kind' && one.why === 'group' && one.is === 'differs')))
  const colour = more.find((one) => one.fact === 'colour'), sizes = more.filter((one) => one.fact !== 'colour' && one.fact !== 'tail' && one.fact !== 'number')
  // Names that are the same but for a word or two, in a language or a trade whose kinds nobody told us.
  const twins = (brandless || (kind.is === 'missing' && !kind.lone && !kind.ours.length)) && Math.round(alikeWhole(line.words, thing.words)) >= 92
  const weight = model.is === 'same' ? 80 : model.why === 'model-near' && colour?.is === 'same' ? 65 : !(a.codes.size && b.codes.size) && ((words.length && kind.is === 'same') || twins) ? 70 : 0
  if (weight === 70) Object.assign(model, words.length ? { is: 'same', theirs: words, ours: list(b.own), why: 'model-words' } : {})
  const all = Math.min(100, weight + (!colour || colour.is === 'same' ? 10 : 6) + (sizes.length ? Math.round((5 * sizes.reduce((sum, one) => sum + (one.is === 'same' ? 1 : .6), 0)) / sizes.length) : 5) + Math.round((5 * like) / 100))
  if (weight === 80 && brand.is === 'same' && theirs!.by === 'line' && bars.is !== 'differs') return lone.length ? end('look', Math.min(94, all), 'name', { why: 'lone', points: lone, codes: shared }) : end('sure', Math.max(95, Math.min(99, all)), 'model', { why: 'model', codes: shared })
  if (gate && all >= 80) return end('look', Math.min(brandless ? 90 : 94, all), 'name', weight === 80 ? (brandless || bars.is === 'differs' ? { why: lone.length ? 'lone' : 'model', points: lone, codes: shared } : { why: 'seller', codes: shared }) : weight === 65 ? { why: 'near' } : { why: twins ? 'names' : 'words', codes: words })
  return end('none', like, undefined, gate ? { why: 'low' } : { why: 'brand', point: brand })
}
/** The things of one family share how their model begins: the colours and sizes of one kettle. */
export const familyOf = (id: string, brand: string | undefined, models: readonly (string | undefined)[]): string => { const model = plain(models.find((one) => plain(one).length > 4)); return model ? `${letters(brand ?? '')}|${model.slice(0, 5)}` : id }
