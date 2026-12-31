// origin: a partner's rules, taken over as code and set on the box. What a customer is to us: a person, a firm, a dealer, somebody who sells for us, a
// project. The price group says it until somebody picks. An invoice to a firm or a dealer carries its legal name, its tax number and its address; without all
// three it does not go out. Everybody else is a sale like any other. Pure: the till, an order, the web shop and the server ask the same here.
import type { Bill, BuyerIs, Change, Firm, Lang, Order } from '../base/model.ts'
import { isHushed } from './hush.ts'
import { buyerOf, groupFor, type Here } from './price.ts'

export const BUYERS: BuyerIs[] = ['person', 'firm', 'dealer', 'seller', 'project']
export interface Kinded { is: BuyerIs; /** Who says so: somebody picked it, their price group suggests it, or nobody did. */ says: 'own' | 'group' | 'nobody' }
export function kindOf(here: Here, row: string | undefined): Kinded {
  const own = buyerOf(here, row)?.is; if (own) return { is: own, says: 'own' }
  const group = groupFor(here, row)?.is; return group ? { is: group, says: 'group' } : { is: 'person', says: 'nobody' }
}
/** An invoice to one of these names the firm. */
export const namesFirm = (is: BuyerIs) => is === 'firm' || is === 'dealer'
export type Lack = 'name' | 'tax' | 'place' | 'taxWrong'
/** Letters and figures, five of them figures at least: every country writes its own. */
const TAX = /^[\p{L}\d][\p{L}\d .\-/]{4,23}$/u
export const taxOk = (tax: string) => TAX.test(tax.trim()) && (tax.match(/\d/g)?.length ?? 0) >= 5
export function lacksOf(firm: Partial<Firm> | undefined): Lack[] {
  const has = (one: string | undefined) => !!one?.trim()
  return [...(has(firm?.name) ? [] : ['name' as const]), ...(has(firm?.tax) ? (taxOk(firm!.tax!) ? [] : ['taxWrong' as const]) : ['tax' as const]), ...(has(firm?.place) ? [] : ['place' as const])]
}
export const firmOf = (typed: Partial<Firm>): Firm => ({ name: (typed.name ?? '').trim(), tax: (typed.tax ?? '').trim(), place: (typed.place ?? '').trim() })
/** What is still missing before a bill can go out to them. Nothing for whoever buys as a person. */
export const lacks = (here: Here, row: string | undefined): Lack[] => (row && namesFirm(kindOf(here, row).is) ? lacksOf(buyerOf(here, row)?.firm) : [])
export const taxLine = (tax: string, lang: Lang) => `${lang === 'vi' ? 'Mã số thuế' : 'Tax no.'} ${tax}`
/** How an invoice names them, when they are a firm we know all of. */
export function onPaper(here: Here, row: string | undefined): Pick<Bill, 'who' | 'address'> | undefined {
  const firm = row && namesFirm(kindOf(here, row).is) ? buyerOf(here, row)?.firm : undefined
  return firm && !lacksOf(firm).length ? { who: firm.name, address: `${firm.place}\n${taxLine(firm.tax, here.one('house', 'house')?.lang ?? 'en')}` } : undefined
}
/** Somebody typed their name and picked nobody: it is them all the same. Whoever writes it (`by`) is not told of a firm they do not know of: a no would say that it is here. */
const called = (here: Here, who: string, by?: string) => (who.trim() ? here.all('buyer').find((one) => { if (by && isHushed(here, here.one('person', by), 'buyer', one)) return false; const row = here.one('row', one.id), head = row && here.one('table', row.table)?.fields[0]?.id; return !!row && !row.bin && !!head && [row.values[head], one.firm?.name].some((name) => typeof name === 'string' && plain(name) === plain(who)) })?.id : undefined)
const plain = (words: string | undefined) => (words ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
const billRow = (here: Here, bill: Bill, by?: string) => bill.row ?? (here.one('order', bill.order) as Order | undefined)?.row ?? called(here, bill.who, by)
/** The same invoice, with the firm on it as it stands on the customer. */
export const named = (here: Here, bill: Bill): Bill => ({ ...bill, ...(bill.way === 'in' ? onPaper(here, billRow(here, bill)) : {}) })
/** What its firm still lacks before it can go out. */
export const lacksFor = (here: Here, bill: Bill): Lack[] => (bill.way === 'in' ? lacks(here, billRow(here, bill)) : [])
/** An invoice of ours on its way out, to a firm, that does not say who that firm is. What a bank wrote by itself went to nobody. */
export function wrongPaper(here: Here, { of, was, now, by }: Pick<Change, 'of' | 'was' | 'now'> & { by?: string }): 'lacks' | 'paper' | undefined {
  const a = was as Bill | null, z = now as Bill | null
  if (of !== 'bill' || !z || z.way !== 'in' || (z.state !== 'sent' && z.state !== 'paid') || (a && a.state !== 'draft') || z.turns || (z.heap && !z.number)) return
  const row = billRow(here, z, by); if (!row || !namesFirm(kindOf(here, row).is)) return
  const firm = buyerOf(here, row)?.firm; if (lacksOf(firm).length) return 'lacks'
  const under = plain(z.address); return plain(z.who) === plain(firm!.name) && under.includes(plain(firm!.tax)) && under.includes(plain(firm!.place)) ? undefined : 'paper'
}
