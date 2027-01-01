// origin: siso build. What a chat says about an order, piece by piece: who, their number, where it goes and what they want. Nothing is written down by it: a
// person looks at each piece, and takes over the ones that are right.
import type { Box } from '../base/box.ts'
import type { Order, OrderLine, Thread, Turn } from '../base/model.ts'
import { buyersOf, fromChat } from '../customers/who.ts'
import { shown } from '../base/phones.ts'
import type { Good } from '../till/goods.ts'
import type { Draft } from './draft.ts'
import { readChat, type Read } from './read.ts'

/** `said`: they wrote it here. `known`: it stood on their page or on the chat. `guess`: only what their account is called. */
export interface Piece { id: string; of: 'who' | 'phone' | 'place' | 'thing'; shown: string; how: 'said' | 'known' | 'guess'; /** Their page. */ row?: string; read?: Read }
/** What they wrote since the last order that was made from this chat. */
export function wordsSince(thread: Pick<Thread, 'id'>, turns: readonly Turn[], orders: readonly Order[]): string {
  const last = Math.max(0, ...orders.filter((one) => one.thread === thread.id && one.state !== 'cancelled').map((one) => one.at))
  return turns.filter((one) => one.thread === thread.id && one.way === 'in' && one.words && one.at > last).sort((a, z) => a.at - z.at).slice(-20).map((one) => one.words).join('\n')
}
export function piecesOf(box: Box, thread: Thread, words: string, goods: readonly Good[]): Piece[] {
  const chat = readChat(words, goods), all = buyersOf(box), theirs = (thread.row ? all.find((one) => one.id === thread.row) : undefined) ?? fromChat(box, chat.phone ?? thread.who.phone, chat.email), out: Piece[] = []
  if (theirs) out.push({ id: 'who', of: 'who', shown: theirs.name, how: 'known', row: theirs.id }); else if (chat.name) out.push({ id: 'who', of: 'who', shown: chat.name, how: 'said' }); else if (thread.who.name) out.push({ id: 'who', of: 'who', shown: thread.who.name, how: 'guess' })
  const phone = chat.phone ?? thread.who.phone ?? theirs?.phone; if (phone) out.push({ id: 'phone', of: 'phone', shown: chat.phone ?? (thread.who.phone ? shown(thread.who.phone) : phone), how: chat.phone ? 'said' : 'known' })
  if (chat.place) out.push({ id: 'place', of: 'place', shown: chat.place, how: 'said' })
  chat.lines.forEach((read, n) => { out.push({ id: `thing-${n}`, of: 'thing', shown: read.good ? read.good.name : read.words, how: 'said', read }) })
  return out
}
/** The picked pieces, set into an order somebody goes on writing. What could be one of several things, or lacks a selling price, comes back to be checked. */
export function takeOver(draft: Draft, thread: string, pieces: readonly Piece[], add: (good: Good, count: number, lines: OrderLine[]) => OrderLine[]): { draft: Draft; unsure: Read[] } {
  const find = (of: Piece['of']) => pieces.find((one) => one.of === of), who = find('who'), phone = find('phone'), place = find('place'), things = pieces.flatMap((one) => (one.read ? [one.read] : []))
  const ready = (one: Read) => !!one.good && one.good.price !== undefined
  return { draft: { ...draft, thread, ...(who ? { who: who.shown, ...(who.row ? { row: who.row } : {}) } : {}), ...(phone ? { phone: phone.shown } : {}), ...(place ? { place: place.shown } : {}), lines: things.reduce<OrderLine[]>((lines, one) => (ready(one) ? add(one.good!, one.count, lines) : lines), draft.lines) }, unsure: things.filter((one) => !ready(one)) }
}
