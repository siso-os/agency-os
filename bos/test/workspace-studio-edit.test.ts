import { expect, it } from 'vitest'
import {
  LANE_OF,
  applyPatch,
  buildSnapPoints,
  deleteItem,
  endOf,
  fitInLane,
  isLive,
  itemsInRange,
  moveItem,
  moveItems,
  overwriteShot,
  reorderShot,
  resolveSnap,
  rollCut,
  shotsOf,
  snapThreshold,
  splitItem,
  tagOf,
  trimEnd,
  trimStart,
  type Item,
} from '../workspace/src/studio/edit-ops.ts'
import { CAPSTY, FILTERS, KINDS } from '../workspace/src/studio/catalogue.ts'

const clip = (id: string, start: number, duration: number, inPt = 0, source: Item['source'] = 'ref'): Item => ({
  id, track: 'video', kind: 'clip', name: `Shot ${id}`, start, duration, params: { angle: 'A', inPt }, source, reason: '', enabled: true,
})
const cap = (id: string, start: number, duration: number, source: Item['source'] = 'auto'): Item => ({
  id, track: 'text', kind: 'caption', name: 'Caption', start, duration, params: { text: id }, source, reason: '', enabled: true,
})
const byId = (items: Item[], id: string) => items.find((i) => i.id === id)!
const shots = () => [clip('a', 0, 2, 1), clip('b', 2, 3, 0), clip('c', 5, 1, 4)]
const overlapsOnLane = (items: Item[]) => {
  const lanes = new Map<string, Item[]>()
  for (const x of items.filter((i) => i.enabled)) lanes.set(LANE_OF[x.kind], [...(lanes.get(LANE_OF[x.kind]) ?? []), x])
  for (const xs of lanes.values()) {
    xs.sort((a, b) => a.start - b.start)
    for (let i = 1; i < xs.length; i++) if (xs[i]!.start < endOf(xs[i - 1]!) - 1e-6) return true
  }
  return false
}

it('ships 17 caption style presets and 6 CSS colour filters', () => {
  expect(Object.keys(CAPSTY)).toHaveLength(17)
  expect(Object.keys(FILTERS)).toHaveLength(6)
})

it('tags edited items You while Keep/Remove keeps origin tag', () => {
  const items = [cap('x', 0, 1)]
  expect(tagOf(byId(applyPatch(items, { x: { start: 0.5 } }), 'x'))).toBe('you')
  expect(tagOf(byId(applyPatch(items, { x: { enabled: false } }), 'x'))).toBe('auto')
  expect(byId(applyPatch([cap('y', 0, 1, 'you')], { y: { start: 1 } }), 'y').edited).toBeUndefined()
})

it('hides untouched machine extras when strength is off', () => {
  const zoom: Item = { ...cap('z', 0, 1), kind: 'zoom', track: 'fx' }
  expect(isLive(zoom, 'off')).toBe(false)
  expect(isLive({ ...zoom, edited: 'you' }, 'off')).toBe(true)
  expect(isLive({ ...zoom, source: 'ref' }, 'off')).toBe(true)
  expect(isLive(cap('c', 0, 1), 'off')).toBe(true)
})

it('keeps moves and trims within reel bounds and adjusts clip in-point', () => {
  expect(byId(moveItem([cap('x', 1, 2)], 'x', 9, 10), 'x').start).toBe(8)
  expect(byId(moveItem([cap('x', 1, 2)], 'x', -3, 10), 'x').start).toBe(0)

  const trimmed = trimStart(shots(), 'c', 5.5)
  expect([byId(trimmed, 'c').start, byId(trimmed, 'c').duration, byId(trimmed, 'c').params.inPt]).toEqual([5.5, 0.5, 4.5])
  const early = trimStart([clip('d', 2, 1, 0.5)], 'd', 0)
  expect(byId(early, 'd').start).toBe(1.5)
  expect(byId(early, 'd').params.inPt).toBe(0)
  expect(byId(trimEnd([cap('x', 1, 2)], 'x', 0, 10), 'x').duration).toBe(0.1)
  expect(byId(trimEnd([cap('x', 1, 2)], 'x', 20, 10), 'x').duration).toBe(9)
})

it('rolls cuts, splits, deletes, reorders, and overwrites shots cleanly', () => {
  const rolled = rollCut(shots(), 'a', 'b', 2.5)
  expect(byId(rolled, 'a').duration).toBe(2.5)
  expect([byId(rolled, 'b').start, byId(rolled, 'b').duration, byId(rolled, 'b').params.inPt]).toEqual([2.5, 2.5, 0.5])
  expect(tagOf(byId(rolled, 'a'))).toBe('you')

  const sp = splitItem(shots(), 'b', 3.25, 'n1')!
  expect(byId(sp.items, 'b').duration).toBe(1.25)
  expect([byId(sp.items, 'n1').start, byId(sp.items, 'n1').duration, byId(sp.items, 'n1').params.inPt, byId(sp.items, 'n1').source]).toEqual([3.25, 1.75, 1.25, 'you'])

  const mid = deleteItem(shots(), 'b')
  expect(byId(mid.items, 'a').duration).toBe(5)
  expect(byId(deleteItem([cap('x', 0, 1)], 'x').items, 'x').enabled).toBe(false)
  expect(deleteItem([cap('y', 0, 1, 'you')], 'y').items).toHaveLength(0)

  const re = reorderShot(shots(), 'c', 0)
  expect(shotsOf(re).map((c) => [c.id, c.start, c.duration])).toEqual([['c', 0, 1], ['a', 1, 2], ['b', 3, 3]])

  const ov = overwriteShot(shots(), clip('new', 1, 2, 0, 'you'), 6, () => 'tail')
  expect(shotsOf(ov).map((s) => s.id)).toEqual(['a', 'new', 'b', 'c'])
})

it('snaps to nearby edges and avoids lane overlaps', () => {
  const pts = buildSnapPoints([cap('a', 0, 2)], { duration: 10, cuts: [4] })
  const th = snapThreshold(50, 10)
  const res = resolveSnap([1.9], pts, th)
  expect(res.at).toBe(2)
  expect(Math.abs(res.delta - 0.1)).toBeLessThan(1e-9)

  const items = [cap('a', 0, 1), cap('b', 2, 1), cap('c', 5, 2)]
  const moved = moveItem(items, 'a', 2.3, 10)
  expect(byId(moved, 'a').start).toBe(3)
  expect(overlapsOnLane(moved)).toBe(false)

  const group = moveItems([cap('a', 0, 1), cap('b', 1.5, 1), cap('c', 4, 1)], ['a', 'b'], 2.5, 10)
  expect(overlapsOnLane(group)).toBe(false)
  expect(byId(group, 'b').start).toBe(3)

  expect(fitInLane([cap('a', 0, 2), cap('b', 3, 2)], 'caption', 0.5, 1.5, 10)).toEqual({ start: 2, duration: 1 })
  expect(itemsInRange([cap('a', 0, 1), cap('b', 2, 1)], 0.8, 2.2, new Set(['text']))).toEqual(['a', 'b'])
})

it('matches every catalogue kind to a unique timeline lane', () => {
  const seen = new Map<string, string>()
  for (const [kind, k] of Object.entries(KINDS)) {
    const key = `${k.track}:${k.lane}`
    const lane = LANE_OF[kind as Item['kind']]
    if (seen.has(key)) expect(seen.get(key)).toBe(lane)
    else for (const [, l] of seen) expect(l).not.toBe(lane)
    seen.set(key, lane)
  }
})
