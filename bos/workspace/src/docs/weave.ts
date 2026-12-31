// origin: siso build. Two people in one page at the same time. What somebody else changed comes in between what this person is writing: each
// paragraph from whoever changed it, a paragraph both changed in two places from both, and where that cannot be, ours with theirs beside it.
import { onto, same } from '../base/merge.ts'
import type { Block } from './write.ts'

/** `seen` is what was kept when the editor last took it in, `store` what is kept now; `drawn` and `doc` are the same two moments in the editor,
 *  which writes a block out in full. So "changed" is always asked of two things of one make. */
export interface Woven { /** To be kept. */ body: Block[]; /** To be drawn. */ show: Block[]; /** Theirs, where only one could stand. */ clashes: Block[] }
type Four = [seen: Block[], store: Block[], drawn: Block[], doc: Block[]]

const mapOf = (list: Block[]) => new Map(list.map((one) => [one.id, one]))
/** Put where it stood in `from`: behind the nearest one before it that is still there. */
const slip = (order: string[], from: Block[], id: string) => { const n = from.findIndex((one) => one.id === id), before = from.slice(0, n).findLast((one) => order.includes(one.id)); order.splice(before ? order.indexOf(before.id) + 1 : 0, 0, id) }

export function weave(...given: Four): Woven { const clashes: Block[] = []; return { ...level(given, clashes), clashes } }
function level([seen, store, drawn, doc]: Four, clashes: Block[]): Omit<Woven, 'clashes'> {
  const [a, s, b, d] = [mapOf(seen), mapOf(store), mapOf(drawn), mapOf(doc)], ids = (list: Block[]) => list.map(({ id }) => ({ id }))
  const ours = (id: string) => { const was = b.get(id), now = d.get(id); return !!now && !(was && same(was, now)) }, theirs = (id: string) => { const was = a.get(id), now = s.get(id); return !!now && !(was && same(was, now)) }
  const order = onto({ l: ids(drawn) }, { l: ids(doc) }, { l: ids(store) })!.l.map(({ id }) => id)
  // Taken away by one while the other was writing in it: the writing stays.
  for (const { id } of store) if (!order.includes(id) && a.has(id) && theirs(id)) slip(order, store, id)
  // The editor keeps an empty line at the end that nobody wrote. It is drawn, and kept once there is something in it.
  const own = new Set(doc.filter(({ id }) => !s.has(id) && !a.has(id) && b.has(id) && !ours(id)).map(({ id }) => id))
  for (const { id } of doc) if (!order.includes(id) && (ours(id) || own.has(id))) slip(order, doc, id)
  const body: Block[] = [], show: Block[] = [], put = (kept: Block, seen = kept) => { body.push(kept); show.push(seen) }
  for (const id of order) {
    const kept = s.get(id), here = d.get(id)
    if (own.has(id)) show.push(here!)
    else if (!kept) { if (here) put(here) }
    else if (!here) { if (b.has(id) || !a.has(id)) put(kept); else body.push(kept) }
    else if (ours(id) && theirs(id)) put(join(a.get(id), kept, b.get(id), here, clashes))
    else if (ours(id)) put(here)
    else put(kept, theirs(id) ? kept : here)
  }
  return { body, show }
}
function join(seen: Block | undefined, store: Block, drawn: Block | undefined, doc: Block, clashes: Block[]): Block {
  const children = level([seen?.children ?? [], store.children ?? [], drawn?.children ?? [], doc.children ?? []], clashes).body
  const kind = (one: Block | undefined) => [one?.type, one?.props], turned = !same(kind(drawn), kind(doc)), dress = turned ? { type: doc.type, props: doc.props } : { type: store.type, props: store.props }
  const mine = !same(drawn?.content, doc.content), other = !same(seen?.content, store.content), whole = { ...doc, ...dress, children }
  if (!other) return { ...whole, content: doc.content }
  if (!mine) return { ...whole, content: store.content }
  const mixed = Array.isArray(store.content) && Array.isArray(doc.content) ? mix(seen?.content ?? drawn?.content ?? [], store.content, doc.content) : null
  if (!mixed && !same(store.content, doc.content)) clashes.push({ ...store, children: [] })
  return { ...whole, content: mixed ?? doc.content }
}

type Bit = NonNullable<Block['content']>[number]
interface Letter { is: string; bit: Bit }
/** A line as its letters, each with how it is written; a mention is one letter. */
const letters = (line: Bit[]): Letter[] => line.flatMap((bit): Letter[] => (bit.type === 'text' ? [...bit.text].map((text) => ({ is: `${text}${JSON.stringify(bit.styles ?? {})}`, bit: { ...bit, text } })) : [{ is: JSON.stringify(bit), bit }]))
const lined = (all: Letter[]): Bit[] => all.reduce<Bit[]>((out, { bit }) => { const last = out.at(-1); if (last?.type === 'text' && bit.type === 'text' && same(last.styles, bit.styles)) out[out.length - 1] = { ...last, text: last.text + bit.text }; else out.push(bit); return out }, [])
/** Which piece of `was` was changed, and what stands there now. */
function piece(was: Letter[], now: Letter[]) {
  let from = 0, end = 0
  while (from < was.length && from < now.length && was[from]!.is === now[from]!.is) from += 1
  while (end < was.length - from && end < now.length - from && was[was.length - 1 - end]!.is === now[now.length - 1 - end]!.is) end += 1
  return { from, to: was.length - end, put: now.slice(from, now.length - end) }
}
/** So far apart two changes of one line are about two things. Nearer, or in one sentence, "30 minutes" could turn into "45 hours". */
const APART = 24
export function mix(was: Bit[], theirs: Bit[], ours: Bit[]): Bit[] | null {
  const line = letters(was), [a, z] = [piece(line, letters(theirs)), piece(line, letters(ours))].sort((one, two) => one.from - two.from) as [ReturnType<typeof piece>, ReturnType<typeof piece>], between = line.slice(a.to, z.from)
  if (a.to > z.from || !(between.length >= APART || between.some(({ bit }) => bit.type === 'text' && /[.!?;:\n]/.test(bit.text)))) return null
  return lined([...line.slice(0, a.from), ...a.put, ...between, ...z.put, ...line.slice(z.to)])
}
