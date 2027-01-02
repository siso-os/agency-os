// One field operation, for complete items, slim history sides and saved changes.
import { createHash } from 'node:crypto'
import { fold } from '../base/fold.ts'
import { faceOf } from '../customers/who.ts'
import { linesOf } from '../base/phones.ts'
import { TERM_FIELD } from '../order-rules/pay.ts'
import type { Kind, Row, Mention } from '../base/model.ts'
import type { Here } from './sight.ts'
import { asSeen, sees } from './sight.ts'
import { type Data, rule } from './erase-links.ts'

export const version = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('base64url')
const labelFields = new Set(['who', 'name', 'customerName', 'client'])
function clear(value: Data, [key, ...rest]: string[], include: (item: Data, key: string) => boolean) {
  if (!key || !value || typeof value !== 'object') return
  if (Array.isArray(value)) { for (const item of value) clear(item, [key, ...rest], include); return }
  for (const field of key === '*' ? Object.keys(value) : [key]) {
    if (!Object.hasOwn(value, field)) continue
    const one = value[field]
    if (rest.length) {
      if (Array.isArray(one)) { for (const item of one) if (include(item, field)) clear(item, rest, include) }
      else clear(one, rest, include)
    } else if (typeof one === 'string') value[field] = ''
    else delete value[field]
  }
}
export function clearFields(here: Here, kind: string, data: Data, fields: '*' | string[], include: (item: Data, field: string) => boolean, row?: Row) {
  if (fields === '*') return null
  const out = structuredClone(data), label = here.one('house', 'house')?.lang === 'vi' ? 'Khách đã xoá' : 'Erased customer'
  for (const field of fields) {
    clear(out, field.split('.'), include)
    if (labelFields.has(field) && field in out) out[field] = label
  }
  if (kind === 'row' && row) {
    const table = here.one('table', data.table ?? row.table), first = table?.fields[0], group = table?.fields.find(f => f.type === 'choice')
    if (data.values) {
      out.values = {}
      for (const f of table?.fields ?? []) if (f === group || (f.type === 'number' && TERM_FIELD.test(fold(f.name))) || (table?.assignment && f.id === table.assignment.field)) {
        if (f.id in data.values) out.values[f.id] = data.values[f.id]
      }
      if (first) out.values[first.id] = label
    }
    if (data.id) { out.erased = true; delete out.bin }
  }
  return out
}

// Use the same folded search as /find, but count fields before limiting results.
// Only a server-selected text path can be cleared. IDs and immutable papers are never offered.
export function suggestions(here: Here, who: string, ownsOrder: (id: string) => boolean) {
  const terms = new Set<string>(), phones = new Set<string>(), addresses = new Set<string>(), shared = new Set<string>(), mentions: Mention[] = []
  let maybe = 0, hidden = 0
  const contacts = (kind: string, item: Data, mine: boolean, into = mine ? addresses : shared) => {
    const term = (v: unknown) => { if (mine && typeof v === 'string' && v.trim()) terms.add(fold(v.trim())) }
    // Old delivery details can suggest a mention, but never cancel queued messages.
    const add = (v: unknown, current = true) => {
      if (typeof v !== 'string' || !v) return
      if (v.includes('@')) { if (current) into.add(v.trim().toLowerCase()); term(v) }
      else for (const id of linesOf(here, v)) { if (current) into.add(id); if (mine) phones.add(id) }
    }
    if (kind === 'row') {
      const table = here.one('table', item.table)
      if (!table) return
      const address = mine && faceOf(table).address
      for (const [i, f] of table.fields.entries()) {
        const value = item.values?.[f.id]
        if (i === 0 || f === address) term(value)
        if (f.type === 'email' || f.type === 'phone') add(value)
      }
    }
    if (kind === 'contactKey' && ['phone', 'email'].includes(item.kind)) add(item.value)
    if (kind === 'thread') add(item.who?.handle)
    if (kind === 'buyer') for (const one of [...item.people ?? [], ...item.places ?? [], item.firm]) {
      term(one?.name); term(one?.who); term(one?.place); add(one?.phone); add(one?.email)
    }
    if (mine) {
      const fields = rule(kind)?.fields
      if (fields === '*' ? kind === 'letter' : fields?.includes('who')) term(item.who)
      for (const v of [item.client, item.customerName, item.address, item.place, item.pickupAddress, item.placed?.to,
        item.who?.name, item.to?.name, item.to?.place, item.company?.name, item.company?.yes?.name, item.quote?.took?.name,
        item.signed?.name, item.genuine?.owner?.name, item.giftQuote?.company]) term(v)
      if (['visit','call','optout','known','case'].includes(kind)) term(item.name)
      if (kind === 'fleetTrip' || kind === 'report') {
        for (const part of (kind === 'fleetTrip' ? item.stops : item.lines) ?? []) if (part.order && ownsOrder(part.order)) {
          term(part.name); term(part.place)
        }
      }
      if (kind === 'known') add(item.contact, false)
      if (kind === 'payee') for (const a of item.accounts ?? []) term(a.holder)
      if (kind === 'optout') for (const key of item.keys ?? []) if (/^(email|phone):/.test(key)) add(key.slice(6), false)
      if (kind === 'bill') for (const sent of item.chase?.sent ?? []) add(sent.to, false)
      if (kind === 'order' || kind === 'bill') for (const { was } of item.buyerFixes ?? []) {
        term(was?.who); term(was?.address); term(was?.place); term(was?.to?.name); add(was?.to?.phone, false); add(was?.email, false)
      }
      if (kind === 'order') for (const entry of item.edits ?? []) {
        term(entry.was?.who); term(entry.now?.who)
      }
    }
    if (mine || ['person','reader','thread','bill','order','claim','commission','parcel','wait','errand','repeat','piece','letter'].includes(kind)) {
      for (const x of [item, item.placed, item.to, item.who, item.genuine?.owner]) { add(x?.email); add(x?.phone) }
    }
  }
  const extra: Partial<Record<Kind,string[]>> = { message: ['words'], turn: ['words'], thread: ['subject','who.name','who.handle','who.phone'], remark: ['words'], doc: ['title'], reader: ['name'] }
  const pathsOf = (kind: Kind) => extra[kind] ?? rule(kind)?.fields
  function find(kind: Kind, item: Data) {
    const paths = kind === 'row' ? here.one('table', item.table)?.fields.filter(f => ['text','long','phone','email'].includes(f.type)).map(f => 'values.' + f.id) : pathsOf(kind)
    if (!paths || paths === '*') return
    for (const field of paths) {
      const value = (o: Data) => field.split('.').reduce((v, k) => v?.[k], o) as unknown
      const text = value(item)
      if (typeof text !== 'string' || !text) continue
      const folded = fold(text)
      let matches = false
      for (const term of terms) if (folded.includes(term)) { matches = true; break }
      if (!matches && !(/\d/.test(text) && linesOf(here, text).some(id => phones.has(id)))) continue
      if (!sees(here, who, kind, item as never) || value(asSeen(here, who, kind, item as never)) !== text) { hidden++; continue }
      if (++maybe <= 50) mentions.push({ kind, id: item.id, field, text: text.slice(0, 160), version: version(item) })
    }
  }
  function overlaps(kind: string, item: Data) {
    const ids = new Set<string>()
    contacts(kind, item, false, ids)
    return [...ids].some(id => addresses.has(id))
  }
  function unique(way: string, dest: string) {
    const id = way === 'email' ? dest.trim().toLowerCase() : ['sms', 'whatsapp'].includes(way) && /^\+?\d{8,15}$/.test(dest) ? dest.replace(/^\+/, '') : ''
    return addresses.has(id) && !shared.has(id)
  }
  return { contacts, find, pathsOf, mentions, overlaps, unique, count: () => maybe, hidden: () => hidden }
}
