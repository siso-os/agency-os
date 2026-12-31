// origin: siso build. What the made-up shop has on its shelves beyond goods: how prices went before they were what they are.
import type { Batch, Buy, BuyLine, BuyTop, Change, Held, PriceTag, Rate, Row } from '../../base/model.ts'
import { costs } from '../../buying/sums.ts'
import { centsIn } from '../../goods/list.ts'
import { LINES } from '../../goods-prices/tags.ts'
import { atHome } from '../../pay/abroad.ts'
import { TABLE, coins, shown } from './goods.ts'
import { partingIn, readyIn } from './supply.ts'
import { midnight, type Year } from './year.ts'

const HOUR = 3_600_000
/** Told backwards from what each costs today, so the last step always ends at what the page shows: what is on sale came down to it, and a dozen went up twice before. */
export function pricedOf(held: Held, year: Pick<Year, 'now' | 'items'>, currency: string): Change[] {
  const items = new Map(year.items.map((one) => [one.id, one])), whole = (dollars: number) => shown(coins(Math.round(dollars), currency), currency)
  return (held.row ?? []).filter((one) => one.table === TABLE).flatMap((row, n): Change[] => {
    const item = items.get(row.id); if (!item || (!item.was && n % 31)) return []
    let values = row.values; const out: Change[] = [], step = (back: number, by: string, was: Row['values']) => { const at = midnight(year.now, -back) + (9 + (n % 7)) * HOUR, before = { ...values, ...was }; out.push({ id: `s-price-${row.id}-${out.length}`, of: 'row', item: row.id, by, at, was: { ...row, values: before }, now: { ...row, values } }); values = before }
    if (item.was) step(38 + (n % 9), 'suki', { price: shown(item.was, currency), was: undefined })
    step(150 + (n % 20), 'petra', { price: whole(item.family.price * (item.was ? 1.12 : .94)) }); step(270 + (n % 25), 'nora', { price: whole(item.family.price * (item.was ? 1.05 : .88)) })
    return out
  })
}
/** Two that somebody wrote down once more on a busy day: one under nearly the same name and without a code, one by its code under another name. */
export function twiceIn(rows: readonly Row[], now: number, lang: 'en' | 'vi'): Row[] {
  const at = midnight(now, -6) + 15 * HOUR, count = { on: new Date(at).toISOString().slice(0, 10), at, by: 'finn' }
  return [{ of: rows.find((one) => one.id.startsWith('garden-wagon')), n: 2, name: (said: string) => said.replace(',', ''), code: false }, { of: rows.find((one) => one.values.group === 'kitchen' || one.values.group === 'dining'), n: 1, name: (said: string) => (lang === 'vi' ? `${said} (hàng mới)` : `${said} (new box)`), code: true }].flatMap(({ of, n, name, code }, k): Row[] => {
    if (!of) return []
    const { name: said, price, cost, group, picture, about, code: own } = of.values
    return [{ id: `twice-${k + 1}`, table: of.table, order: rows.length + k + 1, by: 'finn', at, made: at, values: { name: name(String(said)), price, cost, group, about, here: { n, ...count }, picture: code ? picture : '', ...(code ? { code: own } : {}) } }]
  })
}

/** Of the last goods that came some did not: they are awaited as a purchase of their own, and are late. */
export function restIn(buys: readonly Buy[], now: number): Buy[] {
  const whole = buys.filter((one) => one.state === 'in' && !one.order && !one.tops && (one.lines[0]?.count ?? 0) > 5).sort((a, z) => z.at - a.at)[1]; if (!whole) return [...buys]
  const at = whole.steps.at(-1)!.at, line = whole.lines[0]!, { batch: _batch, ...rest } = line, number = `P${String(Math.max(...buys.map((one) => Number(/\d+$/.exec(one.number)?.[0] ?? 0))) + 1).padStart(6, '0')}`
  return [...buys, { id: 'buy-rest', number, ...(whole.from ? { from: whole.from } : {}), who: whole.who, state: 'draft', day: new Date(at).toISOString().slice(0, 10), currency: whole.currency, lines: [{ ...rest, count: Math.ceil(line.count / 3) }], placed: { at: whole.at, by: whole.by, for: new Date(midnight(now, -4) + 12 * HOUR).toISOString().slice(0, 10) }, rest: whole.id, steps: [{ to: 'draft', by: 'mai', at }], by: 'mai', at }]
}
/** What the other money was worth these weeks, written down by hand now and then; and goods that came with three costs on top, one of them paid in it: one that
 *  is asked for and not paid yet, so the request asks for the costs too. */
export function landedIn(held: Pick<Held, 'buy' | 'batch' | 'bill'>, { now, lang, currency }: { now: number; lang: 'en' | 'vi'; currency: string }): Pick<Held, 'buy' | 'batch' | 'bill' | 'rate'> {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), home = currency === 'VND' ? { currency: 'USD', per: 'theirs' as const, said: ['25510', '25580', '25655'] } : { currency: 'EUR', per: 'ours' as const, said: ['0.9185', '0.9162', '0.9138'] }, on = (back: number) => new Date(midnight(now, -back) + 12 * HOUR).toISOString().slice(0, 10)
  const rate = home.said.map((said, n): Rate => ({ id: `r-day-${n + 1}`, currency: home.currency, per: home.per, rate: said, from: on(15 - n * 7), by: 'petra', at: midnight(now, n * 7 - 15) + 9 * HOUR }))
  const asks = (id: string) => (held.bill ?? []).filter((one) => one.lines.some((line) => line.buy === id)), had = held.buy?.filter((one) => one.state === 'in' && !one.order && one.lines.length > 1 && one.lines.every((line) => line.price !== undefined && line.batch) && asks(one.id).length === 1 && asks(one.id).every((bill) => bill.state !== 'paid' && bill.lines.length === 1)).sort((a, z) => z.at - a.at)[0]; if (!had) return { rate }
  const then = rate.findLast((one) => one.from <= had.day) ?? rate[0]!, far = home.currency === 'EUR' ? 9_600 : 9_900, freight = atHome(far, currency, then)
  const tops: BuyTop[] = [{ id: 'freight', words: t('Freight', 'Cước vận chuyển'), cents: freight, by: 'weight', of: { currency: then.currency, rate: then.rate, per: then.per, on: then.from, cents: far } }, { id: 'duty', words: t('Customs', 'Thuế nhập khẩu'), cents: coins(42, currency), by: 'value' }, { id: 'pallets', words: t('Pallets', 'Pallet'), cents: coins(18, currency), by: 'count' }]
  const buy: Buy = { ...had, lines: had.lines.map((line, n) => ({ ...line, kg: [18.5, 6.4, 11.2, 2.8][n % 4]! })), tops, extra: tops.reduce((n, one) => n + one.cents, 0) }, each = costs(buy), cost = new Map(buy.lines.map((line, n) => [line.batch, each[n]]))
  return { rate, buy: restIn(held.buy!.map((one) => (one.id === had.id ? buy : one)), now), bill: held.bill!.map((one) => (one.lines[0]?.buy === had.id ? { ...one, lines: one.lines.map((line) => ({ ...line, price: line.price + buy.extra! - (had.extra ?? 0) })) } : one)), batch: held.batch!.map((one): Batch => { const cents = cost.get(one.id); return cents === undefined ? one : { ...one, cents } }) }
}

/** Two orders written overnight, each for a supplier with things running low: they wait for a yes. */
export function nightIn({ held, levels }: Pick<Year, 'held' | 'levels'>, now: number): Buy[] {
  const from = new Map<string, { buy: Buy; line: BuyLine }>(), heaps = new Map<string, { buy: Buy; line: BuyLine }[]>(), waits = new Set(held.buy!.filter((one) => one.state === 'draft').map((one) => one.who)), day = new Date(now).toISOString().slice(0, 10), at = now - 3 * 3_600_000
  for (const buy of [...held.buy!].sort((a, z) => a.at - z.at)) if (buy.state === 'in' && !buy.order) for (const line of buy.lines) from.set(line.stock, { buy, line })
  for (const [id, one] of from) if ((levels.get(id) ?? 9) <= 4 && one.line.price !== undefined && !waits.has(one.buy.who)) heaps.set(one.buy.who, [...(heaps.get(one.buy.who) ?? []), one])
  const last = Math.max(...held.buy!.map((one) => Number(/\d+$/.exec(one.number)?.[0] ?? 0)))
  return [...heaps.values()].sort((a, z) => z.length - a.length).slice(0, 2).map((some, k): Buy => { const { buy } = some[0]!; return { id: `buy-night-${k + 1}`, number: `P${String(last + k + 1).padStart(6, '0')}`, ...(buy.from ? { from: buy.from } : {}), who: buy.who, state: 'draft', day, currency: buy.currency, night: day, lines: some.slice(0, 5).map(({ line }, n) => ({ id: `night-${k}-${n}`, stock: line.stock, words: line.words, count: Math.max(4, Math.ceil(line.count / 2)), price: line.price! })), steps: [{ to: 'draft', by: 'nora', at }], by: 'nora', at } })
}

/** New goods on their way to the shop on the web: two that just came, with no price or no picture yet, and those that never stood there, each at its own step. */
export function newIn(rows: readonly Row[], now: number, lang: 'en' | 'vi'): Row[] {
  const ago = (days: number) => midnight(now, -days) + 11 * HOUR, waited = [1, 0, 6, 2, 3, 1, 12, 2, 0, 5]; let n = 0
  const all = rows.map((row): Row => {
    if (row.values.online || !row.values.picture) return row
    const k = n++, { size: _size, ...sizeless } = row.values, { about: _about, ...wordless } = row.values, at = ago(waited[k % waited.length]!)
    return k % 4 === 0 && row.values.size ? { ...row, values: sizeless, way: { is: 'details', at } } : k % 4 === 1 ? { ...row, values: wordless, way: { is: row.values.size ? 'words' : 'details', at } } : { ...row, way: { is: !row.values.size ? 'details' : row.values.about ? 'shop' : 'words', at } }
  })
  const kin = rows.find((one) => one.values.group === 'kitchen' || one.values.group === 'dining') ?? rows[0]; if (!kin) return all
  const { price, cost, group, from, low, pack } = kin.values, vi = lang === 'vi', fresh = (id: string, name: string, days: number, values: Row['values'], is: 'price' | 'picture'): Row => ({ id, table: kin.table, order: rows.length + 10, by: 'petra', at: ago(days), made: ago(days), way: { is, at: ago(days) }, values: { name, group, from, low, pack, picture: '', ...values } })
  return [...all, fresh('new-1', vi ? 'Bình thuỷ tinh gân, khói' : 'Ribbed glass carafe, smoke', 4, { cost }, 'price'), fresh('new-2', vi ? 'Cốc thuỷ tinh gân, bộ bốn' : 'Ribbed glass tumblers, set of four', 1, { price, cost }, 'picture')]
}

/** An order that waits for something we have none of: its supplier has it, by the list they sent this morning, and the purchase for it waits for a yes. */
export function theirsIn(held: Held, now: number): Pick<Held, 'supply' | 'buy' | 'night' | 'deed'> {
  const ready = { night: readyIn(held), deed: [...held.deed ?? [], ...partingIn(held, now)] }
  const at = Math.min(midnight(now, 0) + 7 * HOUR, now - 600_000), found = [...held.buy!].sort((a, z) => z.at - a.at).flatMap((buy) => {
    const pair = buy.state === 'draft' && buy.order && buy.lines.length === 1 && held.order!.some((one) => one.id === buy.order && one.state === 'confirmed') ? held.pair!.find((one) => one.seller === buy.from && one.steps.at(-1)!.to === 'held' && one.steps.at(-1)!.row === buy.lines[0]!.stock) : undefined
    const list = pair && held.supply!.find((one) => one.seller === pair.seller && !one.daily && one.lines.some((each) => each.code === pair.code)); return pair && list ? [{ buy, pair, list }] : []
  })[0]
  if (!found) return { ...ready, supply: held.supply, buy: held.buy }
  const { buy, pair, list } = found, line = buy.lines[0]!, { placed: _placed, ...rest } = buy
  return { ...ready, buy: held.buy!.map((one) => (one === buy ? { ...rest, sells: { by: 'only', of: 1 } } : one)), supply: held.supply!.map((one) => (one !== list ? one : { ...one, read: at, at, lines: one.lines.map((each) => (each.code === pair.code ? { ...each, has: true, left: line.count + 14, ...(line.price === undefined ? {} : { price: line.price }) } : each)), reads: [...one.reads, { id: `${one.id}-today`, at, by: 'petra', many: one.lines.length }] })) }
}

/** The tags on the shelves: written down as right one quarter ago, printed twice since for what came down in price, and a few of those still say the old one. */
export function tagsIn(rows: readonly Row[], now: number, currency: string): PriceTag[] {
  const all = rows.flatMap((row, n) => { const cents = row.table === TABLE && !row.bin && !row.id.startsWith('twice') ? centsIn(row.values.price, currency) : undefined, was = centsIn(row.values.was, currency); return cents === undefined ? [] : [{ row: row.id, cents, was: was ?? cents, n }] })
  const down = all.filter((one) => one.was !== one.cents), left = 6, at = (back: number, hour: number) => midnight(now, -back) + hour * HOUR, tag = (id: string, by: string, when: number, lines: PriceTag['lines'], had?: true): PriceTag => ({ id, table: TABLE, price: 'price', lines, ...(had ? { had } : {}), by, at: when })
  const first = all.filter((one) => one.n % 40 !== 7).map((one) => ({ row: one.row, cents: one.was, n: 1 })), go = down.slice(left), half = Math.ceil(go.length / 2), said = (some: typeof go) => some.map((one, n) => ({ row: one.row, cents: one.cents, n: n % 7 ? 1 : 2 }))
  return [...Array.from({ length: Math.ceil(first.length / LINES) }, (_, n) => tag(`tag-had-${n + 1}`, 'petra', at(90, 8), first.slice(n * LINES, (n + 1) * LINES), true)), ...(go.length ? [tag('tag-1', 'suki', at(37, 9), said(go.slice(0, half)))] : []), ...(go.length > half ? [tag('tag-2', 'mai', at(36, 10), said(go.slice(half)))] : [])]
}
