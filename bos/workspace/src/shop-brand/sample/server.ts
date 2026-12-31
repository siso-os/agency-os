// origin: siso build. A stand-in for the server of a shop while one is looked at: a basket that counts, and the book of points (`rewards.ts`) with one customer in it.
// It is asked exactly what the real one is asked, so what is seen here is what holds there.
import { sumOf } from '../deals.ts'
import type { Front } from '../front.ts'
import type { Good } from '../good.ts'
import { cardFor, dayAt, daysOn, earn, fullCards, join, play, spend, visit, type Card, type Entry } from '../rewards.ts'
import type { Line } from '../shop.ts'

const WHO = 'you', ZONE = 'UTC'
export interface Stand { lines: { row: string; many: number; weeks?: number }[]; book: Entry[]; asked: number }
/** Somebody who has bought a few things and came by last week. */
export function startOf(front: Front, now: number): Stand {
  const { plan } = front; let book: Entry[] = []
  if (plan) {
    for (let n = 0; n < 6; n++) book = join(book, [earn(plan, book, { order: `sample-${n}`, who: WHO, paid: plan.per * (58 + n * 37), at: now - (40 - n * 6) * 86_400_000 })])
    for (const back of [15, 9, 8, 5, 3, 2]) { const at = now - back * 86_400_000; book = join(book, [visit(plan, { who: WHO, day: dayAt(at, ZONE), at })]) }
    book = join(book, fullCards(plan, book, WHO, now))
  }
  return { lines: [], book, asked: 0 }
}
/** What is in the basket, with the price of each worked out here and not on the page. */
export function basketOf({ lines }: Stand, goods: readonly Good[], front: Front) {
  const all = lines.flatMap((one) => { const good = goods.find((each) => each.choices.some((choice) => choice.id === one.row)), choice = good?.choices.find((each) => each.id === one.row); return good && choice?.price !== undefined && !choice.gone ? [{ ...one, good, choice, price: choice.price }] : [] })
  const sum = sumOf(front.deal ?? { packs: [] }, all.map((one) => ({ cost: one.price, many: one.many })), all.length > 0 && all.every((one) => one.weeks))
  return { all, sum }
}
export interface Ask { card(): Card | undefined; add(lines: Line[], how?: { weeks?: number }): void; play(game: string): Promise<{ points: number; again: boolean } | undefined>; visit(): void; swap(gift: string): Promise<{ code: string } | { short: number } | undefined> }
export function standIn(front: () => Front, read: () => Stand, write: (next: Stand) => void, now: () => number = Date.now, luck: () => number = Math.random): Ask {
  const today = () => dayAt(now(), ZONE)
  return {
    card: () => { const { plan } = front(); return plan && cardFor(plan, read().book, WHO, today()) },
    add: (lines, how) => { const was = read(), next = [...was.lines]; for (const one of lines) { const many = Math.min(99, Math.max(0, Math.floor(one.many) || 0)), at = next.findIndex((each) => each.row === one.row && each.weeks === how?.weeks); if (many && at < 0) next.push({ row: one.row, many, ...(how?.weeks ? { weeks: how.weeks } : {}) }); else if (many) next[at] = { ...next[at]!, many: Math.min(99, next[at]!.many + many) } } write({ ...was, lines: next }) },
    play: async (game) => { const { plan } = front(), was = read(), got = plan && play(plan, was.book, { who: WHO, game, day: today(), luck: luck(), at: now() }); if (!got) return; write({ ...was, book: join(was.book, [got.entry]) }); return { points: got.entry.points, again: got.again } },
    visit: () => { const { plan } = front(), was = read(); if (plan) write({ ...was, book: join(was.book, [visit(plan, { who: WHO, day: today(), at: now() })]) }) },
    swap: async (gift) => { const { plan } = front(), was = read(), got = plan && spend(plan, was.book, { who: WHO, gift, ask: `${gift}-${was.asked}`, code: `${gift.slice(0, 2).toUpperCase()}-${daysOn(today(), 0).slice(8)}${String(1000 + was.asked * 37 % 9000)}`, at: now() }); if (!got) return; if ('short' in got) return got; const entry = 'had' in got ? got.had : got.entry; write({ ...was, asked: was.asked + 1, book: join(was.book, [entry]) }); return { code: entry.code! } },
  }
}
