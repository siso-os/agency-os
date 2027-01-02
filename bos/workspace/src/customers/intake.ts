import { isOwner, type World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import type { Person, Row, Table } from '../base/model.ts'
import { HEARD } from '../till/heard.ts'
import { contactIndex } from './identity.ts'

export const canImport = (box: World, me: Person) => isOwner(me) || (!me.agent && me.access !== 'guest' &&
  me.roles?.some(id => {
    const lot = box.one('role', id)?.parts.marketing
    return lot?.sees === 'all' && lot.change
  }) === true)
export const sources = (box: World) => [...new Set([...HEARD, ...box.all('route').filter(one => !one.off).map(one => one.code)])]
export function acquired(box: World, source: string, at: number) {
  const route = box.all('route').find(one => !one.off && one.code === source)
  return { first: { source, at, ...(route ? { route: route.id } : {}) } }
}
const sellerField = (table: Table) => table.assignment ? table.assignment.field : table.fields.find(field => field.type === 'person')?.id
export function assigned(table: Table, id: string) {
  const seller = sellerField(table)
  return seller ? { [seller]: [id] } : {}
}

// Called against the server's transaction overlay, including earlier rows of this file.
export function checkEntry(box: World, who: string, was: Row | null, row: Row) {
  const me = box.one('person', who), table = box.one('table', row.table), entry = row.intake
  if (!table || !me || (was && same(was.intake, entry))) return
  const vi = box.one('house', 'house')?.lang === 'vi'
  const stale = vi ? 'Dữ liệu đã đổi. Hãy xem lại trước khi nhập.' : 'The book changed. Preview the list again.'
  const pick = vi ? 'Chọn nguồn khách hàng.' : 'Pick how the customer found us.'
  if (!entry) {
    // A supplier has a phone number too, and nobody asks a supplier how they found us.
    const supplier = box.all('table').some(one => one.fields.some(field => field.id === one.stock?.from && field.to === table.id))
    if (!was && !me.agent && !supplier && table.fields.some(field => field.type === 'phone' || field.type === 'email') &&
      !isOwner(me) && me.roles?.some(id => {
        const parts = box.one('role', id)?.parts
        return parts?.customers?.add || parts?.orders?.add
      })) return pick
    if (was?.intake) return stale
    return
  }
  const imported = !!entry.file
  if (imported && !canImport(box, me)) return stale
  if (!imported && was) return stale
  if ((!imported && !isOwner(me) && !me.agent && !entry.source) || (entry.source && !sources(box).includes(entry.source))) {
    return pick
  }
  if (entry.seller) {
    const person = box.one('person', entry.seller)
    if (!person || person.left || person.agent || person.access === 'guest') return stale
  }
  if (!imported && !isOwner(me) && !me.agent && entry.seller !== who) return stale
  const person = sellerField(table)
  if (entry.seller && person && !same(row.values[person], [entry.seller])) return stale
  if (was && (entry.before !== was.at || table.fields.some((f, i) => (!i || f.type === 'phone' || f.type === 'email') && !same(was.values[f.id], row.values[f.id])))) return stale
  const expected = was?.came ?? (entry.source ? acquired(box, entry.source, row.at) : undefined)
  if (!same(expected, row.came)) return stale
  if (!was) {
    const index = contactIndex(box)
    for (const f of table.fields) if (f.type === 'phone' || f.type === 'email') {
      if (index.find(f.type, String(row.values[f.id] ?? '')).some(id => box.one('row', id)?.table === table.id)) return stale
    }
  }
}
