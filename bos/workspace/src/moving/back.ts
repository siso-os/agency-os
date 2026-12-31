// origin: siso build. The way back: what was made, changed or taken out here since the business came in, in the same file format and with the old system's own
// ids, so that going back loses no sale. The old system reads it as it would any file of changes. What the format has no line for is counted and named.
//
// Every record here is said again as a line, also those that did not change: the sums at the end are of the whole business as it stands here now.
import { billSum } from '../base/bill-sum.ts'
import type { Batch, Bill, Buy, Buyer, House, Kind, Order, Payment, Person, Role, Row, Supply, Trip } from '../base/model.ts'
import { sumOf } from '../base/order-sum.ts'
import type { OpeningDebt } from '../debts/kinds.ts'
import { returned } from '../order-rules/api.ts'
import type { Run } from '../server/sql.ts'
import { shelfOf } from '../stock/lots.ts'
import { FORMAT, Owed, VERSION, addTo, saidBy, writer, type Area, type Head, type Line, type SoldLine, type Sums } from './format.ts'
import { historyOf, homesIn } from './homes.ts'
import { first, hasMoving, markOf, read, sealOf } from './move.ts'

export interface WentBack { path: string; bytes: number; made: number; /** New here, changed here, and taken out here, by area. */ areas: Partial<Record<Area, { new: number; changed: number; gone: number }>>
  /** Written with one line that evens out what the format cannot say (a percentage off, a charge): the total is right, the detail is not the same. */ evened: string[]
  /** Made here and not in the file, because the format has no line for it: so many of each kind. */ not: Record<string, number>; /** These need a hand: what they are and why. */ hand: { area: Area; id: string; why: string }[]; ms: number }
const STATE = { draft: 'draft', confirmed: 'open', ready: 'ready', over: 'done', cancelled: 'cancelled' } as const
/** Kinds that say how the app is set up or what it did itself, and are nobody's work to carry over. */
const QUIET = new Set(['house', 'table', 'role', 'person', 'deed', 'past', 'job', 'seen', 'view', 'pair', 'night', 'supply', 'trip', 'buyer'])
type Sold = { id: string; words: string; count: number; price: number; off?: { percent: string } | { cents: number }; tax?: string; stock?: string }

/** Its lines in the words of the format, and whether they had to be evened out to come to the same total. */
function soldAs(one: { lines: Sold[]; off?: { percent: string } | { cents: number }; taxIn?: boolean; tax?: string }, all: number, old: (kind: Kind, id: string) => string): { lines: SoldLine[]; off?: number; taxIn?: boolean; evened: boolean } {
  const cents = (off: Sold['off']) => (off && 'cents' in off ? off.cents : 0), plain = [one.off, ...one.lines.map((each) => each.off)].every((off) => !off || 'cents' in off)
  const line = ({ id, words, count, price, off, tax, stock }: Sold): SoldLine => ({ id, words, count, price, ...(cents(off) ? { off: cents(off) } : {}), tax: tax ?? one.tax ?? '0', ...(stock ? { product: old('row', stock) } : {}) })
  const lines = one.lines.map(line), off = cents(one.off), again = sumOf({ lines: lines.map((each) => ({ ...each, tax: each.tax!, ...(each.off ? { off: { cents: each.off } } : { off: undefined }) })), ...(off ? { off: { cents: off } } : {}), ...(one.taxIn ? { taxIn: true } : {}) }).all
  if (plain && again === all) return { lines, ...(off ? { off } : {}), ...(one.taxIn ? { taxIn: true } : {}), evened: false }
  const bare = lines.map(({ off: _off, ...each }) => each), gross = sumOf({ lines: bare.map((each) => ({ ...each, tax: each.tax! })), taxIn: true }).all, more = all - gross
  return { lines: more > 0 ? [...bare, { id: 'evened', words: 'Charges and tax', count: 1, price: more, tax: '0' }] : bare, ...(more < 0 ? { off: -more } : {}), taxIn: true, evened: true }
}

export function writeBack(run: Run, path: string, { now = Date.now() }: { now?: number } = {}): WentBack {
  const began = performance.now(), had = hasMoving(run) ? first(run, 'SELECT source, made, first FROM moving_runs WHERE undone IS NULL ORDER BY run DESC LIMIT 1') : undefined
  if (!had) throw new Error('Nothing was brought in from another system, so there is nothing to go back to.')
  const source = String(had.source), mark = markOf(source), house: House = read(run, 'house')[0]!, digits = new Intl.NumberFormat('en', { style: 'currency', currency: house.currency }).resolvedOptions().maximumFractionDigits ?? 0
  const homes = homesIn(read(run, 'table'), mark, house.lang === 'vi', house.me, Number(had.first)), key = (kind: string, id: string) => `${kind}/${id}`
  const done: WentBack = { path, bytes: 0, made: Math.max(now, Number(had.made) + 1), areas: {}, evened: [], not: {}, hand: [], ms: 0 }, sums: Sums = {}, owed = new Owed()
  const olds = new Map<string, { old: string; seal: string; area: Area }>(); for (const one of run('SELECT kind, id, old, seal, area FROM moving_items WHERE source = ?', source)) olds.set(key(String(one.kind), String(one.id)), { old: String(one.old), seal: String(one.seal), area: String(one.area) as Area })
  const old = (kind: Kind, id: string) => olds.get(key(kind, id))?.old ?? id
  const head: Head = { format: FORMAT, version: VERSION, source, made: done.made, kind: 'changes', after: Number(had.made), name: house.name, currency: house.currency, digits }, out = writer(path, head)
  const each = function* <T>(kind: Kind): Generator<{ one: T; id: string; led: { old: string; seal: string } | undefined; same: boolean }> { for (const it of run('SELECT kind, id, value FROM items WHERE kind = ?', kind)) { const text = String(it.value), id = String(it.id), led = olds.get(key(kind, id)); yield { one: JSON.parse(text) as T, id, led, same: !!led && (led.seal === '' || sealOf(text) === led.seal) } } }
  const said = (line: Line, led: unknown, same: boolean) => { addTo(sums, line.area, saidBy(line)); if (same) return; out.line(line); const at = (done.areas[line.area] ??= { new: 0, changed: 0, gone: 0 }); if (led) at.changed += 1; else at.new += 1 }
  const gone = new Set(olds.keys()), here = (kind: string, id: string) => { gone.delete(key(kind, id)) }
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined), whole = (value: unknown) => (typeof value === 'number' ? Math.round(value * 10 ** digits) : undefined), some = <T extends object>(all: T): T => Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined && value !== '')) as T
  const day = (at: number) => new Date(at).toISOString().slice(0, 10)

  for (const { one, id, led, same } of each<Role>('role')) { here('role', id); if (led?.old !== '*none' && (led || !id.startsWith('ready.'))) said({ area: 'role', id: old('role', id), name: one.name }, led, same) }
  for (const { one, id, led, same } of each<Person>('person')) { here('person', id); if (one.agent || (!led && one.access === 'owner')) continue; const [role, ...also] = (one.roles ?? []).map((each) => old('role', each)).filter((each) => each !== '*none'); said(some({ area: 'staff', id: old('person', id), name: one.name, role, also: also.length ? also : undefined, title: text(one.role), email: text(one.email), phone: text(one.phone), since: one.since, left: one.left ? day(one.left) : undefined, noSuppliers: one.exception?.rights?.includes('suppliers') || undefined }), led, same) }
  const rows = { product: [] as Row[], customer: [] as Row[], supplier: [] as Row[] }, part = (one: Row): Area | undefined => (one.table === homes.goods.id ? 'product' : one.table === homes.people.id ? 'customer' : one.table === homes.makers.id ? 'supplier' : undefined)
  const buyers = new Map<string, { one: Buyer; same: boolean }>(); for (const { one, id, same } of each<Buyer>('buyer')) { here('buyer', id); buyers.set(id, { one, same }) }
  for (const { one, id } of each<Row>('row')) { here('row', id); const area = part(one) as keyof typeof rows | undefined; if (area) rows[area].push(one); else done.not.row = (done.not.row ?? 0) + 1 }
  const isSame = (one: Row) => { const led = olds.get(key('row', one.id)); return { led, same: !!led && sealOf(JSON.stringify(one)) === led.seal } }, who = (one: Row, at: Record<string, string>) => ({ name: text(one.values[at.name!]) ?? '', email: text(one.values[at.email!]), phone: text(one.values[at.phone!]), town: text(one.values[at.town!]), address: text(one.values[at.address!]), note: text(one.values[at.note!]), at: one.made ?? one.at })
  const history = historyOf(homes, mark); for (const one of rows.supplier) { const { led, same } = isSame(one); said(some({ area: 'supplier', id: old('row', one.id), ...who(one, homes.at.makers), history: history && text(one.values[history]) }), led, same) }
  addTo(sums, 'file', { n: Number(first(run, 'SELECT COUNT(*) AS n FROM moving_files WHERE source = ?', source)?.n ?? 0) })
  const at = homes.at.goods, known = new Set(Object.values(at)), facts = homes.goods.fields.filter((one) => !known.has(one.id) && one.type === 'text'), choices = homes.goods.fields.find((one) => one.id === at.group)?.options ?? []
  const pictures = new Map<string, string>(); for (const one of run('SELECT old, place FROM moving_files WHERE source = ?', source)) pictures.set(String(one.place), String(one.old))
  for (const one of rows.product) {
    const { led, same } = isSame(one), { values } = one, from = text(values[at.from!]), group = text(values[at.group!]), specs = same ? {} : Object.fromEntries(facts.flatMap((fact) => { const said = text(values[fact.id]); return said ? [[fact.name, said]] : [] })), photos = same ? [] : [values[at.picture!]].flat().flatMap((each) => (typeof each === 'string' && pictures.has(each) ? [pictures.get(each)!] : []))
    said(some({ area: 'product', id: old('row', one.id), name: text(values[at.name!]) ?? '', code: text(values[at.code!]), brand: text(values[at.brand!]), group: group ? (choices.find((each) => each.id === group)?.label ?? group) : undefined, price: whole(values[at.price!]), was: whole(values[at.was!]), cost: whole(values[at.cost!]), supplier: from ? old('row', from) : undefined, about: text(values[at.about!]), online: values[at.online!] === true ? true : undefined, specs: Object.keys(specs).length ? specs : undefined, photos: photos.length ? photos : undefined, at: one.made ?? one.at }), led, same)
  }
  for (const { one, id, led, same } of each<Supply>('supply')) { here('supply', id); if (led) { for (const line of one.lines) addTo(sums, 'offer', { n: 1, price: line.price ?? 0 }); if (!same) done.hand.push({ area: 'offer', id: old('row', one.seller), why: 'The price list of this supplier was read again here. Ask them for it once more.' }) } else done.not.supply = (done.not.supply ?? 0) + 1 }
  for (const { id } of each<object>('pair')) here('pair', id)

  // What lies on the shelf is what the app's own shelf says today, whatever moved it.
  const trips = new Map<string, Trip[]>(), batches = new Map<string, Batch[]>(); for (const { one, id } of each<Trip>('trip')) { here('trip', id); const all = trips.get(one.row); if (all) all.push(one); else trips.set(one.row, [one]) }
  for (const { one, id } of each<Batch>('batch')) { here('batch', id); const all = batches.get(one.row); if (all) all.push(one); else batches.set(one.row, [one]) }
  const rules = new Map(rows.product.map((one) => [one.id, one.lots?.by ?? 'first'] as const))
  for (const [row, all] of batches) {
    const own = trips.get(row) ?? [], untouched = all.every((one) => olds.has(key('batch', one.id))) && own.every((one) => olds.has(key('trip', one.id))), shelf = untouched ? undefined : shelfOf({ rule: rules.get(row) ?? 'first', batches: all, trips: own, today: day(now) })
    if (shelf?.short) done.hand.push({ area: 'batch', id: old('row', row), why: `${shelf.short} more were sold than the shelf had. Count them.` })
    for (const one of all) {
      const led = olds.get(key('batch', one.id)), lot = shelf?.lots.find((each) => each.batch.id === one.id), left = shelf ? (lot?.left ?? 0) : (own.find((each) => each.batch === one.id && each.do === 'in')?.n ?? 0), worth = shelf ? lot?.value : one.total, came = own.find((each) => each.id === `${one.id}-in`)?.n ?? 0
      said(some({ area: 'batch', id: old('batch', one.id), product: old('row', row), left, day: one.came, code: text(one.code), supplier: one.from ? old('row', one.from) : undefined, until: one.until, cost: lot?.cents ?? one.cents, worth }), led, !!led && sealOf(JSON.stringify(one)) === led.seal && left === came)
    }
  }
  for (const one of rows.customer) {
    const { led, same } = isSame(one), more = buyers.get(one.id), extra = more?.one, people = extra?.people?.map(({ id, name, does, phone, email, main, yes }) => some({ id, name, does, phone, email, main, yes }))
    said(some({ area: 'customer', id: old('row', one.id), ...who(one, homes.at.people), is: extra?.is, supplier: extra?.seller ? old('row', extra.seller) : undefined, firm: extra?.firm ? { name: extra.firm.name ?? '', tax: extra.firm.tax ?? '', place: extra.firm.place ?? '' } : undefined, contacts: people?.length ? people : undefined } as Extract<Line, { area: 'customer' }>), led, same && (more ? more.same : !olds.has(key('buyer', one.id))))
  }
  const customers = new Set(rows.customer.map((one) => one.id)), whom = (one: { row?: string; who: string }) => ({ customer: one.row && customers.has(one.row) ? old('row', one.row) : undefined, who: text(one.who) }), by = (id: string) => (olds.has(key('person', id)) ? old('person', id) : undefined)
  const evened = (area: Area, id: string, number: string, is: boolean, same: boolean) => { if (is && !same) done.evened.push(`${area}/${id} (${number})`) }
  for (const { one, id, led, same } of each<Order>('order')) {
    here('order', id); const all = sumOf(one).all, sold = soldAs(one, all, old), back = one.back?.map((each) => some({ id: each.id, at: each.at, why: text(each.why), lines: each.lines.map(({ line, count }) => ({ line, count })) })), said1 = returned(one).all
    const again = back?.length ? returned({ lines: sold.lines.map((each) => ({ id: each.id, words: each.words, count: each.count, price: each.price, tax: each.tax!, ...(each.off ? { off: { cents: each.off } } : {}) })), ...(sold.off ? { off: { cents: sold.off } } : {}), ...(sold.taxIn ? { taxIn: true } : {}), back: one.back! }).all : 0
    if (!same && again !== said1) done.hand.push({ area: 'order', id: old('order', id), why: `${one.number}: ${said1} came back here, and by the lines of the file it is ${again}.` }); if (!sold.lines.length) { done.hand.push({ area: 'order', id: old('order', id), why: `${one.number} has no lines yet.` }); continue }
    evened('order', old('order', id), one.number, sold.evened, same); owed.order(id, one.state === 'cancelled' ? 0 : all - again, one.state === 'over')
    said(some({ area: 'order', id: old('order', id), number: one.number, ...whom(one), at: one.at, by: by(one.by), state: STATE[one.state], day: one.day, lines: sold.lines, off: sold.off, taxIn: sold.taxIn, returns: back?.length ? back : undefined, channel: text(one.channel), place: text(one.place), note: text(one.note), total: all, returned: again || undefined }), led, same)
  }
  for (const { one, id, led, same } of each<Bill>('bill')) {
    here('bill', id); if (one.way !== 'in') { done.not.bill = (done.not.bill ?? 0) + 1; continue }
    const all = billSum(one).all, sold = soldAs(one, all, old); if (!sold.lines.length) { done.hand.push({ area: 'invoice', id: old('bill', id), why: `${one.number} has no lines yet.` }); continue } evened('invoice', old('bill', id), one.number, sold.evened, same)
    owed.invoice(id, one.order, all, { paid: one.state === 'paid', counts: one.state === 'sent' || one.state === 'paid' })
    said(some({ area: 'invoice', id: old('bill', id), number: one.number, order: one.order ? old('order', one.order) : undefined, ...whom(one), at: one.at, by: by(one.by), sent: one.sent, due: one.due, state: one.state, paid: one.paid, lines: sold.lines, off: sold.off, taxIn: sold.taxIn, total: all }), led, same)
  }
  // One that turns another back stands under it.
  const turns: Parameters<typeof said>[] = []
  for (const { one, id, led, same } of each<Payment>('payment')) {
    here('payment', id); if (!one.order && !one.bill) { done.not.payment = (done.not.payment ?? 0) + 1; continue }
    owed.payment(one.order, one.bill ?? '', one.dir, one.amount)
    const line = some({ area: 'payment' as const, id: old('payment', id), order: one.order ? old('order', one.order) : undefined, invoice: one.bill ? old('bill', one.bill) : undefined, at: one.at, by: by(one.by), day: one.on, dir: one.dir, way: one.way, for: one.for, amount: one.amount, turns: one.turns ? old('payment', one.turns) : undefined, why: text(one.why) })
    if (one.turns) turns.push([line, led, same]); else said(line, led, same)
  }
  for (const one of turns) said(...one)
  for (const { one, id, led, same } of each<OpeningDebt>('openingDebt')) { here('openingDebt', id); owed.debt('theirs', one.cents); said(some({ area: 'debt', id: old('openingDebt', id), side: 'theirs', customer: one.row ? old('row', one.row) : undefined, number: one.number, day: one.on, due: one.due, undated: one.due ? undefined : (true as const), amount: one.cents, words: text(one.words) }), led, same) }
  for (const { one, id, led, same } of each<Buy>('buy')) { here('buy', id); if (!led) { done.not.buy = (done.not.buy ?? 0) + 1; continue } owed.debt('ours', one.extra ?? 0); addTo(sums, 'debt', { n: 1, theirs: 0, ours: one.extra ?? 0 }); if (!same) done.hand.push({ area: 'debt', id: led.old, why: `${one.number}: this debt to a supplier was changed or paid here.` }) }
  for (const { id } of each<object>('account')) here('account', id)
  // Money in the bank and in the box goes on by itself once the sales and payments are there: only how it began is known, and that is as it was.
  const banks = [...olds].filter(([one]) => one.startsWith('account/')).length; addTo(sums, 'account', { n: banks, cash: house.book?.cash ?? 0, bank: house.book?.bank ?? 0 })
  for (const { kind, n } of [...run('SELECT kind, COUNT(DISTINCT item) AS n FROM log WHERE n > (SELECT MIN(until) FROM moving_runs WHERE undone IS NULL AND source = ?) GROUP BY kind', source)].map((one) => ({ kind: String(one.kind), n: Number(one.n) }))) if (!QUIET.has(kind) && !['row', 'order', 'bill', 'payment', 'openingDebt', 'buy', 'batch', 'account'].includes(kind)) done.not[kind] = n
  for (const at of gone) {
    const led = olds.get(at)!, kind = at.slice(0, at.indexOf('/')); if (!led.seal || led.old.startsWith('*') || ['house', 'table', 'trip', 'buyer', 'pair', 'supply'].includes(kind)) continue
    out.line({ area: 'gone', id: led.old, of: led.area as Exclude<Area, 'gone'> }); (done.areas[led.area] ??= { new: 0, changed: 0, gone: 0 }).gone += 1
  }
  out.end(owed.all(), sums); done.bytes = out.size(); done.ms = Math.round(performance.now() - began); return done
}
