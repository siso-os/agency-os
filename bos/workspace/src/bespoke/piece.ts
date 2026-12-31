// origin: siso build. Something made to order, from the wish to the hand-over: which step comes next and why one cannot be taken yet, who may let one past
// the money, and what may be written down at all. What it costs and what is paid of it is read off its order every time and kept nowhere here. Pure: the
// server, a page and an agent ask the same.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Commission, type CommissionMark, type CommissionState, type CommissionStep, type CommissionTry, type Order, type OrderState, type Person } from '../base/model.ts'
import { bring } from '../order-rules/acts.ts'
import { newOrder } from '../order-rules/new.ts'
import { nextNumber, type Stop } from '../order-rules/order.ts'
import { potFor, tillOf, type Pot } from '../order-rules/pay.ts'
import { newKey } from '../doors/keys.ts'
import { isOwner, manages, type World } from '../base/line.ts'
import { depositLeft } from '../trade/parts.ts'
import { partOfCents } from './price.ts'

export type PieceStop = 'gone' | 'road' | 'why' | 'lead' | 'price' | 'unknown' | 'first' | 'rest' | 'version' | 'yes' | 'closed' | 'words' | 'shut' | 'order'
export const STATES: CommissionState[] = ['asked', 'agreed', 'making', 'check', 'ready', 'over', 'off']
/** Those that stand on the board; the others are finished and leave it by themselves. */
export const ON_BOARD: CommissionState[] = ['asked', 'agreed', 'making', 'check', 'ready']
const NEXT: Record<CommissionState, CommissionState[]> = { asked: ['agreed', 'off'], agreed: ['making', 'off'], making: ['check', 'off'], check: ['ready', 'making', 'off'], ready: ['over', 'making', 'off'], over: [], off: [] }
export const goesTo = (one: Pick<Commission, 'state'>) => NEXT[one.state]
export const isOpen = (one: Pick<Commission, 'state'>) => one.state !== 'over' && one.state !== 'off'
/** Somebody has it in hand, or will: it counts towards what a maker can finish that day. */
export const isWork = (one: Pick<Commission, 'state'>) => one.state === 'agreed' || one.state === 'making' || one.state === 'check'
export const lastTry = (one: Pick<Commission, 'tries'>): CommissionTry | undefined => one.tries.at(-1)
export const newestFirst = (one: Pick<Commission, 'tries'>) => [...one.tries].reverse()

// ---- money

/** What is known of the money. `free`: nothing is asked. No order yet, or one this person cannot see: that is said, and is never taken for paid. */
export type Money = { is: 'free' } | { is: 'none' } | { is: 'unknown' } | { is: 'off' } | { is: 'known'; pot: Pot; worth: number; paid: number; owes: number; /** Still to come before anybody begins. */ first: number }
export function moneyOf(world: Pick<World, 'all' | 'one'>, one: Pick<Commission, 'order' | 'free'>, till?: ReturnType<typeof tillOf>): Money {
  if (!one.order) return one.free ? { is: 'free' } : { is: 'none' }
  const order = world.one('order', one.order); if (!order) return { is: 'unknown' }
  if (order.state === 'cancelled') return { is: 'off' }
  const pot = (till ?? tillOf(world)).order(order); return { is: 'known', pot, worth: pot.worth, paid: pot.paid, owes: pot.owes, first: Math.min(pot.owes, depositLeft(order, pot.paid)) }
}
/** Whoever may let one go on without the money: an owner, or somebody whom others answer to. Never an agent. */
export const leads = (world: World, me: Person | undefined): boolean => !!me && !me.agent && !me.left && (isOwner(me) || manages(world, me.id))

// ---- the way it goes

export interface Going { why?: string; /** Says so although the money is not here. */ past?: boolean }
/** Why it cannot go there now. */
export function mayStep(world: World, one: Commission, to: CommissionState, { why, past }: Going, me: Person | undefined): PieceStop | undefined {
  const said = !!why?.trim(); if (!NEXT[one.state].includes(to)) return 'road'
  if (to === 'off') return said ? undefined : 'why'
  if (to === 'agreed') return one.order || one.free ? undefined : 'price'
  if (to === 'making' && one.state !== 'agreed') return said ? undefined : 'why'
  if (to === 'check') return one.tries.length ? undefined : 'version'
  if (to === 'ready') return lastTry(one)?.said?.yes ? undefined : one.tries.length ? 'yes' : 'version'
  const money = moneyOf(world, one); if (money.is === 'off') return 'order'
  if (money.is === 'none') return 'price'
  const short = money.is === 'unknown' || (money.is === 'known' && (to === 'making' ? money.first : money.owes) > 0); if (!short) return
  if (past) return leads(world, me) ? (said ? undefined : 'why') : 'lead'
  return money.is === 'unknown' ? 'unknown' : to === 'making' ? 'first' : 'rest'
}
/** What the one filled button does now, read off what is there. */
export type Does = 'agree' | 'pay' | 'start' | 'show' | 'hear' | 'ready' | 'over'
export function nextOf(world: World, one: Commission): Does | undefined {
  const money = moneyOf(world, one)
  if (one.state === 'asked') return 'agree'
  if (one.state === 'agreed') return money.is === 'known' && money.first ? 'pay' : 'start'
  if (one.state === 'making') return 'show'
  if (one.state === 'check') return lastTry(one)?.said?.yes ? 'ready' : 'hear'
  if (one.state === 'ready') return money.is === 'known' && money.owes ? 'pay' : 'over'
}
const stepTo = (to: CommissionState, by: string, at: number, more: Partial<CommissionStep> = {}): CommissionStep => ({ id: newId(), to, by, at, ...more })

export interface Wish { who: string; row?: string; phone?: string; email?: string; thread?: string; title: string; words: string; exact?: string; avoid?: string; pics?: string[]; sort?: string; size?: string; fast?: boolean; wants?: string; maker?: string; whose?: string }
const kept = <T extends object>(some: T): T => Object.fromEntries(Object.entries(some).filter(([, one]) => one !== undefined && one !== '' && one !== false && !(Array.isArray(one) && !one.length))) as T
export function newPiece(box: Box, { who, title, words, exact, fast, avoid, ...rest }: Wish, now = Date.now(), by = box.me): Commission {
  return { ...kept({ ...rest, exact: exact?.trim(), avoid: avoid?.trim() }), ...(fast ? { fast: true as const } : {}), id: newId(), number: nextNumber(box.all('commission')), who: who.trim(), title: title.trim(), words: words.trim(), state: 'asked', steps: [stepTo('asked', by, now)], tries: [], marks: [], key: newKey(), by, at: now }
}
export function open(box: Box, wish: Wish): PieceStop | Commission { const one = newPiece(box, wish); return one.who && one.title && one.words ? box.put('commission', one) : 'words' }

export interface Terms { /** The whole price, tax included, in cents; nothing is asked at 0. */ cents: number; /** So much of it before anybody begins, in percent. */ first: number; day?: string; maker?: string }
/** The order a yes makes: one line, the price, and the part that is paid before we begin. */
export function orderFor(box: Box, one: Commission, { cents, first, day }: Terms, now = Date.now()): Order {
  const order = newOrder(box, { who: one.who, ...(one.row ? { row: one.row } : {}), lines: [{ id: newId(), words: one.title, count: 1, price: cents, tax: box.one('house', 'house')?.till?.tax ?? '0' }], currency: box.one('house', 'house')!.currency, state: 'confirmed', by: box.me, at: now, ...(day ? { day } : {}), note: one.number, steps: [{ id: newId(), to: 'confirmed', by: box.me, at: now }] }), part = partOfCents(cents, first)
  return { ...order, taxIn: true, ...(one.whose ? { whose: one.whose } : {}), ...(part ? { deposit: part } : {}) }
}
/** Price, part ahead, day and maker, said to them. From here on it is owed. */
export function agree(box: Box, id: string, terms: Terms): PieceStop | undefined {
  const one = box.one('commission', id); if (!one) return 'gone'
  if (one.state !== 'asked') return 'road'
  if (!Number.isSafeInteger(terms.cents) || terms.cents < 0 || !(terms.first >= 0 && terms.first <= 100)) return 'price'
  box.together(() => {
    const now = Date.now(), order = terms.cents ? orderFor(box, one, terms, now) : undefined; if (order) box.put('order', order)
    box.patch('commission', id, { ...kept({ day: terms.day, maker: terms.maker }), ...(order ? { order: order.id } : { free: true as const }), state: 'agreed', steps: [...one.steps, stepTo('agreed', box.me, now)] })
  })
}
/** One step on. The order goes along: ready with it, handed over with it, called off with it. */
export function step(box: Box, id: string, to: CommissionState, going: Going = {}): PieceStop | Stop | undefined {
  const one = box.one('commission', id); if (!one) return 'gone'
  const stop = mayStep(box, one, to, going, box.one('person', box.me)); if (stop) return stop
  const money = moneyOf(box, one), late = money.is === 'known' && (to === 'making' ? money.first > 0 : to === 'over' && money.owes > 0), order = box.one('order', one.order), follows = to === 'off' ? 'cancelled' : to === 'ready' || to === 'over' ? to : undefined
  let no: Stop | undefined
  box.together(() => {
    if (order && follows && order.state !== follows && order.state !== 'over' && order.state !== 'cancelled') for (const next of follows === 'over' && order.state === 'confirmed' ? (['ready', 'over'] as const) : [follows as OrderState]) no ??= bring(box, order.id, next, going.why)
    if (no) return
    box.patch('commission', id, { state: to, steps: [...one.steps, stepTo(to, box.me, Date.now(), { ...(going.why?.trim() ? { why: going.why.trim() } : {}), ...(late && going.past ? { past: to === 'making' ? 'first' as const : 'rest' as const } : {}) })] })
  })
  return no
}
/** A new version of it is put up, and goes to them to look at. */
export function show(box: Box, id: string, made: { file: string; film?: boolean; words?: string }): PieceStop | undefined {
  const one = box.one('commission', id); if (!one) return 'gone'
  if (one.state !== 'making' && one.state !== 'check') return 'road'
  const now = Date.now(), next: CommissionTry = { id: newId(), file: made.file, ...(made.film ? { film: true } : {}), ...(made.words?.trim() ? { words: made.words.trim() } : {}), by: box.me, at: now }
  box.patch('commission', id, { tries: [...one.tries, next], ...(one.state === 'making' ? { state: 'check' as const, steps: [...one.steps, stepTo('check', box.me, now)] } : {}) })
}
/** What a yes or a no makes of it: a yes makes it ready, a no sends it back with what is to change. `by` is empty on their own page. */
export function heard(one: Commission, yes: boolean, why: string | undefined, by: string, now: number): Pick<Commission, 'tries' | 'state' | 'steps'> {
  const said = { yes, by, at: now, ...(why?.trim() ? { why: why.trim() } : {}) }, to = yes ? 'ready' as const : 'making' as const
  return { tries: one.tries.map((each, n) => (n === one.tries.length - 1 ? { ...each, said } : each)), state: to, steps: [...one.steps, stepTo(to, by, now, said.why ? { why: said.why } : {})] }
}
export const maySay = (one: Commission): PieceStop | undefined => (one.state !== 'check' ? 'road' : !one.tries.length ? 'version' : lastTry(one)!.said ? 'closed' : undefined)
/** Their answer, written down by whoever heard it. */
export function answered(box: Box, id: string, yes: boolean, why?: string): PieceStop | Stop | undefined {
  const one = box.one('commission', id), stop = one ? maySay(one) ?? (yes || why?.trim() ? undefined : 'why') : 'gone'; if (!one || stop) return stop
  let no: Stop | undefined
  box.together(() => { const order = box.one('order', one.order); if (yes && order?.state === 'confirmed') no = bring(box, order.id, 'ready'); if (!no) box.patch('commission', id, heard(one, yes, why, box.me, Date.now())) })
  return no
}

// ---- marks

/** "0:12" and "1:02:30" in words: which second of the film is meant. */
const AT = /(?<![\d:])(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)(?![\d:])/
export function secondIn(words: string): number | undefined { const found = AT.exec(words); return found ? Number(found[1] ?? 0) * 3600 + Number(found[2]) * 60 + Number(found[3]) : undefined }
export const clockOf = (sec: number) => { const all = Math.max(0, Math.floor(sec)), h = Math.floor(all / 3600), m = Math.floor(all / 60) % 60, s = String(all % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}` }
/** What somebody wrote about a film, line by line: each line with a time in it is a mark at that time. */
export function marksIn(words: string, on: CommissionTry, by: string, at: number): CommissionMark[] {
  if (!on.film) return []
  return words.split(/\n+/).flatMap((line) => { const sec = secondIn(line), rest = line.replace(AT, '').replace(/^[\s,.:;–-]+/, '').trim(); return sec === undefined || !rest ? [] : [{ id: newId(), try: on.id, sec, words: rest.slice(0, 400), by, at }] }).slice(0, 30)
}
export function mark(box: Box, id: string, on: { try: string; x?: number; y?: number; sec?: number }, words: string): PieceStop | undefined {
  const one = box.one('commission', id); if (!one?.tries.some((each) => each.id === on.try)) return 'gone'
  if (!isOpen(one)) return 'closed'
  if (!words.trim()) return 'words'
  box.patch('commission', id, { marks: [...one.marks, { id: newId(), ...on, words: words.trim().slice(0, 400), by: box.me, at: Date.now() }] })
}
export function markDone(box: Box, id: string, which: string): void { const one = box.one('commission', id); if (one && isOpen(one)) box.patch('commission', id, { marks: one.marks.map((each) => (each.id === which && !each.done ? { ...each, done: { by: box.me, at: Date.now() } } : each)) }) }
/** What is still to change on the piece, whichever version it was said of. */
export const toChange = (one: Pick<Commission, 'marks'>) => one.marks.filter((each) => !each.done)

// ---- what may be written

const FIXED = ['number', 'key', 'web', 'by', 'at'] as const, WISH = ['who', 'row', 'title', 'words', 'exact', 'avoid', 'pics', 'sort', 'size', 'fast'] as const
const grows = <T,>(was: readonly T[], now: readonly T[], alike: (a: T, z: T) => boolean) => now.length >= was.length && was.every((one, n) => alike(one, now[n]!))
/** Why one may not turn from the one into the other: every entry in the name of whoever wrote it, one step after another, and what was said stays said. */
export function wrongCommission(world: World, was: Commission | null, now: Commission | null, me: Person): 'fixed' | 'name' | 'step' | undefined {
  if (!now) return was && was.by === me.id && !was.web && was.steps.length === 1 && !was.tries.length && !was.order && Date.now() - was.at < 3_600_000 ? undefined : 'fixed'
  const had = was?.steps ?? [], added = now.steps.slice(had.length)
  if (!grows(had, now.steps, same)) return 'fixed'
  if (added.some((one) => one.by !== me.id) || (!was && now.by !== me.id)) return 'name'
  if (!was) { if (now.web || now.tries.length || now.marks.length || added[0]?.to !== 'asked' || !now.who.trim() || !now.title.trim() || !now.words.trim()) return 'fixed' }
  else {
    if (FIXED.some((key) => !same(was[key], now[key]))) return 'fixed'
    if (!isOpen(was)) return same(was, now) ? undefined : 'fixed'
    // What was agreed is not written over: a wish that changes afterwards is said in the talk under it.
    if (was.state !== 'asked' && (WISH.some((key) => !same(was[key], now[key])) || was.order !== now.order || was.free !== now.free)) return 'fixed'
    const wrong = wrongTries(was, now, me.id) ?? wrongMarks(was, now, me.id); if (wrong) return wrong
  }
  if (now.order && now.free) return 'fixed'
  let state: CommissionState | undefined = was?.state
  for (const one of added) {
    if (state === undefined ? one.to !== 'asked' : mayStep(world, { ...now, state }, one.to, { why: one.why ?? (state === 'check' && one.to === 'making' ? lastTry(now)?.said?.why : undefined), past: !!one.past }, me)) return 'step'
    state = one.to
  }
  return state === now.state ? undefined : 'step'
}
function wrongTries(was: Commission, now: Commission, me: string): 'fixed' | 'name' | undefined {
  if (!grows(was.tries, now.tries, (a, z) => same({ ...a, said: undefined }, { ...z, said: undefined }) && (!a.said || same(a.said, z.said)))) return 'fixed'
  const added = now.tries.slice(was.tries.length), said = was.tries.filter((one, n) => !one.said && now.tries[n]!.said)
  if (added.some((one) => one.by !== me || one.seen || one.said) || now.tries.some((one, n) => n < was.tries.length && !was.tries[n]!.said && one.said && one.said.by !== me)) return 'name'
  if (added.length > 1 || (added.length && was.state !== 'making' && was.state !== 'check')) return 'fixed'
  return said.length && (said.length > 1 || was.state !== 'check' || said[0]!.id !== lastTry(was)!.id) ? 'fixed' : undefined
}
function wrongMarks(was: Commission, now: Commission, me: string): 'fixed' | 'name' | undefined {
  if (!grows(was.marks, now.marks, (a, z) => same({ ...a, done: undefined }, { ...z, done: undefined }) && (!a.done || same(a.done, z.done)))) return 'fixed'
  return now.marks.some((one, n) => (n >= was.marks.length ? one.by !== me || !!one.done || !now.tries.some((each) => each.id === one.try) : !was.marks[n]!.done && !!one.done && one.done.by !== me)) ? 'name' : undefined
}
/** The pot of an order that something made to order stands on: nobody pays more than it costs. */
export const potOfPiece = (world: Pick<World, 'all' | 'one'>, one: Pick<Commission, 'order'>) => potFor(world, { order: one.order })
