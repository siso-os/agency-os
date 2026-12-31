// origin: siso build. Pure undoable edit operations for the multi-track film editor: move, trim,
// split, delete, reorder shots, overwrite takes, lane collision avoidance, and edge snapping.
// Adapted from OpenCut classic snapping rules (MIT). No React, no DOM.
import type { EditItem, EditKind, EditSource, EditStrength } from './edit-types.ts'

export type Item = EditItem
export type ItemPatch = Partial<Omit<Item, 'params'>> & { params?: Record<string, unknown> }

export const MIN_LEN = 0.1
export const MIN_SHOT = 0.2

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
export const r3 = (n: number) => Math.round(n * 1000) / 1000
export const endOf = (x: Pick<Item, 'start' | 'duration'>) => x.start + x.duration
export const numParam = (p: Record<string, unknown>, k: string, d = 0) => (typeof p[k] === 'number' && Number.isFinite(p[k]) ? (p[k] as number) : d)
export const strParam = (p: Record<string, unknown>, k: string, d = '') => (typeof p[k] === 'string' ? (p[k] as string) : d)

export const tagOf = (x: Pick<Item, 'source' | 'edited'>): EditSource => (x.edited ? 'you' : x.source)

const EXTRAS = new Set<string>(['zoom', 'pulse', 'emoji', 'sfx'])
export function isLive(x: Item, strength: EditStrength): boolean {
  if (!x.enabled) return false
  if (strength === 'off' && x.source === 'auto' && !x.edited && EXTRAS.has(x.kind)) return false
  return true
}

export const shotsOf = (items: readonly Item[]): Item[] => items.filter((i) => i.kind === 'clip' && i.enabled).sort((a, b) => a.start - b.start)

function touched(next: Item, onlyToggle = false): Item {
  if (onlyToggle || next.source === 'you' || next.edited) return next
  return { ...next, edited: 'you' }
}

export function applyPatch(items: readonly Item[], updates: Record<string, ItemPatch>): Item[] {
  return items.map((x) => {
    const u = updates[x.id]
    if (!u) return x
    const next: Item = { ...x, ...u, params: u.params ? { ...x.params, ...u.params } : x.params }
    const onlyToggle = Object.keys(u).length === 1 && 'enabled' in u
    return touched(next, onlyToggle)
  })
}

export interface SnapPoint { time: number; type: 'cut' | 'edge' | 'playhead' | 'bounds' }
export interface SnapResult { delta: number; at: number | null }

export const snapThreshold = (pps: number, px = 10) => px / Math.max(1, pps)

export function buildSnapPoints(items: readonly Item[], o: { skip?: readonly string[]; playhead?: number; duration: number; cuts?: readonly number[] }): SnapPoint[] {
  const skip = new Set(o.skip ?? [])
  const out: SnapPoint[] = [{ time: 0, type: 'bounds' }, { time: o.duration, type: 'bounds' }]
  for (const c of o.cuts ?? []) out.push({ time: c, type: 'cut' })
  for (const x of items) {
    if (!x.enabled || skip.has(x.id)) continue
    out.push({ time: x.start, type: 'edge' }, { time: endOf(x), type: 'edge' })
  }
  if (o.playhead !== undefined) out.push({ time: o.playhead, type: 'playhead' })
  return out
}

export function resolveSnap(targets: readonly number[], points: readonly SnapPoint[], threshold: number): SnapResult {
  let best: SnapResult = { delta: 0, at: null }
  let bestDist = Infinity
  for (const p of points) {
    for (const t of targets) {
      const d = Math.abs(p.time - t)
      if (d <= threshold && d < bestDist) { bestDist = d; best = { delta: p.time - t, at: p.time } }
    }
  }
  return best
}

export const LANE_OF: Record<EditKind, string> = {
  clip: 'video',
  caption: 'text',
  question: 'text',
  zoom: 'fx0',
  pulse: 'fx0',
  emoji: 'fx1',
  graphic: 'look0',
  filter: 'look1',
  music: 'audio0',
  sfx: 'audio1',
}

export type Occupies = (x: Item) => boolean
const always: Occupies = (x) => x.enabled
const EPS = 1e-6

function spansOn(items: readonly Item[], lane: string, skip: ReadonlySet<string>, occupies: Occupies): [number, number][] {
  return items
    .filter((i) => !skip.has(i.id) && occupies(i) && LANE_OF[i.kind] === lane)
    .map((i): [number, number] => [i.start, endOf(i)])
    .sort((a, b) => a[0] - b[0])
}

export function freeDelta(items: readonly Item[], movingIds: readonly string[], delta: number, duration: number, occupies: Occupies = always): number | null {
  const moving = items.filter((i) => movingIds.includes(i.id) && i.kind !== 'clip')
  if (!moving.length) return 0
  const skip = new Set(moving.map((i) => i.id))
  const lo = Math.max(...moving.map((i) => -i.start))
  const hi = Math.min(...moving.map((i) => duration - endOf(i)))
  if (hi < lo - EPS) return null
  const want = clamp(delta, lo, hi)
  const forbidden: [number, number][] = []
  for (const m of moving) {
    for (const [a, b] of spansOn(items, LANE_OF[m.kind], skip, occupies)) {
      forbidden.push([a - endOf(m), b - m.start])
    }
  }
  forbidden.sort((x, y) => x[0] - y[0])
  const merged: [number, number][] = []
  for (const [a, b] of forbidden) {
    const last = merged.at(-1)
    if (last && a <= last[1] + EPS) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  const hit = merged.find(([a, b]) => want > a + EPS && want < b - EPS)
  if (!hit) return r3(want)
  const cands = [hit[0], hit[1]].filter((d) => d >= lo - EPS && d <= hi + EPS)
  if (!cands.length) return null
  cands.sort((a, b) => Math.abs(a - want) - Math.abs(b - want))
  return r3(cands[0]!)
}

function laneRoom(items: readonly Item[], x: Item, duration: number, occupies: Occupies = always): [number, number] {
  const skip = new Set([x.id])
  let lo = 0, hi = duration
  for (const [a, b] of spansOn(items, LANE_OF[x.kind], skip, occupies)) {
    if (b <= x.start + EPS) lo = Math.max(lo, b)
    if (a >= endOf(x) - EPS) hi = Math.min(hi, a)
  }
  return [lo, hi]
}

export function fitInLane(items: readonly Item[], kind: EditKind, wantStart: number, wantLen: number, duration: number, occupies: Occupies = always): { start: number; duration: number } | null {
  const lane = LANE_OF[kind]
  const busy = spansOn(items, lane, new Set(), occupies)
  const gaps: [number, number][] = []
  let cur = 0
  for (const [a, b] of busy) {
    if (a - cur >= MIN_LEN - EPS) gaps.push([cur, a])
    cur = Math.max(cur, b)
  }
  if (duration - cur >= MIN_LEN - EPS) gaps.push([cur, duration])
  if (!gaps.length) return null
  const want = clamp(wantStart, 0, Math.max(0, duration - MIN_LEN))
  let best: { start: number; duration: number; dist: number } | null = null
  for (const [a, b] of gaps) {
    const start = clamp(want, a, b - MIN_LEN)
    const dist = Math.abs(start - want)
    const len = Math.min(wantLen, b - start)
    if (len < MIN_LEN - EPS) continue
    if (!best || dist < best.dist) best = { start: r3(start), duration: r3(len), dist }
  }
  return best ? { start: best.start, duration: best.duration } : null
}

export function moveItem(items: readonly Item[], id: string, start: number, duration: number, occupies: Occupies = always): Item[] {
  const x = items.find((i) => i.id === id)
  if (!x || x.kind === 'clip') return items.slice()
  const d = freeDelta(items, [id], start - x.start, duration, occupies)
  if (d === null || Math.abs(d) < EPS) return items.slice()
  return applyPatch(items, { [id]: { start: r3(clamp(x.start + d, 0, Math.max(0, duration - x.duration))) } })
}

export function moveItems(items: readonly Item[], ids: readonly string[], delta: number, duration: number, occupies: Occupies = always): Item[] {
  const movable = ids.filter((id) => { const x = items.find((i) => i.id === id); return x && x.kind !== 'clip' })
  if (!movable.length) return items.slice()
  const d = freeDelta(items, movable, delta, duration, occupies)
  if (d === null || Math.abs(d) < EPS) return items.slice()
  const updates: Record<string, ItemPatch> = {}
  for (const id of movable) {
    const x = items.find((i) => i.id === id)!
    updates[id] = { start: r3(clamp(x.start + d, 0, Math.max(0, duration - x.duration))) }
  }
  return applyPatch(items, updates)
}

export function trimStart(items: readonly Item[], id: string, nextStart: number, occupies: Occupies = always): Item[] {
  const x = items.find((i) => i.id === id)
  if (!x) return items.slice()
  const e = endOf(x)
  if (x.kind === 'clip') {
    const inPt = numParam(x.params, 'inPt', 0)
    const minStart = Math.max(0, x.start - inPt)
    const s = r3(clamp(nextStart, minStart, e - MIN_LEN))
    if (Math.abs(s - x.start) < EPS) return items.slice()
    return applyPatch(items, { [id]: { start: s, duration: r3(e - s), params: { inPt: r3(inPt + (s - x.start)) } } })
  }
  const [lo] = laneRoom(items, x, e, occupies)
  const s = r3(clamp(nextStart, lo, e - MIN_LEN))
  if (Math.abs(s - x.start) < EPS) return items.slice()
  return applyPatch(items, { [id]: { start: s, duration: r3(e - s) } })
}

export function trimEnd(items: readonly Item[], id: string, nextEnd: number, duration: number, occupies: Occupies = always): Item[] {
  const x = items.find((i) => i.id === id)
  if (!x) return items.slice()
  const hi = x.kind === 'clip' ? duration : laneRoom(items, x, duration, occupies)[1]
  const e = r3(clamp(nextEnd, x.start + MIN_LEN, hi))
  if (Math.abs(e - endOf(x)) < EPS) return items.slice()
  return applyPatch(items, { [id]: { duration: r3(e - x.start) } })
}

export function rollCut(items: readonly Item[], leftId: string, rightId: string, cutAt: number): Item[] {
  const left = items.find((i) => i.id === leftId)
  const right = items.find((i) => i.id === rightId)
  if (!left || !right || left.kind !== 'clip' || right.kind !== 'clip') return items.slice()
  const rIn = numParam(right.params, 'inPt', 0)
  const lo = Math.max(left.start + MIN_SHOT, right.start - rIn)
  const hi = endOf(right) - MIN_SHOT
  if (hi < lo) return items.slice()
  const c = r3(clamp(cutAt, lo, hi))
  if (Math.abs(c - endOf(left)) < EPS) return items.slice()
  return applyPatch(items, {
    [leftId]: { duration: r3(c - left.start) },
    [rightId]: { start: c, duration: r3(endOf(right) - c), params: { inPt: r3(rIn + (c - right.start)) } },
  })
}

export function splitItem(items: readonly Item[], id: string, at: number, newId: string): { items: Item[]; newId: string } | null {
  const idx = items.findIndex((i) => i.id === id)
  if (idx < 0) return null
  const x = items[idx]!
  const t = r3(at)
  if (t <= x.start + MIN_LEN - EPS || t >= endOf(x) - MIN_LEN + EPS) return null
  const leftLen = r3(t - x.start)
  const rightLen = r3(endOf(x) - t)
  const left = touched({ ...x, duration: leftLen })
  const rightParams = x.kind === 'clip' ? { ...x.params, inPt: r3(numParam(x.params, 'inPt', 0) + leftLen) } : { ...x.params }
  const right: Item = { ...x, id: newId, start: t, duration: rightLen, params: rightParams, source: 'you', edited: undefined }
  const out = items.slice()
  out.splice(idx, 1, left, right)
  return { items: out, newId }
}

export function deleteItem(items: readonly Item[], id: string): { items: Item[]; removed: boolean } {
  const x = items.find((i) => i.id === id)
  if (!x) return { items: items.slice(), removed: false }
  if (x.kind === 'clip') {
    const shots = shotsOf(items)
    const pos = shots.findIndex((s) => s.id === id)
    const out = items.filter((i) => i.id !== id)
    if (shots.length > 1 && pos >= 0) {
      if (pos > 0) {
        const prev = shots[pos - 1]!
        return { items: applyPatch(out, { [prev.id]: { duration: r3(prev.duration + x.duration) } }), removed: true }
      }
      const next = shots[1]!
      return { items: applyPatch(out, { [next.id]: { start: x.start, duration: r3(next.duration + x.duration), params: { inPt: r3(Math.max(0, numParam(next.params, 'inPt', 0) - x.duration)) } } }), removed: true }
    }
    return { items: out, removed: true }
  }
  if (x.source === 'you' && !x.edited) return { items: items.filter((i) => i.id !== id), removed: true }
  return { items: applyPatch(items, { [id]: { enabled: false, edited: 'you' } }), removed: false }
}

export function reorderShot(items: readonly Item[], id: string, slot: number): Item[] {
  const shots = shotsOf(items)
  const from = shots.findIndex((s) => s.id === id)
  if (from < 0) return items.slice()
  const order = shots.slice()
  const [moved] = order.splice(from, 1)
  const to = clamp(slot, 0, order.length)
  order.splice(to, 0, moved!)
  let cur = shots[0]?.start ?? 0
  const updates: Record<string, ItemPatch> = {}
  for (const s of order) {
    const start = r3(cur)
    if (Math.abs(start - s.start) >= EPS) updates[s.id] = { start }
    cur += s.duration
  }
  return Object.keys(updates).length ? applyPatch(items, updates) : items.slice()
}

export function shotSlotAt(items: readonly Item[], id: string, t: number): number {
  const others = shotsOf(items).filter((s) => s.id !== id)
  let slot = 0
  for (const s of others) { if (t > s.start + s.duration / 2) slot += 1 }
  return slot
}

export function overwriteShot(items: readonly Item[], shot: Item, duration: number, newId: () => string): Item[] {
  const s0 = r3(clamp(shot.start, 0, Math.max(0, duration - MIN_LEN)))
  const s1 = r3(clamp(s0 + shot.duration, s0 + MIN_LEN, duration))
  const placed: Item = { ...shot, start: s0, duration: r3(s1 - s0) }
  const out: Item[] = []
  for (const x of items) {
    if (x.kind !== 'clip' || !x.enabled) { out.push(x); continue }
    const x0 = x.start, x1 = endOf(x)
    if (x1 <= s0 + EPS || x0 >= s1 - EPS) { out.push(x); continue }
    if (x0 < s0 - EPS) out.push(touched({ ...x, duration: r3(s0 - x0) }))
    if (x1 > s1 + EPS) {
      const cut = r3(s1 - x0)
      const tailId = x0 < s0 - EPS ? newId() : x.id
      out.push(touched({ ...x, id: tailId, start: s1, duration: r3(x1 - s1), params: { ...x.params, inPt: r3(numParam(x.params, 'inPt', 0) + cut) } }))
    }
  }
  out.push(placed)
  return out.sort((a, b) => a.start - b.start)
}

export function itemsInRange(items: readonly Item[], t0: number, t1: number, lanes: ReadonlySet<string>): string[] {
  const a = Math.min(t0, t1), b = Math.max(t0, t1)
  return items.filter((x) => x.enabled && lanes.has(LANE_OF[x.kind]) && x.start < b && endOf(x) > a).map((x) => x.id)
}

export function newItem(part: Pick<Item, 'id' | 'track' | 'kind' | 'name' | 'start' | 'duration'> & Partial<Pick<Item, 'params' | 'reason' | 'source'>>): Item {
  return {
    id: part.id,
    track: part.track,
    kind: part.kind,
    name: part.name,
    start: r3(part.start),
    duration: r3(Math.max(MIN_LEN, part.duration)),
    params: part.params ?? {},
    source: part.source ?? 'you',
    reason: part.reason ?? 'Added in Studio',
    enabled: true,
  }
}
