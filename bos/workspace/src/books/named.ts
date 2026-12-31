// origin: siso build. What a paper of the books is called, and where it lies. Pure.
import type { Here } from '../profit/earned.ts'
import { idOf, whatOf, type What } from './papers.ts'

/** `name` is a number of ours, or a thing: nothing in it says who somebody is. Who it was with stands in `who`, for a page and never for a file. */
export interface Named { what: What; name: string; who?: string; path?: string[] }
export function namedIn(here: Here): (paper: string) => Named {
  let drawers: Map<string, { id: string; till: string }> | undefined, trips: Map<string, string> | undefined, undone: Map<string, string> | undefined
  const order = (id: string) => { const one = here.one('order', id); return one ? { name: one.number, who: one.who, path: ['orders', id] } : undefined }, bill = (id: string) => { const one = here.one('bill', id); return one ? { name: one.number, who: one.who, path: ['money', id] } : undefined }
  const thing = (key: string) => { trips ??= new Map(here.all('trip').map((one) => [one.id, one.row])); const row = here.one('row', trips.get(key.split('/')[0]!) ?? ''), table = row && here.one('table', row.table), title = table?.fields[0]; return row && table ? { name: String((title && row.values[title.id]) ?? ''), path: ['tables', table.id, row.id] } : undefined }
  const find = (what: What, id: string): Omit<Named, 'what'> | undefined => {
    switch (what) {
      case 'sale': case 'cost': case 'back': case 'costback': return order(id)
      case 'sold': case 'bill': return bill(id)
      case 'undone': { undone ??= new Map(here.all('bill').flatMap((one) => (one.undone ?? []).map((back) => [back.id, one.id] as const))); return bill(undone.get(id) ?? '') }
      case 'payment': { const one = here.one('payment', id); return one && (one.order ? order(one.order) : one.bill ? bill(one.bill) : undefined) }
      case 'buy': case 'bought': { const one = here.one('buy', id); return one ? { name: one.number, who: one.who, path: ['buying', id] } : undefined }
      case 'drawer': { drawers ??= new Map(here.all('drawer').flatMap((one) => one.moves.map((move) => [move.id, one] as const))); const one = drawers.get(id); return one ? { name: one.till, path: ['till', 'drawer', one.id] } : here.one('transfer', id) ? { name: '', path: ['profit', 'moves'] } : undefined }
      case 'count': { const one = here.one('drawer', id); return one ? { name: one.till, path: ['till', 'drawer', id] } : undefined }
      case 'came': case 'lost': return thing(id)
      case 'made': { const run = here.one('make', id); return run ? { name: run.number, path: ['making', id] } : undefined }
      case 'pay': return { name: id.split('.')[0]!, path: ['pay', id] }
      case 'thing': case 'worn': case 'gone': return { name: here.one('asset', id)?.name ?? '', path: ['profit', 'books', 'things'] }
      case 'prepaid': case 'spread': case 'writeoff': return { name: here.one('prepaid', id)?.name ?? '', path: ['profit', 'books', 'prepaid'] }
      case 'open': return { name: '', path: ['cash'] }
      default: return undefined
    }
  }
  return (paper) => { const what = whatOf(paper); return { what, name: '', ...find(what, idOf(paper)) } }
}
