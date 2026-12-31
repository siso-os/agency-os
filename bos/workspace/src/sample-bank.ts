// origin: siso build. The made-up company's two bank accounts: what came and went since last month, most of it booked, a dozen lines still to say yes to. Nobody in it exists.
import type { Account, Bill, Entry, Habit, Held, Statement } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { billSum } from './money/sums.ts'
import { dayKey } from './fields/values.ts'
import { daysOn } from './time/hours.ts'

const at = (days: number) => daysOn(dayStart(Date.now()), days) + 43_200_000, on = (days: number) => dayKey(at(days))
type Said = Pick<Entry, 'on' | 'cents' | 'words'> & Partial<Pick<Entry, 'who' | 'did' | 'gross'>>

export function banked(held: Pick<Held, 'bill' | 'payment'>, currency: string): Pick<Held, 'account' | 'statement' | 'entry' | 'habit' | 'bill'> {
  const now = new Date(), first = dayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1, 12).getTime()), before = dayKey(new Date(now.getFullYear(), now.getMonth() - 1, 0, 12).getTime()), read = at(0) - 14_400_000
  const yes = (do_: 'bill' | 'payment', id: string, how?: 'made', habit?: string) => ({ by: 'tom', at: read, acts: [{ do: do_, id, ...(how ? { how } : {}) }], ...(habit ? { habit } : {}) })
  const posted: Bill[] = [[-20, 1420], [-13, 980]].map(([days, price], n) => ({ id: `b-post-${n}`, way: 'out', number: '', who: 'Parcel Post', heap: 'Postage', lines: [{ id: 'l0', words: 'PARCEL POST COUNTER 12', count: 1, price: price! }], tax: '0', currency, sent: on(days!), due: on(days!), state: 'paid', paid: on(days!), by: 'tom', at: read }))
  const stood: Said[] = [
    ...(held.bill ?? []).filter((one) => one.state === 'paid' && one.paid! >= first).map((one): Said => ({ on: one.paid!, cents: (one.way === 'in' ? 1 : -1) * billSum(one).all, words: `${one.who.toUpperCase()} ${one.number}`, who: one.who, did: yes('bill', one.id) })),
    ...(held.payment ?? []).filter((one) => one.way === 'transfer').map((one): Said => ({ on: dayKey(one.at), cents: one.amount, words: 'QUARRY & SONS 1036', who: 'Quarry & Sons', did: yes('payment', one.id) })),
    ...posted.map((one): Said => ({ on: one.paid!, cents: -billSum(one).all, words: one.lines[0]!.words, who: one.who, did: yes('bill', one.id, 'made', 'hb-post') })),
  ]
  const open: Said[] = [
    { on: on(-6), cents: 1_840, words: 'REFUND STATIONERY WEB SHOP', who: 'Paper Corner' },
    { on: on(-5), cents: -28_400, words: '88-1204 LARGE VAN', who: 'Van Hire' },
    { on: on(-5), cents: 58_176, words: 'LANTERN FOODS 1037 MENU BOARDS', who: 'Lantern Foods' },
    { on: on(-4), cents: 381_238, words: 'FJORD SUPPLY AS INV-0050', who: 'Fjord Supply' },
    { on: on(-4), cents: -2_490, words: 'CARD 4417 NIMBUS SOFTWARE MONTHLY' },
    { on: on(-3), cents: 672_000, words: 'ORCHARD CLINIC BOOKING PAGE', who: 'Orchard Clinic' },
    { on: on(-3), cents: -500_000, words: 'TO SAVINGS' },
    { on: on(-2), cents: -285_000, words: 'HARBOUR STREET PROPERTIES HS-2291', who: 'Harbour Street rent' },
    { on: on(-2), cents: 100_000, words: 'BLUEBIRD TRAVEL FIRST HALF', who: 'Bluebird Travel' },
    { on: on(-1), cents: 979_200, words: 'NORTHLINE INV-0054', who: 'Northline' },
    { on: on(-1), cents: -1_165, words: 'PARCEL POST COUNTER 12', who: 'Parcel Post' },
    { on: on(-1), cents: -4_275, words: 'CARD 4417 CORNER CAFE' },
  ]
  const accounts: Account[] = [
    { id: 'bk-main', name: 'Everyday account', number: '12-34-56 00912837', currency, by: 'ines', at: read, opens: { on: before, cents: 1_824_000 } },
    { id: 'bk-save', name: 'Savings', number: '12-34-56 00912845', currency, by: 'ines', at: read, opens: { on: before, cents: 2_000_000 } },
  ]
  const entry: Entry[] = [], statement: Statement[] = []
  const file = (account: Account, name: string, lines: Said[]) => {
    let after = account.opens!.cents
    lines.sort((a, b) => a.on.localeCompare(b.on)).forEach((one, n) => { after += one.cents; entry.push({ id: `${account.id}-${n}`, account: account.id, statement: `st-${account.id}`, n, after, by: 'tom', at: read, ...one }) })
    statement.push({ id: `st-${account.id}`, account: account.id, name, format: 'csv', from: first, until: on(-1), opens: account.opens!, closes: { on: on(-1), cents: after }, many: lines.length, twice: 0, by: 'tom', at: read })
  }
  file(accounts[0]!, 'everyday.csv', [...stood, ...open])
  file(accounts[1]!, 'savings.csv', [{ on: on(-3), cents: 500_000, words: 'FROM EVERYDAY ACCOUNT' }, { on: on(-1), cents: 1_620, words: 'INTEREST' }])
  const habit: Habit[] = [{ id: 'hb-post', words: 'PARCEL POST', way: 'out', heap: 'Postage', by: 'tom', at: read }]
  statement.push({
    id: 'st-plat-1',
    account: 'bk-main',
    name: 'Online store payout',
    format: 'csv',
    from: on(-5),
    until: on(-2),
    many: 5,
    twice: 0,
    by: 'tom',
    at: read,
    platform: {
      source: 'Online store',
      dayVerified: true,
      stated: [
        { day: on(-5), action: 'primary', units: 120, cents: 120_000, kinds: { sale: 120 } },
        { day: on(-4), action: 'primary', units: 95, cents: 95_000, kinds: { sale: 95 } },
        { day: on(-4), action: 'private', units: 30, cents: 30_000, kinds: { private: 30 } },
        { day: on(-3), action: 'refund', units: -10, cents: -10_000, kinds: { refund: -10 } },
        { day: on(-2), action: 'other', units: 15, cents: 15_000, kinds: { other: 15 } },
      ],
      countedByDay: { [on(-5)]: 120, [on(-4)]: 100 },
      unknownLabels: ['Seasonal bonus'],
    },
  })
  return { account: accounts, statement, entry, habit, bill: [...(held.bill ?? []), ...posted] }
}
