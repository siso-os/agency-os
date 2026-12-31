// origin: siso build. The menu as a list one can lay hands on: the same rows in the same groups as the frame beside it draws them. What
// stands in front comes first; the others lie under the name of their part, as behind More, or under the first of their part, as in a side bar.
import type { NotchPlace } from '@siso-blocks/bos'
import { gather, inYourOrder, isFew, keepOrder, partKey, partName, staysIn } from '../shell/index.ts'
import type { MenuChoice } from '../yours/index.ts'

/** A page, or (`head`) the name that stands over some of them. */
export interface Line { id: string; name: string; part: string; head?: boolean; /** Lies under the first of its part. */ under?: boolean; off?: boolean; place?: NotchPlace }
export interface MenuLook {
  /** The menu as it comes. */
  usual: NotchPlace[]
  /** So many stand in front: at the thumb, along the top, above More. */
  front: number
  /** Each lies under the first of its part, as in a side bar. */
  under: boolean
  /** The others stand in one row under More, and not by their parts. */
  flat?: boolean
  /** The department they are looking at. */
  dept?: string
}
const FRONT = '#front', page = (id: string, place: NotchPlace, off: boolean, part: string): Line => ({ id, name: place.label, part, place, ...(off ? { off } : {}) })
const headOf = (id: string, name: string): Line => ({ id, name, part: name, head: true })

export function linesOf({ usual, front, under, flat }: MenuLook, choice: MenuChoice | undefined, says: { front: string; more: string }): Line[] {
  const there = new Map(usual.map((one) => [one.id, one]))
  const all = inYourOrder([...there.keys()], choice ?? []).flatMap((one) => { const place = there.get(one.id); return place ? [page(one.id, place, !!one.off, (one.in && partName(one.in as never)) || place.part || '')] : [] })
  if (under) return gather(all, (one) => one.part, isFew(all.filter((one) => !one.off))).flatMap((some) => some.map((one, n) => (n ? { ...one, under: true } : one)))
  let at = 0
  for (let shown = 0; at < all.length && shown < front; at++) if (!all[at]!.off) shown++
  const first = all.slice(0, at), rest = all.slice(at)
  if (!first.length || !rest.length) return all
  const parts = new Map<string, Line[]>()
  for (const one of rest) parts.set(one.part, [...parts.get(one.part) ?? [], one])
  return [headOf(FRONT, says.front), ...first, ...(flat || parts.size === 1 ? [headOf('#more', says.more), ...rest] : [...parts].flatMap(([name, some]) => [headOf(`#${name}`, name || says.more), ...some]))]
}

/** One, and what lies under it: a place of a side bar goes with all it holds. */
export function unitOf(lines: Line[], id: string): Line[] {
  const at = lines.findIndex((one) => one.id === id); if (at < 0) return []
  let end = at + 1
  if (!lines[at]!.under) while (lines[end]?.under) end++
  return lines.slice(at, end)
}
/** Where it may stand among the others: never over the first name, and with all it holds never inside another. */
export function stops(lines: Line[], id: string): number[] {
  const unit = unitOf(lines, id), others = lines.filter((one) => !unit.includes(one))
  return Array.from({ length: others.length + 1 }, (_, n) => n).filter((n) => !(n === 0 && others[0]?.head) && !(unit.length > 1 && others[n]?.under))
}
export const standsAt = (lines: Line[], id: string) => lines.findIndex((one) => one.id === id)
/** Lays it before the `to`th of the others. It belongs where it lies: under the name over it, or under the place that holds its neighbours. */
export function moveLine(lines: Line[], id: string, to: number): Line[] {
  const unit = unitOf(lines, id), [mine] = unit; if (!mine) return lines
  const others = lines.filter((one) => !unit.includes(one)), over = others[to - 1], next = others[to]
  const lay = (one: Line[]) => [...others.slice(0, to), ...one, ...others.slice(to)]
  if (others.some((one) => one.head)) {
    const head = others.slice(0, to).findLast((one) => one.head)!
    return lay([partKey(head.part) ? { ...mine, part: head.part } : mine])
  }
  if (unit.length > 1) return lay(unit)
  if (next?.under) return lay([{ ...mine, part: next.part, under: true }])
  // At the end of what a place holds, one that came from in there stays in there.
  if (mine.under && over && over.part === mine.part && partKey(mine.part)) return lay([mine])
  return lay([mine.under ? { ...mine, part: partName('day'), under: undefined } : mine])
}
/** What stands in front keeps its number: a row that came in there sends the last one back to its part, and for one that left the next comes up.
 *  It is done when the hand lets go, so nothing else moves while it carries. */
export function settled(was: Line[], next: Line[], id: string): Line[] {
  const edge = (some: Line[]) => some.findIndex((one, n) => n > 0 && one.head), a = edge(was), z = edge(next), at = standsAt(next, id)
  if (a < 0 || z < 0 || next[at]!.off || standsAt(was, id) < a === at < z) return next
  if (at > z) {
    const up = next.find((one, n) => n > z && !one.off && !one.head && one.id !== id); if (!up) return next
    const rest = next.filter((one) => one !== up); return [...rest.slice(0, z), up, ...rest.slice(z)]
  }
  const out = next.slice(0, z).findLast((one) => !one.off && !one.head && one.id !== id); if (!out) return next
  const rest = next.filter((one) => one !== out), head = rest.findIndex((one, n) => n > 0 && one.head && one.part === out.part), to = head < 0 ? z - 1 : head + 1
  return [...rest.slice(0, to), out, ...rest.slice(to)]
}
/** One step with the keys. At the end of what a place holds there are two: still in it, and out of it. */
export function stepLine(lines: Line[], id: string, way: 1 | -1): Line[] {
  const at = standsAt(lines, id), unit = unitOf(lines, id), [mine] = unit, over = lines[at - 1], next = lines[at + unit.length]; if (!mine) return lines
  const turn = (part: string, under: boolean) => lines.map((one) => (one === mine ? { ...one, part, under: under || undefined } : one))
  if (unit.length === 1 && way > 0 && mine.under && !next?.under) return turn(partName('day'), false)
  if (unit.length === 1 && way < 0 && !mine.under && over?.under) return turn(over.part, true)
  const all = stops(lines, id), to = way > 0 ? all.find((n) => n > at) : all.findLast((n) => n < at)
  return to === undefined ? lines : settled(lines, moveLine(lines, id, to), id)
}
export const switchLine = (lines: Line[], id: string, on: boolean): Line[] => lines.map((one) => (one.id === id && !staysIn(id) ? { ...one, off: on ? undefined : true } : one))

/** What is kept of it. A page that lies in its own part says nothing of it, so it goes along when that part is sorted anew. */
export function choiceOf(lines: Line[], before: MenuChoice | undefined): MenuChoice {
  return keepOrder(lines.filter((one) => !one.head).map(({ id, off, part, place }) => { const key = part !== (place?.part ?? '') ? partKey(part) : undefined; return { id, ...(off ? { off: true as const } : {}), ...(key ? { in: key } : {}) } }), before)
}
export { staysIn }
