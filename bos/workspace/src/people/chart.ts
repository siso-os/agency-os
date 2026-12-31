// origin: siso build. The company as a drawing, worked out without a page: whoever is open stands tall over their people, the rest
// stand in columns below on one trunk. Nothing here is a graph library: a company is a tree, and 300 of it are laid in a millisecond.
import type { Person } from '../base/model.ts'
import { lineOf } from '../base/line.ts'

export const BIG = { w: 196, h: 198 }, CARD = { w: 236, h: 76 }
const ACROSS = 34, DROP = 46, GAP = 12, TRUNK = 22, ROUND = 12
export interface Spot { id: string; x: number; y: number; w: number; h: number; big: boolean; /** Everybody below them, however deep. */ many: number; level: number }
export interface Thread { id: string; d: string; team: string }
export interface Drawing { spots: Spot[]; threads: Thread[]; w: number; h: number; /** Where those stand who answer to nobody yet. */ loose?: { x: number; y: number; many: number } }
interface Part { w: number; h: number; /** Where the line comes in, from its left edge. */ at: number; put: (x: number, y: number) => void }

export const shown = (people: Person[]) => people.filter((one) => !one.left && one.access !== 'guest')
/** The tops of the tree, and those with nobody above or below. */
export function topsOf(people: Person[]) {
  const line = lineOf(people), free = shown(people).filter((one) => !line.boss.has(one.id)), leads = free.filter((one) => one.access === 'owner' || line.under.has(one.id))
  return { tops: leads.sort((a, z) => Number(z.access === 'owner') - Number(a.access === 'owner')), loose: free.filter((one) => !leads.includes(one)) }
}
/** How many are below each: one walk, whatever the size. */
export function countsOf(people: Person[]): Map<string, number> {
  const { under } = lineOf(people), out = new Map<string, number>(), walk = (id: string): number => { const n = (under.get(id) ?? []).reduce((sum, one) => sum + 1 + walk(one.id), 0); out.set(id, n); return n }
  for (const one of topsOf(people).tops) walk(one.id)
  return out
}
/** Who is open to begin with: level by level, until about as many stand there as can be read. */
export function openFirst(people: Person[], most = 44): Set<string> {
  const { under } = lineOf(people), open = new Set<string>(), { tops } = topsOf(people)
  let row = tops, seen = tops.length
  while (row.length) { const next: Person[] = []; for (const one of row) { const own = under.get(one.id) ?? []; if (!own.length) continue; if (open.size && seen + own.length > most) return open; open.add(one.id); seen += own.length; next.push(...own) } row = next }
  return open
}
/** An elbow from one point down, across at `mid`, and down again. */
const elbow = (x1: number, y1: number, x2: number, y2: number, mid: number) => { const r = Math.min(ROUND, Math.abs(x2 - x1) / 2), way = Math.sign(x2 - x1); return r < 1 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}V${mid - r}Q${x1} ${mid} ${x1 + way * r} ${mid}H${x2 - way * r}Q${x2} ${mid} ${x2} ${mid + r}V${y2}` }

export function draw(people: Person[], open: Set<string>): Drawing {
  const { under } = lineOf(people), counts = countsOf(people), spots: Spot[] = [], threads: Thread[] = [], { tops, loose } = topsOf(people)
  const put = (one: Person, x: number, y: number, big: boolean, level: number) => { spots.push({ id: one.id, x, y, ...(big ? BIG : CARD), big, many: counts.get(one.id) ?? 0, level }) }
  /** Cards in columns; `join` draws the trunk beside each. */
  const stack = (all: Person[], level: number, join?: { x: number; y: number; mid: number }): Part => {
    const cols = all.length <= 8 ? 1 : all.length <= 18 ? 2 : Math.ceil(Math.sqrt(all.length / 2.5)), tall = Math.ceil(all.length / cols), wide = TRUNK + CARD.w
    return { w: cols * wide + (cols - 1) * GAP, h: tall * (CARD.h + GAP) - GAP, at: 0, put(x, y) {
      all.forEach((one, n) => {
        const col = Math.floor(n / tall), left = x + col * (wide + GAP), top = y + (n % tall) * (CARD.h + GAP)
        put(one, left + TRUNK, top, false, level)
        if (join) { const across = left + 4, to = top + CARD.h / 2; threads.push({ id: one.id, team: one.team, d: `${elbow(join.x, join.y, across, to - ROUND, join.mid)}Q${across} ${to} ${across + ROUND} ${to}H${left + TRUNK}` }) }
      })
    } }
  }
  const tree = (one: Person, level: number): Part => {

    const own = under.get(one.id) ?? [], wide = own.filter((each) => open.has(each.id) && under.has(each.id)), rest = own.filter((each) => !wide.includes(each)), trees = wide.map((each) => tree(each, level + 1)), join = { x: 0, y: 0, mid: 0 }, cards = rest.length ? stack(rest, level + 1, join) : undefined, parts = cards ? [...trees, cards] : trees
    const row = parts.reduce((sum, part) => sum + part.w, 0) + ACROSS * Math.max(0, parts.length - 1), w = Math.max(BIG.w, row)
    // The head stands over the middle of its people, not of the space they take.
    let at = (w - row) / 2; const lefts = parts.map((part) => { const left = at; at += part.w + ACROSS; return left }), first = parts[0], last = parts.at(-1), mids = first && last ? [lefts[0]! + (first === cards ? first.w / 2 + TRUNK / 2 : first.at), lefts.at(-1)! + (last === cards ? last.w / 2 + TRUNK / 2 : last.at)] : [w / 2], centre = Math.min(w - BIG.w / 2, Math.max(BIG.w / 2, (mids[0]! + mids.at(-1)!) / 2))
    return { w, h: BIG.h + (parts.length ? DROP + Math.max(...parts.map((part) => part.h)) : 0), at: centre, put(x, y) {
      put(one, x + centre - BIG.w / 2, y, true, level)
      const from = { x: x + centre, y: y + BIG.h + 2 }, down = y + BIG.h + DROP, mid = down - DROP / 2 + 2
      Object.assign(join, { ...from, mid })
      parts.forEach((part, n) => { part.put(x + lefts[n]!, down); if (n < trees.length) threads.push({ id: wide[n]!.id, team: wide[n]!.team, d: elbow(from.x, from.y, x + lefts[n]! + part.at, down - 4, mid) }) })
    } }
  }
  let x = 0, h = 0
  // Somebody who leads nobody, or is folded, is a card also at the very top.
  for (const top of tops) { const part = open.has(top.id) || !counts.get(top.id) ? tree(top, 1) : stack([top], 1); part.put(x, 0); x += part.w + ACROSS * 2; h = Math.max(h, part.h) }
  if (loose.length) { const part = stack(loose, 1), y = 40; part.put(x, y); const at = { x: x + TRUNK, y: 0, many: loose.length }; x += part.w + ACROSS * 2; return { spots, threads, w: x - ACROSS * 2, h: Math.max(h, part.h + y), loose: at } }
  return { spots, threads, w: Math.max(0, x - ACROSS * 2), h }
}

export type Way = 'up' | 'down' | 'left' | 'right'
/** Where an arrow key goes: to the boss, to the first of their people, to whoever stands beside. Nothing when there is nobody. */
export function step(people: Person[], from: string, way: Way): string | undefined {
  const { boss, under } = lineOf(people), up = boss.get(from)
  if (way === 'up') return up
  if (way === 'down') return under.get(from)?.[0]?.id
  const { tops, loose } = topsOf(people), beside = up ? under.get(up)! : [...tops, ...loose], at = beside.findIndex((one) => one.id === from)
  return beside[at + (way === 'left' ? -1 : 1)]?.id
}
/** The view in which all of it can be seen, or as near as can still be read. */
export interface View { x: number; y: number; k: number }
export const NEAR = 1.6, FAR = .16
export const fit = (of: { w: number; h: number }, into: { w: number; h: number }, pad = 26): View => { const top = pad + 24, k = Math.max(FAR, Math.min(1.12, (into.w - pad * 2) / Math.max(1, of.w), (into.h - top - pad) / Math.max(1, of.h))); return { k, x: (into.w - of.w * k) / 2, y: Math.max(top, Math.min((into.h - of.h * k) / 2, top + 24)) } }
export const zoomAt = (view: View, k: number, x: number, y: number): View => { const next = Math.min(NEAR, Math.max(FAR, k)), by = next / view.k; return { k: next, x: x - (x - view.x) * by, y: y - (y - view.y) * by } }
/** One spot in the middle, near enough to read. */
export const over = (spot: Spot, into: { w: number; h: number }, k: number): View => { const near = Math.max(k, .85); return { k: near, x: into.w / 2 - (spot.x + spot.w / 2) * near, y: into.h * .42 - (spot.y + spot.h / 2) * near } }
