// origin: siso build. Who is here at this moment: where each person and each agent is, what of it they are on, and what they wrote
// just now. Nothing of it is kept. It comes from the server (server/air.ts), or from whoever plays the company (live/pretend.ts).
import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type RefObject } from 'react'
import { useAll, useBox, type Box } from '../base/box.ts'
import { same as alike } from '../base/merge.ts'
import type { TeaView, Air, Change, InCall, Kind, Person, Place, Row, Spot } from '../base/model.ts'

/** What somebody else wrote a moment ago, and its turn among what came with it: a row lights up after the one above it. */
export interface Glow { who: string; turn: number; made: boolean; until: number }
/** How long it shows, how long one line waits for the one before, and the longest any of them waits. */
const SHOWS = 3_200, APART = 70, LAST = 2_400
/** Not oftener than this does a page say where it is. */
const EVERY = 160
/** A page nobody has touched for so long is nobody looking: the phone is told then. */
const LEFT = 4 * 60_000, HANDS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'] as const

const OF: Record<string, Kind[]> = { docs: ['doc'], tables: ['table'], talk: ['room'], boards: ['board'], people: ['person'], agents: ['deed', 'job', 'person'], files: ['folder', 'file'], checks: ['list'], inbox: ['thread'], money: ['bill'], calendar: ['day'], screens: ['screen'] }
/** What an address opens: a row for what it is in, so whoever looks at the table sees who is reading one of its rows. */
export function thingAt(box: Pick<Box, 'one' | 'all'>, path: string[]): Pick<Place, 'of' | 'item' | 'on'> {
  const [module = '', id, how, row] = path
  if (module === 'numbers') {
    if (id === 'card' || id === 'goal') return box.one(id, how) ? { of: id, item: how! } : {}
    const panel = !id || id === 'board' ? (box.one('panel', how) ?? [...box.all('panel')].sort((a, z) => a.order - z.order || a.id.localeCompare(z.id))[0]) : undefined
    return panel ? { of: 'panel', item: panel.id } : {}
  }
  const of = (OF[module] ?? []).find((one) => box.one(one, id))
  return of ? { of, item: id!, ...(how === 'row' && row ? { on: `${row}/` } : {}) } : {}
}
const same = (a: Place, b: Place) => a.path === b.path && a.of === b.of && a.item === b.item && a.on === b.on && a.does === b.does && alike(a.call, b.call)
/** The two of them look at the same thing. */
export const together = (a: Pick<Place, 'path' | 'of' | 'item'>, b: Pick<Place, 'path' | 'of' | 'item'>) => !!a.path && (a.of && a.item ? a.of === b.of && a.item === b.item : a.path === b.path)

/** Somebody in a call, in one window of theirs. */
export interface Caller { who: string; tab: string; call: InCall }

export class Live {
  spots: readonly Spot[] = []
  tea?: TeaView
  teaPanel?: 'tray' | 'mug'
  showTea(panel?: 'tray' | 'mug') { this.teaPanel = panel; this.tell() }
  get brew() { return this.air?.brew }
  /** Everybody else who is in a call, by window: somebody can talk in one and look around in another. */
  calls: readonly Caller[] = []
  glows: ReadonlyMap<string, Glow> = new Map()
  /** Whose way you go. */
  with: string | null = null
  mine: Place = { path: '' }
  private box: Box
  private air?: Air
  private hears = new Set<() => void>()
  private waits: ReturnType<typeof setTimeout> | undefined
  private fades: ReturnType<typeof setTimeout> | undefined
  private said: Place = { path: '' }
  private went = ''
  constructor(box: Box) {
    this.box = box; box.overhear((step) => { this.light(step) })
    if (box.source.live) this.breathe(box.source.live)
  }
  /** Starts hearing who is here. */
  breathe(air: Air) {
    this.air = air; this.say({})
    air.hear((all) => {
      // Two windows of one person are one person, where they did something last.
      const round = all.find(one => one.who === this.box.me && one.tea)?.tea
      if (!alike(round, this.tea)) {
        if (this.teaPanel === 'tray' && this.tea && (!round || round.ready)) this.teaPanel = undefined
        this.tea = round
      }
      const last = new Map<string, Spot>()
      for (const one of all) if (one.who !== this.box.me && this.box.one('person', one.who) && (last.get(one.who)?.at ?? 0) <= one.at) last.set(one.who, one)
      this.spots = [...last.values()].sort((a, z) => (a.who < z.who ? -1 : 1))
      const calls = all.flatMap(({ who, tab, call }) => (call && who !== this.box.me && this.box.one('person', who) ? [{ who, tab, call }] : [])).sort((a, z) => a.call.at - z.call.at || (a.who < z.who ? -1 : 1))
      if (!alike(calls, this.calls)) this.calls = calls
      if (this.with && !last.has(this.with)) this.with = null
      this.tell(); this.go()
    })
  }
  get on() { return !!this.air }
  get five() { return this.air?.five }
  get between() { return this.air?.between }
  get plays() { return this.air?.plays }
  hear = (run: () => void) => { this.hears.add(run); return () => { this.hears.delete(run) } }
  private tell() { for (const run of this.hears) run() }
  say(part: Partial<Place>) {
    this.mine = { ...this.mine, ...part }
    if (!this.air || this.waits) return
    this.waits = setTimeout(() => { this.waits = undefined; if (!same(this.said, this.mine)) this.air!.say(this.said = this.mine) }, EVERY)
  }
  spotOf = (who: string) => this.spots.find((one) => one.who === who)
  /** Goes where they go, until you go somewhere yourself. */
  follow(who: string | null) { this.with = who; this.tell(); this.go() }
  private go() {
    const path = this.with ? this.spotOf(this.with)?.path : undefined
    if (path && location.hash !== `#/${path}`) location.hash = this.went = `#/${path}`
  }
  /** The address changed: if that was not us, you go your own way again. */
  moved() { if (this.with && location.hash !== this.went && location.hash !== `#/${this.spotOf(this.with)?.path ?? ''}`) { this.with = null; this.tell() } }
  /** Lights up what others did: under the thing itself, and for a row under each of its fields. */
  private light(step: Change[]) {
    const now = Date.now(), next = new Map([...this.glows].filter(([, one]) => one.until > now)), turns = new Map<string, number>()
    for (const { of, item, was, now: is, by } of step) {
      if ((by === this.box.me && !this.box.still) || !is || !['row', 'doc', 'table', 'day', 'board', 'file', 'job', 'bill', 'list', 'card'].includes(of)) continue
      const key = `${of}/${item}`, turn = turns.get(key) ?? turns.size
      turns.set(key, turn)
      const one: Glow = { who: by, turn: Math.min(turn, LAST / APART), made: !was, until: now + SHOWS + Math.min(turn * APART, LAST) }
      next.set(key, one)
      if (of === 'row') { const { values = {} } = is as Partial<Row>, before = (was as Partial<Row> | null)?.values ?? {}; for (const field of new Set([...Object.keys(values), ...Object.keys(before)])) if (!alike(values[field], before[field])) next.set(`${key}/${field}`, one) }
    }
    if (!turns.size) return
    this.glows = next; this.tell(); this.fade()
  }
  private fade() {
    clearTimeout(this.fades)
    if (this.glows.size) this.fades = setTimeout(() => { const now = Date.now(); this.glows = new Map([...this.glows].filter(([, one]) => one.until > now)); this.tell(); this.fade() }, SHOWS / 2)
  }
}
const all = new WeakMap<Box, Live>()
export function liveOf(box: Box): Live { let one = all.get(box); if (!one) all.set(box, one = new Live(box)); return one }

export const useLive = () => liveOf(useBox())
export const useTea = () => { const live = useLive(); return useSyncExternalStore(live.hear, () => live.tea) }
export function useSpots(): readonly Spot[] { const live = useLive(); return useSyncExternalStore(live.hear, () => live.spots) }
export function useGlows(): ReadonlyMap<string, Glow> { const live = useLive(); return useSyncExternalStore(live.hear, () => live.glows) }
export function useWith(): string | null { const live = useLive(); return useSyncExternalStore(live.hear, () => live.with) }
/** Who else talks, in every room you may hear, whoever came first first. */
export function useCalls(): readonly Caller[] { const live = useLive(); return useSyncExternalStore(live.hear, () => live.calls) }
/** Who else looks at this. */
export const useBeside = (of: Kind, item: string) => useSpots().filter((one) => one.of === of && one.item === item)

/** Everybody has a colour of their own, as far from the others' as it goes. The same one on every page and in every window. */
export const huesOf = (people: readonly Person[]) => new Map([...people].sort((a, z) => (a.id < z.id ? -1 : 1)).map((one, n) => [one.id, Math.round((20 + n * 137.508) % 360)]))
export function useHues() { const all = useAll('person'); return useMemo(() => huesOf(all), [all]) }

/** Says where this window is, for as long as somebody looks at it. */
export function usePlace(path: string[]) {
  const live = useLive(), box = useBox(), key = path.join('/')
  useEffect(() => {
    let left = false, wait: ReturnType<typeof setTimeout> | undefined
    const say = () => { live.say(document.hidden || left ? { path: '', of: undefined, item: undefined, on: undefined, does: undefined } : { path: key, of: undefined, item: undefined, on: undefined, does: undefined, ...thingAt(box, path) }) }
    const touched = () => { clearTimeout(wait); wait = setTimeout(() => { left = true; say() }, LEFT); if (left) { left = false; say() } }
    say(); live.moved(); touched()
    document.addEventListener('visibilitychange', say)
    for (const one of HANDS) addEventListener(one, touched, { passive: true })
    return () => { clearTimeout(wait); document.removeEventListener('visibilitychange', say); for (const one of HANDS) removeEventListener(one, touched) }
  // `key` is the path itself: the list is another one each time.
  }, [live, box, key])
}
/** Says what of the open thing you are on. */
export function useOn(on: string | undefined, does?: 'writes', off?: boolean) {
  const live = useLive()
  useEffect(() => { if (off || !on) return; live.say({ on, does }); return () => { live.say({ on: undefined, does: undefined }) } }, [live, on, does, off])
}
/** What of this table whoever you go along with is on. */
export function useWithOn(item: string): string | undefined { const who = useWith(), spot = useSpots().find((one) => one.who === who); return spot?.item === item ? spot.on : undefined }
/** Runs when whoever you go along with comes to something else. */
export function useGoWith(at: string | undefined, run: (at: string) => void) {
  const who = useWith()
  useEffect(() => { if (who && at) run(at) }, [who, at])
}
/** You write here: said while the words change, and a little after. */
export function useWrites(on: string, words: string) {
  const live = useLive(), [first] = useState(words)
  useEffect(() => {
    if (!words || words === first) return
    live.say({ on, does: 'writes' })
    const stop = setTimeout(() => { live.say({ on: undefined, does: undefined }) }, 4_000)
    return () => { clearTimeout(stop); live.say({ on: undefined, does: undefined }) }
  }, [live, on, words, first])
}
export interface Caret { who: string; does: boolean; x: number; y: number; tall: number }
/** Where in a page the others' cursors stand, measured from `from`: "block/letters" becomes a place on the screen. */
export function useCarets(from: RefObject<HTMLElement | null>, of: Kind, item: string): Caret[] {
  const spots = useBeside(of, item), box = useBox(), [carets, set] = useState<Caret[]>([]), key = spots.map((one) => `${one.who} ${one.on} ${one.does}`).join()
  useLayoutEffect(() => {
    const root = from.current?.parentElement
    if (!root) return
    const measure = () => {
      const zero = from.current?.getBoundingClientRect()
      if (!zero) return
      const next = spots.flatMap((one): Caret[] => {
        const cut = one.on?.lastIndexOf('/') ?? -1, block = cut < 0 ? null : root.querySelector(`[data-id="${CSS.escape(one.on!.slice(0, cut))}"] .bn-inline-content`)
        const at = block && rectAt(block, Number(one.on!.slice(cut + 1)))
        return at ? [{ who: one.who, does: one.does === 'writes', x: Math.round(at.x - zero.x), y: Math.round(at.y - zero.y), tall: Math.round(at.tall) }] : []
      })
      set((was) => (alike(was, next) ? was : next))
    }
    measure()
    const watch = new ResizeObserver(measure), off = box.subscribe(() => { requestAnimationFrame(measure) }), soon = setTimeout(measure, 400)
    watch.observe(root)
    return () => { watch.disconnect(); off(); clearTimeout(soon) }
  // `key` says all of `spots` that is read here.
  }, [from, box, key])
  return carets
}
/** The place after so many letters of a block. */
function rectAt(block: Element, letters: number): { x: number; y: number; tall: number } | null {
  const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  let left = letters, last: Text | null = null
  while (walk.nextNode()) { last = walk.currentNode as Text; if (left <= last.length) break; left -= last.length }
  const whole = block.getBoundingClientRect()
  if (!last?.length) return whole.height ? { x: whole.x, y: whole.y, tall: Math.min(whole.height, 28) } : null
  const range = document.createRange(), at = Math.min(left, last.length)
  range.setStart(last, Math.max(0, at - 1)); range.setEnd(last, at)
  const rects = range.getClientRects(), one = rects[rects.length - 1]
  return one ? { x: at ? one.right : one.left, y: one.y, tall: one.height } : null
}
/** Signed out while the page is open (`again.tsx`). */
export function useOut(): boolean { const { source: { out } } = useBox(); return useSyncExternalStore(out?.hear ?? NEVER, () => !!out?.now()) }
const NEVER = () => () => {}
/** Signed in by another tab in the meantime: found out as soon as somebody looks here again. */
export function useLookAgain(look: () => void) {
  useEffect(() => { const seen = () => { if (!document.hidden) look() }; window.addEventListener('focus', seen); document.addEventListener('visibilitychange', seen); return () => { window.removeEventListener('focus', seen); document.removeEventListener('visibilitychange', seen) } })
}
