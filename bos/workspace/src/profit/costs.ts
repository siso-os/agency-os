// origin: a partner's rules, taken over and set on the box. What money is spent on, in two levels: the large ones a house starts with, and what is in each.
// A paper keeps the word it was written with. Where that word belongs is decided by the day the money went, so sorting them anew leaves past months alone. Pure.
import { fold } from '../base/fold.ts'
import type { Box } from '../base/box.ts'
import type { Cost, Lang } from '../base/model.ts'
import type { World } from '../base/line.ts'

interface Known { id: string; en: string; vi: string; /** What else it goes by. */ or?: string[] }
/** The large ones. `aside`: the money goes, and it is no cost: goods come for it, or it was never earned. */
const TOPS: (Known & { aside?: true; has: Known[] })[] = [
  { id: 'people', en: 'People', vi: 'Con người', has: [{ id: 'wages', en: 'Wages', vi: 'Tiền lương', or: ['Lương', 'Salaries', 'Wages and insurance', 'Chi lương thưởng bảo hiểm'] }] },
  { id: 'place', en: 'Premises', vi: 'Mặt bằng', has: [{ id: 'fixed', en: 'Fixed costs', vi: 'Chi cố định' }, { id: 'rent', en: 'Rent', vi: 'Tiền thuê' }, { id: 'power', en: 'Power and water', vi: 'Điện nước' }, { id: 'repairs', en: 'Repairs', vi: 'Sửa chữa' }, { id: 'insurance', en: 'Insurance', vi: 'Bảo hiểm' }] },
  { id: 'selling', en: 'Selling', vi: 'Bán hàng và quảng cáo', has: [{ id: 'adverts', en: 'Advertising', vi: 'Quảng cáo' }] },
  { id: 'running', en: 'Running the office', vi: 'Điều hành', has: [{ id: 'outside', en: 'Outside services', vi: 'Chi dịch vụ thuê ngoài' }, { id: 'other', en: 'Other expenses', vi: 'Chi khác' }, { id: 'office', en: 'Office', vi: 'Văn phòng' }, { id: 'software', en: 'Software', vi: 'Phần mềm' }, { id: 'phone', en: 'Phone and internet', vi: 'Điện thoại và mạng' }, { id: 'fees', en: 'Bank fees', vi: 'Phí ngân hàng' }] },
  { id: 'finance', en: 'Finance', vi: 'Tài chính', has: [{ id: 'interest', en: 'Loan interest', vi: 'Chi lãi vay' }] },
  { id: 'road', en: 'Travel and food', vi: 'Đi lại và ăn uống', has: [{ id: 'travel', en: 'Travel', vi: 'Đi lại' }, { id: 'food', en: 'Food and drink', vi: 'Ăn uống' }] },
  { id: 'aside', en: 'Not a cost', vi: 'Không phải chi phí', aside: true, has: [{ id: 'stock', en: 'Stock', vi: 'Nhập hàng', or: ['Supplier payments', 'Chi thanh toán nhà cung cấp'] }, { id: 'tax', en: 'Tax', vi: 'Thuế', or: ['Tax back', 'Hoàn thuế'] }, { id: 'loan', en: 'Loan', vi: 'Trả nợ vay', or: ['Vay'] }, { id: 'owner', en: 'Taken out by the owner', vi: 'Chủ rút ra', or: ['Put in by the owner', 'Chủ góp vào'] }] },
]
/** Money that came in and was not earned: as much as money that goes and is no cost. The rest that comes in by hand is income. */
const LOOSE = 'loose'
export const NAMES = { loose: { en: 'Not sorted yet', vi: 'Chưa xếp loại' } } as const

/** Where a word stands: what it is, and the large one it is in. */
export interface Place { id: string; name: string; top: string; aside?: true }
export interface Kept { id: string; name: string; aside?: true; /** Somebody of the house made or changed it. */ own?: true; off?: true; has: { id: string; name: string; own?: true; off?: true }[] }
export interface Costs { /** Where a word a paper was written with belongs, on the day the money went. */ of: (word: string | undefined, day: string) => Place; name: (id: string) => string; /** As they are sorted on a day; with `loose` last when it holds anything. */ tree: (day: string) => Kept[] }

const step = (one: Cost, day: string) => [...one.steps].sort((a, z) => (a.from < z.from ? -1 : 1)).filter((each) => each.from <= day).at(-1)
export function costsOf(world: Pick<World, 'all' | 'one'>, lang: Lang = world.one('house', 'house')?.lang ?? 'en'): Costs {
  const own = new Map(world.all('cost').map((one) => [one.id, one])), byWord = new Map<string, string>(), began = new Map<string, { under?: string; aside?: true }>(), names = new Map<string, string>([[LOOSE, NAMES.loose[lang]]]), order: string[] = []
  const know = (one: Known, under?: string, aside?: true) => { began.set(one.id, { ...(under ? { under } : {}), ...(aside ? { aside } : {}) }); names.set(one.id, one[lang]); order.push(one.id); if (under) for (const word of [one.en, one.vi, ...(one.or ?? [])]) byWord.set(fold(word), one.id) }
  for (const top of TOPS) { know(top, undefined, top.aside); for (const one of top.has) know(one, top.id) }
  for (const one of own.values()) { if (!began.has(one.id)) order.push(one.id); names.set(one.id, one.name); for (const word of [one.name, ...(one.was ?? [])]) byWord.set(fold(word.trim()), one.id) }
  const at = (id: string, day: string): { under?: string; aside?: true } => { const mine = own.get(id); return (mine && step(mine, day)) || began.get(id) || (mine?.steps.some((one) => one.under) ? { under: LOOSE } : {}) }
  const name = (id: string) => names.get(id) ?? (id.startsWith('~') ? id.slice(1) || NAMES.loose[lang] : id)
  const place = (id: string, day: string): Place => { const mine = at(id, day), top = mine.under ?? id, aside = mine.aside ?? (mine.under ? at(mine.under, day).aside : undefined); return { id, name: name(id), top, ...(aside ? { aside } : {}) } }
  return {
    name,
    of: (word, day) => { const said = (word ?? '').trim(), id = byWord.get(fold(said)); return id ? place(id, day) : { id: `~${said}`, name: said || NAMES.loose[lang], top: LOOSE } },
    tree: (day) => {
      const all = order.map((id) => ({ id, ...at(id, day), one: own.get(id) })), mark = (one: Cost | undefined) => ({ ...(one ? { own: true as const } : {}), ...(one?.off ? { off: true as const } : {}) })
      return all.filter((one) => !one.under).map((top) => ({ id: top.id, name: name(top.id), ...(top.aside ? { aside: true as const } : {}), ...mark(top.one), has: all.filter((one) => one.under === top.id).map((one) => ({ id: one.id, name: name(one.id), ...mark(one.one) })) }))
    },
  }
}
/** The words to pick from when money is written down, those that are no cost last. */
export const wordsOf = (costs: Costs, day: string): string[] => costs.tree(day).flatMap((top) => top.has.flatMap((one) => (one.off ? [] : [one.name])))

/** Where one of ours stands before a house says otherwise. */
export const beganAs = (id: string): Cost['steps'][number] | undefined => { const top = TOPS.find((one) => one.id === id || one.has.some((each) => each.id === id)); return top && { from: '0000-01-01', ...(top.id === id ? (top.aside ? { aside: true } : {}) : { under: top.id }) } }
export type Wrong = 'name' | 'twice' | 'under' | 'empty'
/** Name, move or put away one; or make one. `from`: the day from which it stands where it is put; before it, a new one was not sorted. */
export function sortCost(box: Box, said: { id?: string; name: string; under?: string; aside?: boolean; off?: boolean; from: string }): Wrong | Cost {
  const costs = costsOf(box), name = said.name.trim(), tree = costs.tree(said.from), had = said.id ? box.one('cost', said.id) : undefined, there = costs.of(name, said.from), id = said.id ?? `cost-${fold(name).replace(/[^a-z0-9]+/g, '-')}`
  if (!name) return 'name'
  if (!there.id.startsWith('~') ? there.id !== id : tree.some((one) => one.id !== id && fold(one.name) === fold(name))) return 'twice'
  // Two levels, no more: what holds others is not put into another, and nothing is put into itself.
  if (said.under && (said.under === id || !tree.some((one) => one.id === said.under) || tree.some((one) => one.id === id && one.has.length))) return 'under'
  if (said.off && tree.some((one) => one.id === id && one.has.some((each) => !each.off))) return 'empty'
  const was = said.id && !said.id.startsWith('~') ? costs.name(said.id) : undefined, next = { from: said.from, ...(said.under ? { under: said.under } : {}), ...(said.aside ? { aside: true as const } : {}) }
  const old = had?.steps ?? (was ? [{ from: '0000-01-01', ...(tree.find((one) => one.id === id) ? (tree.find((one) => one.id === id)!.aside ? { aside: true as const } : {}) : { under: tree.find((one) => one.has.some((each) => each.id === id))?.id ?? LOOSE }) }] : []), last = old.at(-1), moved = !last || last.under !== next.under || !!last.aside !== !!next.aside
  const steps = moved ? [...old.filter((one) => one.from < said.from), next] : old, words = [...new Set([...(had?.was ?? []), ...(was && was !== name ? [was] : [])])]
  return box.put('cost', { id, name, ...(words.length ? { was: words } : {}), steps, ...(said.off ? { off: true as const } : {}), by: had?.by ?? box.me, at: had?.at ?? Date.now() })
}
