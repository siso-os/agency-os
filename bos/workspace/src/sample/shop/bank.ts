// origin: siso build. The two bank accounts of the made-up shop since the first of last month. Cards and the marketplace come once a week in one
// line each, the cash of the tills every evening; everything older than a week is booked, and a dozen lines wait for somebody to say what they are.
import { billSum } from '../../base/bill-sum.ts'
import type { Account, Bill, BookedAs, Entry, Habit, Held, Payment, Statement } from '../../base/model.ts'
import { coins, even } from './goods.ts'
import { dayOf, midnight } from './year.ts'

const CARD_FEE = .014, MARKET_FEE = .12, HOUR = 3_600_000
type Line = Pick<Entry, 'on' | 'cents' | 'words'> & Partial<Pick<Entry, 'who' | 'did' | 'gross'>>
const signed = (one: Payment) => (one.dir === 'in' ? one.amount : -one.amount), sum = <T>(all: readonly T[], of: (one: T) => number) => all.reduce((n, one) => n + of(one), 0)
/** What a bill of this shop comes to. */
const worth = (bill: Bill) => billSum(bill).all

/** Up to two transfers of the last days the bank has not shown: somebody let them through. Older ones are all there, so the books agree up to then. */
export const unseen = (paid: readonly Payment[], now: number): Payment[] => { const some = paid.filter((one) => one.way === 'transfer' && one.at >= midnight(now, -6) && one.at < midnight(now)).sort((a, z) => z.at - a.at); return [some[0], some.at(-1)].filter((one, n, all): one is Payment => !!one && all.indexOf(one) === n) }

export function banked({ bill, payment, drawer }: Required<Pick<Held, 'bill' | 'payment' | 'drawer'>>, { now, currency, t }: { now: number; currency: string; t: (en: string, vi: string) => string }): Required<Pick<Held, 'account' | 'statement' | 'entry' | 'habit' | 'bill' | 'payment'>> {
  const month = new Date(midnight(now)), prior = month.getDate() <= 10 ? 2 : 1; month.setDate(1); month.setMonth(month.getMonth() - prior)
  const first = dayOf(month.getTime()), before = dayOf(midnight(month.getTime(), -1)), last = dayOf(midnight(now, -1)), read = now - 2 * HOUR, on = (days: number) => dayOf(midnight(now, days)), cents = (dollars: number) => coins(dollars, currency)
  const made: Bill[] = [], when = new Map<string, string>(), lines: Line[] = [], fee = t('Bank fees', 'Phí ngân hàng')
  const yes = (acts: BookedAs[], habit?: string): Entry['did'] => ({ by: 'owen', at: read, acts, ...(habit ? { habit } : {}) }), put = (line: Line) => { if (line.on >= first && line.on <= last) lines.push(line) }
  /** Money with no paper: what it was for stands as a bill of its own. */
  const paper = (id: string, way: Bill['way'], who: string, heap: string, words: string, price: number, day: string): BookedAs => { made.push({ id, way, number: '', who, heap, lines: [{ id: 'l1', words, count: 1, price }], tax: '0', currency, sent: day, due: day, state: 'paid', paid: day, by: 'owen', at: read }); return { do: 'bill', id, how: 'made' } }

  // Once a week, in one line: what came in the seven days before, less what they keep.
  const weekly = (id: string, weekday: number, words: string, who: string, share: number, mine: (one: Payment) => boolean) => {
    for (let at = midnight(now, -1); dayOf(at) >= first; at = midnight(at, -1)) {
      if (new Date(at).getDay() !== weekday) continue
      const some = payment.filter((one) => mine(one) && one.at >= midnight(at, -7) && one.at < at), all = sum(some, signed), kept = share ? Math.round(all * share) : 0, day = dayOf(at); if (all <= 0) continue
      for (const one of some) when.set(one.id, day)
      put({ on: day, cents: all - kept, words, who, ...(kept ? { gross: all } : {}), did: yes([...some.map((one): BookedAs => ({ do: 'payment', id: one.id })), ...(kept ? [paper(`fee-${id}-${day}`, 'out', who, fee, words, kept, day)] : [])]) })
    }
  }
  weekly('card', 1, 'CARD SALES PAYOUT', 'Cardwell Payments', CARD_FEE, (one) => one.way === 'card'); weekly('market', 2, 'MARKETPLACE PAYOUT', 'Marketplace', MARKET_FEE, (one) => one.way === 'other')
  // The cash of both tills goes into the night safe of the bank, so it is on the account the same evening.
  for (const day of new Set(drawer.flatMap((one) => one.moves.map((move) => dayOf(move.at))))) { const some = drawer.flatMap((one) => one.moves).filter((one) => dayOf(one.at) === day); put({ on: day, cents: sum(some, (one) => one.amount), words: 'CASH DEPOSIT WEXMOOR', who: t('Cash from the tills', 'Tiền mặt từ quầy'), did: yes(some.map((one): BookedAs => ({ do: 'drawer', id: one.id }))) }) }
  const gone = new Set(unseen(payment, now))
  for (const one of payment) if (one.way === 'transfer' && !gone.has(one)) { const bills = bill.find((each) => each.id === one.bill); put({ on: dayOf(one.at), cents: signed(one), words: `${bills?.who.toUpperCase() ?? ''} ${bills?.number ?? ''}`.trim(), ...(bills ? { who: bills.who } : {}), did: yes([{ do: 'payment', id: one.id }]) }) }
  // Paid without a payment of its own to look up: one we paid, or one that repeats and came by itself.
  for (const one of bill) if (one.paid && (one.way === 'out' || one.repeat)) put({ on: one.paid, cents: (one.way === 'in' ? 1 : -1) * worth(one), words: `${one.who.toUpperCase()} ${one.number}`, who: one.who, did: yes([{ do: 'bill', id: one.id }]) })
  for (const [n, days] of [-31, -24, -17, -10].entries()) put({ on: on(days), cents: -cents(14 + n * 3), words: 'PARCEL POST COUNTER 4', who: 'Parcel Post', did: yes([paper(`post-${n + 1}`, 'out', 'Parcel Post', t('Postage', 'Bưu phí'), 'PARCEL POST COUNTER 4', cents(14 + n * 3), on(days))], 'hb-post') })

  // Nobody has said yes to these.
  const settled = new Set(payment.map((one) => one.bill)), week = on(-7), open = bill.filter((one) => one.way === 'in' && one.state === 'sent' && !one.repeat && one.sent <= week && !settled.has(one.id)).sort((a, z) => (a.due < z.due ? -1 : 1)), toPay = bill.filter((one) => one.way === 'out' && one.state === 'sent' && one.yes && one.sent <= week), twice = bill.findLast((one) => one.way === 'out' && !one.heap && one.paid && one.paid >= on(-40) && one.paid < on(-6))
  // Two customers pay today: the oldest still open, else one who got the invoice this week, else one who pays every month.
  const rest = bill.filter((one) => one.way === 'in' && one.state === 'sent' && !settled.has(one.id) && !open.includes(one)), soon = [...rest.filter((one) => !one.repeat), ...rest.filter((one) => one.repeat)]
  const said = (one: Bill | undefined, days: number, share = 1, words = one?.number ?? '') => { if (one) put({ on: on(days), cents: (one.way === 'in' ? 1 : -1) * (share === 1 ? worth(one) : even(worth(one) * share, currency)), words: `${one.who.toUpperCase()} ${words}`.trim(), who: one.who }) }
  said(open[0], -5); said(open[1], -4, 1, 'WITH THANKS'); said(open[2], -2); said(open[3], -2, .5, 'FIRST HALF'); said(toPay[0], -4); said(toPay[1], -1); said(twice, -3)
  put({ on: on(-6), cents: cents(18.4), words: 'REFUND STATIONERY WEB SHOP', who: 'Paper Corner' }); put({ on: on(-6), cents: -cents(39), words: 'SERVICE 88120' }); put({ on: on(-5), cents: -cents(24.9), words: 'CARD 4417 NIMBUS SOFTWARE MONTHLY' }); put({ on: on(-4), cents: cents(180), words: 'TRANSFER THANK YOU' })
  put({ on: on(-3), cents: -cents(1500), words: 'TO SAVINGS' }); put({ on: on(-1), cents: -cents(23), words: 'PARCEL POST COUNTER 4', who: 'Parcel Post' })

  const accounts: Account[] = [{ id: 'bk-main', name: t('Everyday account', 'Tài khoản chính'), number: '12-34-56 00912837', currency, by: 'nora', at: read, opens: { on: before, cents: cents(104_600) } }, { id: 'bk-save', name: t('Savings', 'Tiết kiệm'), number: '12-34-56 00912845', currency, by: 'nora', at: read, opens: { on: before, cents: cents(20_000) } }]
  const entry: Entry[] = [], statement: Statement[] = [], saved: Line[] = []
  for (const months of [0, 1]) { const at = new Date(month); at.setMonth(at.getMonth() + months); at.setDate(5); const day = dayOf(at.getTime()); if (day >= on(-6)) continue; lines.push({ on: day, cents: -cents(2000), words: 'TO SAVINGS' }); saved.push({ on: day, cents: cents(2000), words: 'FROM EVERYDAY ACCOUNT' }) }
  saved.push({ on: on(-3), cents: cents(1500), words: 'FROM EVERYDAY ACCOUNT' })
  const file = ({ id, opens }: Account, name: string, all: Line[]) => {
    let after = opens!.cents
    all.sort((a, z) => (a.on < z.on ? -1 : a.on > z.on ? 1 : 0)).forEach((one, n) => { after += one.cents; entry.push({ id: `${id}-${n + 1}`, account: id, statement: `st-${id}`, n, after, by: 'owen', at: read, ...one }) })
    statement.push({ id: `st-${id}`, account: id, name, format: 'csv', from: first, until: last, opens: opens!, closes: { on: last, cents: after }, many: all.length, twice: 0, by: 'owen', at: read })
  }
  // Goods of another business cost and sell for other sums. The account begins with enough that it never stands below nought.
  let stood = 0, least = 0; for (const one of [...lines].sort((a, z) => (a.on < z.on ? -1 : 1))) { stood += one.cents; least = Math.min(least, stood) }
  accounts[0]!.opens = { on: before, cents: Math.max(cents(104_600), cents(24_000) - least) }
  file(accounts[0]!, 'everyday.csv', lines); file(accounts[1]!, 'savings.csv', saved)
  // The bank reports itself here: what happened today is there already, without anybody bringing a file.
  const fed = [...open.slice(4), ...soon].slice(0, 2).map((one, n): Line => ({ on: dayOf(now), cents: worth(one), words: `${one.who.toUpperCase()} ${n ? 'THANK YOU' : one.number}`, who: one.who })), today: Line[] = [...fed.slice(0, 1), { on: dayOf(now), cents: -cents(31.5), words: 'CARD 4417 HARBOUR HARDWARE' }, ...fed.slice(1)], from = Math.max(midnight(now), now - 2.4 * HOUR), n0 = lines.length; let after = statement[0]!.closes!.cents
  today.forEach((one, n) => { after += one.cents; entry.push({ id: `bk-fed-${n + 1}`, account: 'bk-main', statement: 'st-bk-fed', n: n0 + n, after, mark: `FT${20417 + n}`, fed: `#FT${20417 + n} ${one.cents}`, by: 'nora', at: Math.round(from + ((now - from) * n) / today.length), ...one }) })
  statement.push({ id: 'st-bk-fed', account: 'bk-main', name: t('By itself', 'Tự về'), format: 'feed', from: dayOf(now), until: dayOf(now), closes: { on: dayOf(now), cents: after }, many: today.length, twice: 0, by: 'nora', at: from })
  // Money that went from one to the other stands on two lines, and each says which the other is.
  for (const one of entry) if (one.account === 'bk-main' && one.words === 'TO SAVINGS' && one.on < on(-6)) { const other = entry.find((each) => each.account === 'bk-save' && each.on === one.on)!; one.did = yes([{ do: 'move', id: other.id }]); other.did = yes([{ do: 'move', id: one.id }]) }
  const habit: Habit[] = [{ id: 'hb-post', words: 'PARCEL POST', way: 'out', heap: t('Postage', 'Bưu phí'), by: 'owen', at: read }]
  // Sample selling-platform statement: one day matched, one day with a small hold, plus labelled non-primary totals.
  statement.push({
    id: 'st-plat-1',
    account: 'bk-main',
    name: t('Online store payout', 'Sao kê cửa hàng trực tuyến'),
    format: 'csv',
    from: on(-5),
    until: on(-2),
    many: 5,
    twice: 0,
    by: 'owen',
    at: read,
    platform: {
      source: t('Online store', 'Cửa hàng trực tuyến'),
      dayVerified: true,
      stated: [
        { day: on(-5), action: 'primary', units: 120, cents: cents(1200), kinds: { sale: 120 } },
        { day: on(-4), action: 'primary', units: 95, cents: cents(950), kinds: { sale: 95 } },
        { day: on(-4), action: 'private', units: 30, cents: cents(300), kinds: { private: 30 } },
        { day: on(-3), action: 'refund', units: -10, cents: -cents(100), kinds: { refund: -10 } },
        { day: on(-2), action: 'other', units: 15, cents: cents(150), kinds: { other: 15 } },
      ],
      countedByDay: { [on(-5)]: 120, [on(-4)]: 100 },
      unknownLabels: [t('Seasonal bonus', 'Thưởng theo mùa')],
    },
  })
  return { account: accounts, statement, entry, habit, bill: [...bill, ...made], payment: payment.map((one) => (when.has(one.id) ? { ...one, on: when.get(one.id)! } : one)) }
}
