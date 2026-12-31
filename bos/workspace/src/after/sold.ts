// origin: a partner's rules, taken over as code and set on the box. What the sale says of a thing that is gone: to whom, on which day it was handed
// over, and until when its warranty runs. Nobody types that in: it is read from the sale, the product and the piece.
import { dayIn } from '../calendar/times.ts'
import type { Claim, Cover, Order, OrderLine, Row, Serial } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { whereabouts } from '../stock/goods.ts'
import { monthsOn, sameCode, type Whereabouts } from '../stock/pieces.ts'

export const today = (here: World, at = Date.now()) => dayIn(at, here.one('house', 'house')?.zone ?? 'UTC')
/** The day it was handed over. */
export function handedOn(here: World, order: Pick<Order, 'state' | 'steps'>): string | undefined { const step = order.state === 'over' ? order.steps.findLast((one) => one.to === 'over') : undefined; return step && today(here, step.at) }
/** Warranty in months, as the product says. */
export const monthsFor = (row: Row | undefined): number => row?.lots?.months ?? row?.after?.months ?? 0
export function pieceNow(here: World, id: string | undefined): (Whereabouts & { row: Row }) | undefined { const piece = here.one('piece', id), row = piece && here.one('row', piece.row), at = row && whereabouts(here, row).find((one) => one.piece.id === id); return at && row ? { ...at, row } : undefined }
/** Whose number somebody read out, over everything that has one. */
export const piecesCalled = (here: World, code: string): Serial[] => { const said = sameCode(code); return said ? here.all('piece').filter((one) => sameCode(one.code) === said) : [] }
/** The line it was sold on. */
export function lineOf(order: Order | undefined, { line, piece, good }: Pick<Claim, 'line' | 'piece' | 'good'>): OrderLine | undefined {
  return order?.lines.find((one) => one.id === line) ?? order?.lines.find((one) => piece && one.pieces?.includes(piece)) ?? order?.lines.find((one) => good && one.stock === good)
}
export type About = Pick<Claim, 'piece' | 'good' | 'order' | 'line'>
/** Is it under warranty on that day? What came in place of something else keeps the clock of what it replaced. */
export function coverOf(here: World, about: About, on: string): Cover {
  const swap = about.piece ? here.all('claim').find((one) => one.swap === about.piece && one.state !== 'off') : undefined; if (swap) return { ...swap.cover, on }
  const at = pieceNow(here, about.piece), order = here.one('order', about.order ?? at?.order), row = here.one('row', about.good ?? at?.piece.row ?? lineOf(order, about)?.stock), from = order ? handedOn(here, order) : at?.here === false ? at.on : undefined, months = at?.piece.own?.months ?? monthsFor(row)
  return { on, ...(from ? { from, ...(months ? { until: monthsOn(from, months) } : {}) } : {}) }
}
export const inCover = ({ cover, fault }: Pick<Claim, 'cover' | 'fault'>): boolean => !fault && !!cover.until && cover.until >= cover.on
