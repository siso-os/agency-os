// origin: siso build. The money of the made-up agency as its bank and its cash book tell it: what customers paid and what it paid out stands on the statement and is booked,
// but for a few lines of the last days that wait for somebody to say what they are.
import type { World } from '../../base/line.ts'
import type { BookedAs, Entry, Held, Kind } from '../../base/model.ts'
import { bookOf, type Row } from '../../cash/book.ts'
import type { Agency } from './open.ts'

const ACCOUNT = 'ag-bank', SHEET = 'ag-bank-month', WAIT = 2
const DOES: Partial<Record<Row['of'], BookedAs['do']>> = { payment: 'payment', bill: 'bill' }

export function purseOf({ held, on, at, t, currency }: Agency): Held {
  const coins = (n: number) => Math.round(['VND', 'JPY', 'KRW'].includes(currency) ? n * 25_000 : n * 100)
  const all = <K extends Kind>(kind: K) => (held[kind] ?? []) as { id: string }[]
  const { rows } = bookOf({ all, one: (kind: Kind, id?: string) => all(kind).find((one) => one.id === id) } as unknown as Pick<World, 'all' | 'one'>)
  const before = on(-62), last = on(-1), read = at(0, 7, 40), moved = rows.filter((one) => one.where === 'bank' && one.day > before && one.day <= last).sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.at - z.at))
  // The last two that came in are at the bank and nobody has said yes to them yet.
  const wait = new Set(moved.filter((one) => one.cents > 0 && DOES[one.of]).slice(-WAIT))
  const lines: Omit<Entry, 'id' | 'account' | 'statement' | 'n' | 'after' | 'by' | 'at'>[] = moved.flatMap((one) => {
    const act = DOES[one.of]
    return act ? [{ on: one.day, cents: one.cents, words: `${one.who.toUpperCase()} ${one.number}`.trim(), who: one.who, ...(wait.has(one) ? {} : { did: { by: 'bruno', at: read, acts: [{ do: act, id: one.id }] } }) }] : []
  })
  lines.push({ on: on(-4), cents: coins(-86.4), words: 'CARD 2207 LENS HIRE EAST' }, { on: on(-2), cents: coins(-96), words: 'TRAIN FARES' }, { on: on(-1), cents: coins(250), words: 'TRANSFER DEPOSIT WITH THANKS' })
  lines.sort((a, z) => (a.on < z.on ? -1 : a.on > z.on ? 1 : 0))
  // What was there before is as much as keeps it above the least on its worst day.
  let after = 0, low = 0
  for (const one of lines) { after += one.cents; low = Math.min(low, after) }
  const bank = Math.ceil((coins(12_000) - low) / coins(1000)) * coins(1000); after = bank
  const entry = lines.map((one, n): Entry => ({ id: `${ACCOUNT}-${n + 1}`, account: ACCOUNT, statement: SHEET, n, after: (after += one.cents), by: 'bruno', at: read, ...one }))
  return {
    account: [{ id: ACCOUNT, name: t('Business account', 'Tài khoản công ty'), number: '00-00-00 00000000', currency, by: 'bruno', at: read, opens: { on: before, cents: bank } }],
    statement: [{ id: SHEET, account: ACCOUNT, name: 'business.csv', format: 'csv', from: on(-61), until: last, opens: { on: before, cents: bank }, closes: { on: last, cents: after }, many: entry.length, twice: 0, by: 'bruno', at: read }],
    entry, house: [{ ...held.house![0]!, book: { on: before, cash: coins(320), bank } }],
  }
}
