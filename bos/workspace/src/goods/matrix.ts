// The review page shows 100 products, but counts the entire selection. Source filters never remove conflicting evidence from a cell.
import type { Box } from '../base/box.ts'
import { newId, type Field, type Table } from '../base/model.ts'
import { says, textIn, type Thing } from './list.ts'
import { fillIn, type Edit } from './many.ts'
import { decide, mayOffer, offerFields, ranked, type Offer, type Origin } from './offers.ts'
import { channels, missing, resolveFacts } from './specs.ts'

export const pageSize = 100
export interface Filter { group?:string; brand?:string; source?:Origin; supplier?:string; gap?:string; search?:string; pending?:boolean; required?:boolean }
export const cellKey = (row:string, field:string) => JSON.stringify([row,field])
export function evidenceByCell(all: Offer[]) {
  const index = new Map<string,Offer[]>()
  for (const o of all) if (!o.decision) {
    const key = cellKey(o.row,o.field), list = index.get(key) ?? []
    list.push(o); index.set(key,list)
  }
  return index
}
export const supplierOf = (one: Thing) => textIn(one.table,one.row,one.table.stock?.from)
export function gridFields(table: Table, one: Thing) {
  const fields = offerFields(table,one.row), code = table.fields.find(f => f.id === table.sell?.code && f.type === 'text')
  return code ? [code,...fields] : fields
}
export function matrix(all: Thing[], table: Table, offers: Offer[], filter: Filter, page = 0) {
  const cells = evidenceByCell(offers), counts = new Map<string,number>(), need = new Map<string,Set<string>>()
  let filled = 0, total = 0, pending = 0
  const selection = all.filter(one => {
    if (one.table.id !== table.id || (filter.group && one.group !== filter.group) || (filter.brand && one.brand !== filter.brand) ||
      (filter.search && !says(one,filter.search)) || (filter.supplier && supplierOf(one) !== filter.supplier)) return false
    const fields = gridFields(table,one), specs = resolveFacts(table,one.row)
    const required = new Set(specs ? specs.filter(f => !f.hidden && channels.some(c => f.rule[c] === 'need')).map(f => f.field.id) :
      (table.sell?.needs ?? []).filter(k => k.startsWith('field:')).map(k => k.slice(6)))
    const empty = (id:string) => missing(one.row.values[id])
    const has = fields.some(f => cells.get(cellKey(one.id,f.id))?.some(o => !filter.source || filter.source === o.source))
    if (((filter.pending || filter.source) && !has) || (filter.gap && (!fields.some(f => f.id === filter.gap) || !empty(filter.gap))) ||
        (filter.required && !fields.some(f => required.has(f.id) && empty(f.id)))) return false
    if (has) pending++
    need.set(one.id,required)
    for (const f of fields) {
      const wanted = required.has(f.id)
      if (!required.size || wanted) { total++; if (!empty(f.id)) filled++ }
      counts.set(f.id,(counts.get(f.id) ?? 0) + (wanted && empty(f.id) ? 1 : 0))
    }
    return true
  }).sort((a,b) => a.code.localeCompare(b.code) || a.id.localeCompare(b.id))
  const top = table.fields.filter(f => counts.has(f.id) && f.id !== table.sell?.code).sort((a,b) => counts.get(b.id)!-counts.get(a.id)!)
  const pinned = new Set([filter.gap,...table.fields.filter(f => f.id === table.sell?.code).map(f => f.id)])
  const columns = [...table.fields.filter(f => pinned.has(f.id) && counts.has(f.id)),...top.filter(f => !pinned.has(f.id))]
  const pages = Math.max(1,Math.ceil(selection.length/pageSize)), index = Math.max(0,Math.min(page,pages-1))
  return { rows:selection.slice(index*pageSize,(index+1)*pageSize), count:selection.length, pages, index, filled, total, pending, cells, need, fields:columns.slice(0,filter.group ? 8 + Number(counts.has(table.sell?.code ?? '')) : undefined) }
}
export interface Skip { manual?:boolean; row:string; field:string; why:'conflict'|'occupied'|'invalid'; proposed:string; current:string }
export function matching(box: Box, rows: Thing[], fields: Field[], refuse = false) {
  const cells = evidenceByCell(box.all('factOffer')), batch = newId(), skipped: Skip[] = []
  let applied = 0
  for (const one of rows.slice(0,pageSize)) {
    const ids: string[] = []
    for (const f of fields) {
      const open = ranked(cells.get(cellKey(one.id,f.id)) ?? []), best = open[0]
      if (!best) continue
      if (refuse) { ids.push(...open.map(o => o.id)); continue }
      const current = box.one('row',one.id)?.values[f.id], values = new Set(open.map(o => o.value))
      if (!missing(current) || values.size > 1) {
        skipped.push({row:one.id,field:f.id,current:String(current ?? ''),proposed:[...values].join(' / '),why:!missing(current) ? 'occupied' : 'conflict'})
      } else ids.push(best.id)
    }
    if (!ids.length) continue
    const result = decide(box,ids,refuse ? 'refused' : 'accepted',batch,!refuse)
    applied += result.applied.length
    for (const o of result.skipped) skipped.push({row:o.row,field:o.field,why:'invalid',current:'',proposed:String(o.value)})
  }
  return {applied,skipped,batch}
}
export function editMatrix(box: Box, edits: Edit[], currency: string, replace?: { current:string }) {
  const me = box.one('person',box.me)!, skipped: Skip[] = []
  const visible = edits.filter(e => e.typed.trim())
  const result = fillIn(box,visible,currency,!!replace,(table,row,field) => mayOffer(box,me,row,field) &&
    (field === table.sell?.code || offerFields(table,row).some(f => f.id === field)) &&
    (!replace || (visible.length === 1 && replace.current === textIn(table,row,field))))
  for (const e of result.kept) skipped.push({manual:true,row:e.id,field:e.field,why:e.why === 'there' ? 'occupied' : 'invalid',current:e.now ?? '',proposed:e.typed})
  return {applied:result.cells,skipped}
}
