// origin: siso build. What is different between two cuts of one piece, said block by block, and the stretches of the newer film that show it. So whoever
// said yes to the older one looks at those seconds only. A block that merely slid along because something before it became shorter has not changed.
import { clipMedia, type EditFile, type EditItem, type EditKind } from './edit-types.ts'
import { endOf, numParam, strParam } from './edit-ops.ts'

export interface Change { id: string; of: EditKind; how: 'new' | 'gone' | 'words' | 'shorter' | 'longer' | 'higher' | 'lower' | 'earlier' | 'later' | 'look'; name: string; was?: string; by?: number; from: number; to: number }
export type Span = [from: number, to: number]

export const isEdit = (edit: unknown): edit is EditFile => !!edit && typeof edit === 'object' && Array.isArray((edit as { items?: unknown }).items)
const on = (edit: EditFile) => edit.items.filter((one) => one.enabled)
const shotAt = (edit: EditFile, at: number) => on(edit).find((one) => one.kind === 'clip' && at >= one.start - 0.001 && at < endOf(one))
const said = (one: EditItem) => strParam(one.params, 'text', one.name)
const same = (a: EditItem, z: EditItem) => a.id === z.id || (a.kind === 'clip' && z.kind === 'clip' && !!clipMedia(a, []) && clipMedia(a, []) === clipMedia(z, []))

export function changesBetween(was: EditFile, now: EditFile): Change[] {
  const out: Change[] = [], left = new Set(on(was))
  for (const one of on(now)) {
    const old = [...left].find((each) => each.id === one.id && each.kind === one.kind) ?? [...left].find((each) => each.kind === one.kind && same(each, one))
    const from = one.start, to = Math.min(now.duration, endOf(one)), name = one.kind === 'caption' || one.kind === 'question' ? said(one) : one.name
    const say = (how: Change['how'], more: Partial<Change> = {}) => out.push({ id: `${one.id}:${how}`, of: one.kind, how, name, from, to, ...more })
    if (!old) { say('new'); continue }
    left.delete(old)
    const long = one.duration - old.duration
    if (one.kind === 'clip') { if (Math.abs(long) >= 0.2) say(long < 0 ? 'shorter' : 'longer', { by: Math.abs(long), from: long < 0 ? Math.max(from, to - 1) : from }); if (Math.abs(numParam(one.params, 'inPt') - numParam(old.params, 'inPt')) >= 0.2) say('look'); continue }
    if (said(one) !== said(old)) say('words', { was: said(old) })
    const high = numParam(one.params, 'y', -1) - numParam(old.params, 'y', -1)
    if (Math.abs(high) >= 2) say(high < 0 ? 'higher' : 'lower')
    if (one.kind === 'filter' && (strParam(one.params, 'name') !== strParam(old.params, 'name') || numParam(one.params, 'intensity') !== numParam(old.params, 'intensity'))) say('look')
    const under = shotAt(now, one.start), before = shotAt(was, old.start), slid = one.start - (under?.start ?? 0) - (old.start - (before?.start ?? 0))
    if (under && before && same(under, before) && Math.abs(slid) >= 0.2) say(slid < 0 ? 'earlier' : 'later', { by: Math.abs(slid) })
  }
  // What is gone has no place of its own any more: the join it left, behind whatever stood before it, is what one looks at.
  for (const one of left) {
    const before = on(was).filter((each) => each.track === one.track && each.start < one.start && !left.has(each)).sort((a, z) => z.start - a.start)[0], still = before && on(now).find((each) => each.id === before.id), at = Math.min(still ? endOf(still) : one.start, now.duration)
    out.push({ id: `${one.id}:gone`, of: one.kind, how: 'gone', name: one.kind === 'caption' ? said(one) : one.name, from: Math.max(0, at - 0.6), to: Math.min(now.duration, at + 0.6) })
  }
  return out.sort((a, z) => a.from - z.from || a.to - z.to)
}
/** The stretches to look at, joined where they touch. A look over the whole film is no stretch of it. */
export function spansOf(changes: readonly Change[], duration: number): Span[] {
  const out: Span[] = []
  for (const one of [...changes].filter((each) => each.to - each.from < duration * 0.9).sort((a, z) => a.from - z.from)) {
    const last = out.at(-1), from = Math.max(0, one.from), to = Math.min(duration, one.to)
    if (to - from < 0.05) continue
    if (last && from <= last[1] + 0.25) last[1] = Math.max(last[1], to); else out.push([from, to])
  }
  return out
}
export const lengthOf = (spans: readonly Span[]): number => spans.reduce((sum, [from, to]) => sum + to - from, 0)

/** One step of the clock. With `spans` only those are played: it jumps from the end of one to the start of the next. */
export function stepClock(at: number, by: number, duration: number, spans?: readonly Span[]): { at: number; over: boolean } {
  const next = at + by
  if (!spans?.length) return next >= duration ? { at: duration, over: true } : { at: next, over: false }
  const here = spans.find(([from, to]) => next >= from && next < to)
  if (here) return { at: next, over: false }
  const then = spans.find(([from]) => from > next)
  return then ? { at: then[0], over: false } : { at: spans.at(-1)![1], over: true }
}
