// origin: siso build. Which one thing the page behind the conversation is about, and whether a question means that one or the whole business. The person can
// always say it themselves; until they do, the words decide, and it is said above the answer either way.
import type { Box } from '../base/box.ts'
import { foldVi } from '../base/fold.ts'
import { rowName } from '../base/href.ts'
import type { Bill, Order } from '../base/model.ts'
import { customerKeyOf, orderThread } from './from.ts'

export type Scope = 'this' | 'all'
export interface About {
  /** The address it was asked on, so two pages of one customer are one subject. */
  id: string
  name: string
  /** Whose papers they are, by the one key every sum goes by. */
  customer?: { key: string; row?: string }
  order?: string
  bill?: string
}

const ofPaper = (box: Box, one: Order | Bill, order?: Order): About => {
  const { key, row } = customerKeyOf(one, orderThread(order)), name = (row && rowName(box, row)) || one.who || ''
  return { id: key, name: name || (one as { number?: string }).number || '', customer: { key, ...(row ? { row } : {}) } }
}
/** Is this paper theirs? By the same key as every sum; without anybody in mind everything is. */
export const theirs = (about: About | undefined, one: Order | Bill, order?: Order): boolean => !about?.customer || customerKeyOf(one, orderThread(order)).key === about.customer.key
/** Nothing for a list, a board or a page of words: there the whole business is meant anyway. */
export function aboutOf(box: Box, [place, id, at, more]: readonly string[]): About | undefined {
  if (!place || !id) return undefined
  try {
    if (place === 'orders') {
      const order = box.one('order', id); if (order) { const one = ofPaper(box, order, order); return one.name ? { ...one, order: id } : undefined }
      const bill = id === 'bills' && at ? box.one('bill', at) : undefined; return bill && bill.way === 'in' ? { ...ofPaper(box, bill), bill: at! } : undefined
    }
    if (place === 'money') { const bill = box.one('bill', id); if (!bill || bill.way !== 'in') return undefined; const one = ofPaper(box, bill, box.one('order', bill.order)); return one.name ? { ...one, bill: id } : undefined }
    const row = place === 'customers' ? id : place === 'debts' ? id.split('|')[0]! : place === 'tables' && at === 'row' ? more : undefined
    if (row && box.one('row', row)) { const name = rowName(box, row); return name ? { id: row, name, customer: { key: row, row } } : undefined }
  } catch { /* On its way: the page itself waits for it, and until then there is nothing to be about. */ }
  return undefined
}

const THIS = /\b(this|that|these|their|theirs|they|them|he|she|his|him|her|hers|its)\b(?!\s+(week|month|year|quarter|morning|afternoon|evening|time|shop|business|company))|\b(khach nay|don nay|hoa don nay|nguoi nay|ho|anh ay|chi ay|co ay|khach do|don do)\b/
/** Are the words about the one on the page? A name out of it, or "this", "they". */
export function meansThis(words: string, about: About): boolean {
  const plain = ` ${foldVi(words.replace(/[?!.,;:"“”]+/g, ' '))} `, names = foldVi(about.name).split(' ').filter((one) => one.length > 2)
  return THIS.test(plain) || names.some((one) => plain.includes(` ${one} `) || plain.includes(` ${one}'s `))
}
