// origin: siso build. The drawer from when it is opened until it is counted: what has to be in it, what a day at the counter came to, and what may
// be written about it. What it should hold is read off the payments that name it, never kept beside them. Pure: the server and a page ask here.
import type { Drawer, DrawerEnd, DrawerMove, House, Order, Payment, PayWay } from '../base/model.ts'
import { dayIn } from '../calendar/times.ts'
import { same } from '../base/merge.ts'
import { isWrittenNumber, readNumber } from '../base/number.ts'
import { returned, sumOf, type Stop } from '../order-rules/order.ts'
import { isOwner, type World } from '../base/line.ts'
import { countNotes } from './cash.ts'
import { inDrawer } from './pay.ts'
import { insteadIn } from '../money/moved.ts'

/** What somebody typed as the cash in a drawer that opens, in cents. A box left empty is an empty till: its button says so. Words are no sum. */
export const floatOf = (typed: string, cents: number): number | undefined => (!typed.trim() ? 0 : !isWrittenNumber(typed.trim()) || (!cents && readNumber(typed) !== 0) ? undefined : cents)

type Here = Pick<World, 'all' | 'one'>
/** Cash that somebody wrote down as moved to an account, or from one (`profit/moves.ts`); then it is less than nothing. It is laid beside a line of the bank like what left a drawer. */
function carried(here: Pick<World, 'all'>): { move: DrawerMove; drawer: Drawer }[] {
  const all = here.all('transfer'), gone = new Set(all.flatMap((one) => one.turns ?? [])), name = here.all('house')[0]?.lang === 'vi' ? 'Tiền mặt' : 'Cash'
  return all.flatMap((one) => { if (one.turns || gone.has(one.id) || (one.from !== 'cash' && one.to !== 'cash')) return []; const at = new Date(`${one.day}T12:00`).getTime(), amount = one.from === 'cash' ? one.cents : -one.cents; return [{ move: { id: one.id, dir: 'out', amount, why: one.why ?? '', to: 'bank', by: one.by, at }, drawer: { id: one.id, till: name, currency: one.currency, by: one.by, at, float: 0, moves: [] } }] })
}
/** Cash that left a drawer for the bank. */
export const toBank = (here: Pick<World, 'all'>): { move: DrawerMove; drawer: Drawer }[] => [...carried(here), ...here.all('drawer').flatMap((drawer) => drawer.moves.flatMap((move) => (move.to === 'bank' ? [{ move, drawer }] : [])))]
export const openAt = (here: Here, till: string): Drawer | undefined => here.all('drawer').find((one) => one.till.trim() === till.trim() && !one.closed)
export const tillsOf = (house: Pick<House, 'till' | 'lang'>): string[] => { const names = house.till?.names?.map((one) => one.trim()).filter(Boolean) ?? []; return names.length ? names : [house.lang === 'vi' ? 'Quầy 1' : 'Till 1'] }
const add = <T,>(list: T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)

export const previousCount = (here: Here, till: string, currency: string) => here.all('drawer').filter(one => one.till.trim() === till.trim() && one.currency === currency && one.closed).sort((a, z) => z.closed!.at - a.closed!.at)[0]?.closed?.count

/** Outside the till there is no drawer ID. Attribute a receipt once, to the cashier's most recently opened drawer at that instant. */
function outsideCash(here: Here, drawer: Drawer, until: number): string[] {
  const zone = here.one('house', 'house')?.zone ?? 'UTC'
  const shifts = here.all('drawer').filter(one => one.by === drawer.by && one.currency === drawer.currency && one.id !== drawer.id)
  const taken = new Set(shifts.flatMap(one => one.closed?.outside ?? []))
  return here.all('payment').filter(one =>
    !one.drawer && !one.offset && one.way === 'cash' && one.currency === drawer.currency && one.by === drawer.by &&
    !!(one.order || (one.bill && here.one('bill', one.bill)?.way === 'in')) && one.at >= drawer.at && one.at <= until &&
    (!one.on || one.on === dayIn(one.at, zone)) && !taken.has(one.id) &&
    !shifts.some(other => !other.closed && other.at <= one.at && (other.at > drawer.at || (other.at === drawer.at && other.id > drawer.id)))
  ).map(one => one.id)
}
function receipts(here: Here, drawer: Drawer) {
  const outside = new Set(drawer.closed ? drawer.closed.outside : outsideCash(here, drawer, Date.now()))
  return here.all('payment').filter(one => one.drawer === drawer.id || outside.has(one.id))
}

export function openingConflict(here: Here, now: Drawer) {
  const held = openAt(here, now.till), house = here.one('house', 'house'), vi = house?.lang === 'vi'
  if (held) {
    const holder = here.one('person', held.by)?.name ?? held.by
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: house?.zone ?? 'UTC', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(held.at)
    return vi ? `${holder} đã mở két lúc ${time}.` : `${holder} opened this drawer at ${time}.`
  }
  const last = previousCount(here, now.till, now.currency)
  if (last !== undefined && last !== now.float) return vi ? 'Hãy đếm lại. Tiền mặt khác với số đếm cuối ca trước.' : 'Count again. The cash differs from the last closing count.'
}

export interface WayDay { way: PayWay; in: number; back: number; many: number }
export interface TillDay {
  payments: Payment[]; ways: WayDay[]; /** What old things they handed in took off their bills. It is in no way of paying: no money came in for it. */ things: number; /** Cash only. */ cashIn: number; cashBack: number; put: number; out: number; expected: number; /** What rounding made of it. */ rounding: number
  sales: Order[]; /** What was sold in it, tax and all, and the tax in that. */ sold: number; tax: number; rates: { rate: string; net: number; tax: number }[]; /** What was given back in it, whenever it was sold. */ back: number; /** Of what was sold in it. */ returned: number
}
export function dayOf(here: Here, drawer: Drawer): TillDay {
  const payments = receipts(here, drawer).sort((a, z) => a.at - z.at), cash = payments.filter((one) => one.way === 'cash'), instead = insteadIn(here), moved = payments.filter((one) => !instead(one))
  const ways = (['cash', 'card', 'transfer', 'other'] as const).flatMap((way): WayDay[] => { const mine = moved.filter((one) => one.way === way), size = (one: Payment) => one.amount + (one.round ?? 0); return mine.length ? [{ way, in: add(mine.filter((one) => one.dir === 'in'), size), back: add(mine.filter((one) => one.dir === 'back'), size), many: mine.filter((one) => one.dir === 'in').length }] : [] })
  const move = (dir: DrawerMove['dir']) => add(drawer.moves.filter((one) => one.dir === dir), (one) => one.amount), put = move('in'), out = move('out'), sales = here.all('order').filter((one) => one.drawer === drawer.id && one.state === 'over').sort((a, z) => a.at - z.at), sums = sales.map(sumOf), rates = new Map<string, { rate: string; net: number; tax: number }>()
  for (const { rates: some } of sums) for (const one of some) { const had = rates.get(one.rate) ?? { rate: one.rate, net: 0, tax: 0 }; rates.set(one.rate, { rate: one.rate, net: had.net + one.net, tax: had.tax + one.tax }) }
  return {
    payments, ways, things: add(payments.filter((one) => instead(one) === 'thing'), (one) => (one.dir === 'in' ? one.amount : -one.amount)), cashIn: add(cash.filter((one) => one.dir === 'in'), inDrawer), cashBack: -add(cash.filter((one) => one.dir === 'back'), inDrawer), put, out, expected: drawer.float + put - out + add(cash, inDrawer), rounding: add(cash, (one) => (one.dir === 'in' ? 1 : -1) * (one.round ?? 0)),
    sales, sold: add(sums, (one) => one.all), tax: add(sums, (one) => one.tax), rates: [...rates.values()].sort((a, z) => Number(z.rate) - Number(a.rate)), back: add(moved.filter((one) => one.dir === 'back'), (one) => one.amount), returned: add(sales, (one) => returned(one).all),
  }
}
/** What has to be in it now. */
export const expectedIn = (here: Here, drawer: Drawer): number => drawer.float + add(drawer.moves, (one) => (one.dir === 'in' ? one.amount : -one.amount)) + add(receipts(here, drawer), inDrawer)
/** What the book says is filled in by whoever keeps the book: a role may not show somebody every sale of the day. */
export function counted(here: Here, was: Drawer | null, now: Drawer): Drawer {
  if (!now.closed || was?.closed) return now
  const outside = outsideCash(here, now, now.closed.at)
  const closed = { ...now.closed, outside }
  closed.expected = expectedIn(here, { ...now, closed })
  return { ...now, closed }
}
/** `none`: it is right to the cent. */
export const differs = ({ count, expected }: Pick<DrawerEnd, 'count' | 'expected'>): { how: 'none' | 'over' | 'short'; by: number } => ({ how: count === expected ? 'none' : count > expected ? 'over' : 'short', by: Math.abs(count - expected) })

const isSum = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
/** Why it may not turn from the one into the other; nothing when it may. */
export function wrongDrawer(here: Here, was: Drawer | null, now: Drawer | null): Stop | undefined {
  if (!now) return 'entry'
  if (!was) {
    if (!isSum(now.float) || !now.till.trim() || now.currency !== here.one('house', 'house')?.currency) return 'amount'
    if (now.moves.length || now.closed) return 'steps'
    if (openAt(here, now.till)) return 'open'
    const previous = previousCount(here, now.till, now.currency)
    if (previous !== undefined && previous !== now.float && isOwner(here.one('person', now.by))) return 'float'
    return
  }
  if (was.closed) return same(was, now) ? undefined : 'counted'
  if ((['id', 'till', 'currency', 'by', 'at', 'float'] as const).some((key) => was[key] !== now[key])) return 'entry'
  if (now.moves.length < was.moves.length || !same(now.moves.slice(0, was.moves.length), was.moves)) return 'entry'
  if (new Set(now.moves.map(one => one.id)).size !== now.moves.length) return 'twice'
  for (const one of now.moves.slice(was.moves.length)) { if (!isSum(one.amount) || !one.amount || (one.dir !== 'in' && one.dir !== 'out')) return 'amount'; if (!one.why.trim()) return 'why'; if (one.to !== undefined && (one.to !== 'bank' || one.dir !== 'out')) return 'entry' }
  if (!now.closed) return
  const { count, notes, expected } = now.closed
  return !isSum(count) || (notes && (Object.values(notes).some((one) => !isSum(one)) || countNotes(notes) !== count)) || expected !== expectedIn(here, now) || now.closed.at < now.at ? 'amount' : count !== expected && !now.closed.why?.trim() ? 'why' : undefined
}
