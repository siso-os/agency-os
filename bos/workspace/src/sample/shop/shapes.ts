// origin: siso build. The parts of the made-up shop's year that have no place of their own in the workspace yet, as plain lists with a plain shape.
// Everything points at what is in the workspace by its id: a product, an order, a payment, a bill, a batch.

import type { Pair, StoreSlip, Supply } from '../../base/model.ts'

/** Something we ordered, while the year is made; what the workspace keeps of it is a `Buy`. `made` once it is sent, `due` when they promised it, `came` when it was here. `order`: bought for that one. */
export interface Purchase { id: string; number: string; supplier: string; by: string; made: number; due: string; came?: string; landed?: number; state: 'open' | 'late' | 'here' | 'off'; order?: string; pay?: string; paper?: string; lines: { product: string; code: string; count: number; cents: number; batch?: string }[] }
/** Goods carried from one store to another: one trip in `Held.trip` for each line. */
export interface Carry { id: string; from: string; to: string; at: number; by: string; trips: string[]; lines: { product: string; count: number }[] }
/** Somebody counted a store. A line that did not agree has the trip that put it right. */
export interface Counting { id: string; place: string; by: string; at: number; state: 'open' | 'done'; lines: { product: string; said: number; found?: number; trip?: string }[] }
export interface Quote { id: string; number: string; who: string; row: string; by: string; at: number; until: string; state: 'draft' | 'sent' | 'yes' | 'no' | 'over'; off: number; lines: { product: string; words: string; count: number; price: number }[]; order?: string; why?: string }
/** Words with a picture, for one of our pages out there. */
export interface Copy { id: string; words: string; product: string; where: string; at: number; by: string; state: 'draft' | 'asks' | 'planned' | 'out'; seen?: number; liked?: number }
export interface Channel { id: 'shop' | 'web' | 'market' | 'trade'; name: string; mark: string }
export interface Around { channels: Channel[]; supply: Supply[]; pair: Pair[]; slip: StoreSlip[]; purchases: Purchase[]; carries: Carry[]; counts: Counting[]; quotes: Quote[]; copies: Copy[] }
