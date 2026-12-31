// origin: siso build. The moment: a logo is let go of on the page, it is read, and one wave of light runs out from it over the whole
// app, which wears its colours from there on. It is only tried on (base/trying.ts): the logo and its colours stand on this screen alone,
// on every page of it, until somebody keeps them or takes them off.
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { colourOf, lookFor, wearLook, type Logo } from '@siso-blocks/bos'
import { wave, type WaveOf } from '@siso-blocks/bos/moments'
import type { Box } from '../base/box.ts'
import { dressed, triedOn, tryOn, type Tried } from '../base/trying.ts'
import { takeLogo } from '../settings/index.ts'
import { appearance } from '../yours/index.ts'
import { wearsOf } from './colours.ts'

type Spot = WaveOf['from']
export type Stage =
  | { is: 'still' }
  /** Somebody holds a picture over the page. */
  | { is: 'over' }
  | { is: 'reading'; at: Spot; url: string }
  /** Something is tried on: a logo they gave, or parts picked in the studio, and then there may be no logo in it. */
  | { is: 'tried'; logo?: Logo; colours: string[]; look: string }
let now: Stage = { is: 'still' }
const ears = new Set<() => void>()
const set = (next: Stage) => { now = next; for (const ear of [...ears]) ear() }
export const useStage = (): Stage => useSyncExternalStore((ear) => { ears.add(ear); return () => { ears.delete(ear) } }, () => now)
export const stage = () => now
/** A picture comes over the page, or leaves it again. */
export const hold = (over: boolean) => { if (over ? now.is === 'still' || now.is === 'tried' : now.is === 'over') set(over ? { is: 'over' } : before()) }
let tried: Extract<Stage, { is: 'tried' }> | null = null
/** What is on so far, and each step to it. What is merely rested on in the studio lies over this and is never kept. */
let worn: Tried | null = null
let steps: { worn: Tried | null; tried: Extract<Stage, { is: 'tried' }> | null }[] = []
const stepOn = () => { steps = [...steps, { worn, tried }].slice(-30) }
const before = (): Stage => tried ?? { is: 'still' }

/** The page in the look of the house as it stands here, with what is tried on over it. What the browser itself shows (its tab, the
 *  icon of the app) waits until it is kept. */
export function wearHere(box: Box): void {
  const on = triedOn(box), house = dressed(box.one('house', 'house')!, on), { spacing } = appearance(box)
  wearLook(lookFor(house.look) ?? 'harbour', house.letters, { ...house, spacing: on?.spacing ?? spacing })
  document.documentElement.dataset.icons = house.icons ?? 'tone'
}
/** The logo in the frame: where the light goes home to, and where a dropped one flies to. */
export const markInFrame = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('.bos-logo')].filter((one) => !one.closest('[data-dress]') && one.checkVisibility?.() !== false).map((one) => ({ one, box: one.getBoundingClientRect() })).filter(({ box }) => box.width > 4 && box.top < 130 && box.left < innerWidth / 2).sort((a, z) => a.box.top - z.box.top || a.box.left - z.box.left)[0]?.one
const middleOf = (one: Element | undefined): Spot | undefined => { const at = one?.getBoundingClientRect(); return at && { x: at.left + at.width / 2, y: at.top + at.height / 2 } }

/** Tries a look on, seen to run out from `how.from`. */
function put(box: Box, part: Tried, next: Stage, how: Omit<WaveOf, 'tint'>) {
  worn = part
  return wave(() => { flushSync(() => { tryOn(box, part); set(next) }); wearHere(box) }, { ...how, tint: colourOf(part.look ?? box.one('house', 'house')!.look) })
}
const pause = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms) })
/** A logo is given at this place. False when there is none in it. `tile`: the picture where it lies while it is read, which then flies to the frame. */
export async function giveLogo(box: Box, file: Blob, at: Spot, tile?: () => HTMLElement | null): Promise<boolean> {
  if (now.is === 'reading') return true
  const url = URL.createObjectURL(file); set({ is: 'reading', at, url })
  // It is let down first: read in less than that, it would be gone before anybody saw it lie there.
  const [got] = await Promise.all([takeLogo(file).catch(() => null), pause(340)])
  if (!got) { URL.revokeObjectURL(url); set(before()); return false }
  const wears = wearsOf(got.colours), from = tile?.()
  stepOn()
  tried = { is: 'tried', logo: got.logo, colours: got.colours, look: wears.look }
  await put(box, { ...worn, logo: got.logo, ...wears }, tried, { from: at, ...(from ? { carry: { from, to: markInFrame } } : {}) })
  URL.revokeObjectURL(url)
  return true
}
/** Another colour of the same logo. */
export function takeColour(box: Box, hex: string, from: Spot) {
  if (!tried) return
  stepOn(); const wears = wearsOf(tried.colours, hex); tried = { ...tried, look: wears.look }
  return put(box, { ...worn, ...wears }, tried, { from })
}
/** A part of the look while somebody rests on it in the studio; null when they go on. The page shows it at once, and nothing is picked. */
export function show(box: Box, part: Tried | null): void { tryOn(box, part || worn ? { ...worn, ...part } : null); wearHere(box) }
/** A part of the look is picked, beside what is on already. What the page shows by then needs no light; what comes new, as from a finger, runs out from there. */
export function pick(box: Box, part: Tried, from: Spot): Promise<void> | undefined {
  const house = box.one('house', 'house')!, shown = triedOn(box) ?? {}, names = Object.keys(part) as (keyof Tried)[]
  if (names.every((name) => (worn && name in worn ? worn : house)[name] === part[name])) return
  stepOn(); tried = { is: 'tried', colours: [], ...tried, look: part.look ?? tried?.look ?? house.look }
  const next = { ...worn, ...part }
  if (names.some((name) => WIDE.has(name) && !(name in shown && shown[name] === part[name]))) return put(box, next, tried, { from })
  worn = next; flushSync(() => { tryOn(box, next); set(tried!) }); wearHere(box)
}
/** What changes the whole page. A corner or the air between rows just changes where it is. */
const WIDE = new Set<keyof Tried>(['look', 'frame', 'logo'])
/** One pick back. False when there is none. */
export function pickBack(box: Box): boolean {
  const last = steps.at(-1); if (!last) return false
  steps = steps.slice(0, -1); worn = last.worn; tried = last.tried
  flushSync(() => { tryOn(box, worn); set(before()) }); wearHere(box)
  return true
}
/** Everything as it was: the light runs back into the logo it came from. */
export function takeOff(box: Box) {
  const look = worn?.look; tried = null; worn = null; steps = []
  return wave(() => { flushSync(() => { tryOn(box, null); set({ is: 'still' }) }); wearHere(box) }, { way: 'back', from: middleOf(markInFrame()) ?? { x: 60, y: 30 }, ...(look ? { tint: colourOf(look) } : {}) })
}
/** Kept: the house has it now, for everybody, in one step that can be taken back. How close rows stand is each person's own, once
 *  they have said so: then theirs is said anew. */
export function keep(box: Box): void {
  const part = worn; tried = null; worn = null; steps = []; if (!part) return set({ is: 'still' })
  const { spacing } = part, { me } = box.one('house', 'house')!, who = box.one('person', me), mine = who?.personal, boss = who?.access === 'owner'
  flushSync(() => {
    box.together(() => { if (boss) box.patch('house', 'house', part); if (spacing && (!boss || mine?.['app.spacing'])) box.patch('person', me, { personal: { ...mine, 'app.spacing': { v: 1, value: spacing } } }) })
    tryOn(box, null); set({ is: 'still' })
  }); wearHere(box)
}
/** A step taken back, seen as it goes. */
export const undoSeen = (box: Box) => wave(() => { flushSync(() => { box.undo() }) }, { way: 'back', from: middleOf(markInFrame()) ?? { x: 60, y: 30 } })
/** Asks this device for a picture. On a phone that is the way in. */
export function chooseLogo(box: Box, at: Spot, tile: () => HTMLElement | null, bad: () => void): void {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,.svg' })
  input.onchange = () => { const file = input.files?.[0]; if (file) void giveLogo(box, file, at, tile).then((good) => { if (!good) bad() }) }
  input.click()
}
