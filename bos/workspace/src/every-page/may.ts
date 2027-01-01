// origin: siso build. What a job may do with what stands on a page, in a plain sentence or two, read from its rights. Nobody writes it for a business,
// so it is there for every client and every job, those made later too, and it cannot say what is no longer so.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import type { Lot, Person, Role, RolePart, Table } from '../base/model.ts'
import { ALWAYS, closedTo, columnIn, hiddenSupplier, limitsOf, lotOf, noSupplierPrices, PAGE, pagesOf, READ, tableLot } from '../roles/api.ts'

/** The pages on which a table stands, and not a part of a role. */
const GOODS: ReadonlySet<string> = new Set(['goods', 'stock', 'words', 'supply'])
/** Where something is sold, and where it shows what it cost us and who it came from. */
const SOLD: ReadonlySet<string> = new Set(['orders', 'till']), COSTED: ReadonlySet<string> = new Set(['goods', 'stock', 'buying'])
/** Everybody has these for themselves, and what each is for says so already: another line about it would be noise. */
const THEIRS: ReadonlySet<string> = new Set(['time', 'daily', 'pay', 'checks', 'coach', 'flow', 'calendar', 'rota', 'profit'])
/** `change`: all of it. `add` and `mend`: one of the two. `own`: only what is theirs. `look`: nothing to change. */
export type May = 'change' | 'add' | 'mend' | 'own' | 'look'

/** What is sold; where nothing is, what is counted. */
const goodsOf = (box: Pick<Box, 'all'>): Table[] => { const all = box.all('table'), sold = all.filter((one) => one.sell); return sold.length ? sold : all.filter((one) => one.stock) }
/** What these roles have on a page, or nothing when no right speaks of it: Home, a page of one's own. */
function lotsOn(box: Pick<Box, 'all'>, roles: readonly Role[], page: string): Lot[] {
  if (GOODS.has(page)) return goodsOf(box).flatMap((table) => roles.map((role) => tableLot(role, table.id)))
  const part = (page === 'customers' ? 'customers' : PAGE[page]) as RolePart | undefined, lots = part ? roles.map((role) => lotOf(role, part)) : []
  // What customers owe may be somebody's without the other bills (`owedOf`).
  if (page === 'debts' && !lots.some((one) => one.sees === 'all')) return roles.map((role) => lotOf(role, 'owed'))
  // The books are kept by whoever has every bill. Anybody else who opens the page reads what was sold.
  return page === 'profit' && !lots.some((one) => one.sees === 'all') ? [READ] : lots
}
export function mayOn(box: Pick<Box, 'all'>, roles: readonly Role[], page: string): May | undefined {
  const lots = lotsOn(box, roles, page).filter((one) => one.sees !== 'none')
  if (!lots.length) return undefined
  if (lots.every((one) => one.sees === 'own')) return 'own'
  const add = lots.some((one) => one.add), change = lots.some((one) => one.change)
  return add && change ? 'change' : change ? 'mend' : add ? 'add' : 'look'
}
export const SAYS: Record<Lang, Record<Exclude<May, 'change'> | 'cost' | 'price' | 'cuts' | 'fixed' | 'from' | 'both', string>> = {
  en: { add: 'You may add things here, not change them.', mend: 'You may change what is here, not add to it.', own: 'You see only your own here.', look: 'You look here. Changing is for somebody else.', cost: 'You do not see what things cost us.', price: 'You do not set the prices.', cuts: 'You may lower a price.', fixed: 'A price is as it stands. Ask before you lower one.', from: 'You do not see who we buy from.', both: 'You do not see what things cost us or who we buy from.' },
  vi: { add: 'Bạn được thêm ở đây, không được sửa.', mend: 'Bạn được sửa những gì có ở đây, không được thêm.', own: 'Bạn chỉ thấy phần của mình ở đây.', look: 'Bạn chỉ xem ở đây. Người khác sửa.', cost: 'Bạn không thấy giá nhập.', price: 'Bạn không đặt giá bán.', cuts: 'Bạn được giảm giá.', fixed: 'Giá giữ nguyên. Hãy hỏi trước khi giảm.', from: 'Bạn không thấy hàng mua từ ai.', both: 'Bạn không thấy giá nhập và hàng mua từ ai.' },
}
/** Whether one of these roles changes the price of something that is sold. */
const pricing = (tables: readonly Table[], roles: readonly Role[]): boolean => tables.some((table) => { const price = table.fields.find(({ id }) => id === table.sell?.price); return !!price && roles.some((role) => columnIn(tableLot(role, table.id), price, role.id) === 'free') })
/** For an owner: which jobs open a page, and how far each may go there. Only when there is a difference to tell. `price`: who sets the prices, where not all do. */
export function jobsOn(box: Box, page: string): { may: May | 'price'; names: string[] }[] {
  const groups = new Map<May | 'price', string[]>(), tables = page === 'goods' ? goodsOf(box) : [], put = (may: May | 'price', name: string) => groups.set(may, [...(groups.get(may) ?? []), name])
  for (const role of [...box.all('role')].sort((a, z) => a.order - z.order)) {
    const one = { id: '', name: '', access: 'member', roles: [role.id] } as unknown as Person, pages = pagesOf(box, one), may = mayOn(box, [role], page)
    if (!may || (pages && !ALWAYS.has(page) && !pages.has(page)) || closedTo(box, one).has(page)) continue
    put(may, role.name); if ((may === 'change' || may === 'mend') && pricing(tables, [role])) put('price', role.name)
  }
  if (groups.get('price')?.length === (groups.get('change')?.length ?? 0) + (groups.get('mend')?.length ?? 0)) groups.delete('price')
  return groups.size > 1 || (groups.size === 1 && !groups.has('change')) ? (['change', 'price', 'mend', 'add', 'own', 'look'] as const).flatMap((may) => (groups.has(may) ? [{ may, names: groups.get(may)! }] : [])) : []
}
/** For whoever stands on the page: what their job lets them do, and what it keeps from them. Nothing for an owner, or where no right speaks of it. */
export function sayMay(box: Pick<Box, 'all' | 'one'>, me: Person, page: string, lang: Lang): string[] {
  const limits = limitsOf(box as Box, me), roles = limits[0]?.roles ?? [], may = roles.length ? mayOn(box, roles, page) : undefined, says = SAYS[lang], out: string[] = []
  if (!roles.length) return out
  // Whoever may do all of it needs no word about it: the line above already says what to do.
  if (may && may !== 'change' && !THEIRS.has(page)) out.push(says[may])
  const tables = goodsOf(box)
  if (page === 'goods' && (may === 'change' || may === 'mend') && tables.some((one) => one.sell?.price) && !pricing(tables, roles)) out.push(says.price)
  // Who only packs an order has no price to speak of.
  if (SOLD.has(page) && (may === 'change' || may === 'add')) out.push(roles.some((one) => one.cuts) ? says.cuts : says.fixed)
  if (COSTED.has(page)) {
    const from = hiddenSupplier(limits), cost = noSupplierPrices(box as Box, limits)
    if (from || cost) out.push(from && cost ? says.both : from ? says.from : says.cost)
  }
  return out
}

/** All that the card of a page adds to its words: the lines for whoever stands there, whether they only look, and for an owner the jobs side by side. */
export function rightsOn(box: Box, me: Person, owner: boolean, page: string, lang: Lang): { mine: string[]; looks: boolean; jobs: ReturnType<typeof jobsOn> } {
  return owner ? { mine: [], looks: false, jobs: jobsOn(box, page) } : { mine: sayMay(box, me, page, lang), looks: mayOn(box, limitsOf(box, me)[0]?.roles ?? [], page) === 'look', jobs: [] }
}
