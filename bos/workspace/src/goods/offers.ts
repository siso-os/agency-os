// A source can offer an empty fact. Only a person can act on it. The decision stays beside its evidence even after undo.
import { ean13Check } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Field, type Person, type Row, type Table } from '../base/model.ts'
import type { ServerHere, WritesCtx } from '../base/server-kind.ts'
import { limitsOf, seesCell, stopped } from '../roles/api.ts'
import { readFact } from './measure.ts'
import { factFields, missing, protectedName, resolveFacts } from './specs.ts'

export const scores = { supplier: 50, package: 50, barcode: 50, brand: 40, rival: 30, store: 30, web: 25, external: 25 }
export type Origin = keyof typeof scores
export interface Evidence { row: string; field: string; source: Origin; ref: string; value: string | number }
export interface Offer extends Evidence {
  submitted?: {key:string;batch:string}
  id: string; by: string; at: number
  decision?: { by: string; at: number; batch: string; state: 'accepted' | 'refused' | 'stale'; matching?: true; old?: '' | null }
  undo?: { by: string; at: number; kept: boolean }
}
export function gtin(code: string) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return false
  if (code.length === 8 ? /^[02]/.test(code) : /^(?:02|04|2)/.test(code.padStart(13,'0').slice(-13))) return false
  return ean13Check(code.slice(0,-1).padStart(14,'0')) === Number(code.at(-1))
}
export function offerFields(table: Table, row: Row): Field[] {
  const specs = resolveFacts(table,row)
  if (specs) return specs.filter(f => !f.hidden).map(f => f.field)
  return factFields(table).filter(f => table.sell?.facts?.includes(f.id) || table.sell?.needs?.includes('field:'+f.id))
}
export function permitsSource(here: ServerHere, me: Person, source: Origin) {
  return me.access !== 'guest' && !me.left && (source !== 'supplier' || limitsOf(here,me).every(l => l.roles.some(r => r.opens.includes('supply'))))
}
export function readableCells(here:ServerHere,me:Person) {
  const limits=limitsOf(here,me)
  return (row:Row,field:string)=>seesCell(here,limits,row.table,field,row)
}
export function mayOffer(here: ServerHere, me: Person, row: Row, field: string) {
  const limits = limitsOf(here,me)
  return !me.left && me.access !== 'guest' && !row.bin && !row.joined && seesCell(here,limits,row.table,field,row) &&
    !stopped(here,me,limits,'row',row,{ ...row, values: { ...row.values,[field]:{} } },() => true)
}
function canonical(here: ServerHere, item: Evidence) {
  const row = here.one('row',item.row), table = row && here.one('table',row.table)
  if (!table?.sell || !row || row.bin || typeof item.source !== 'string' || !Object.hasOwn(scores,item.source) || typeof item.ref !== 'string' || !item.ref.trim() || item.ref.length > 1000 ||
    !['number','string'].includes(typeof item.value) || String(item.value).length > 4000 || /[$€£₫¥]|\b(?:USD|VND|GBP|EUR)\b/i.test(String(item.value))) return null
  if (item.source === 'rival' && !here.all('rival').some(r => r.id === item.ref && r.row === item.row && r.said?.same)) return null
  if ([table.sell.brand,table.sell.group,table.sell.specs?.kind,table.stock?.field,table.stock?.cost,table.stock?.from,table.sell.price,table.sell.was,...(table.sell.channels ?? []).map(c => c.field)].includes(item.field) || protectedName(item.field)) return null
  if (item.field === table.sell.code) return typeof item.value === 'string' && gtin(item.value) && table.fields.some(f => f.id === item.field && f.type === 'text' && !protectedName(f.name)) ? item.value : null
  const field = offerFields(table,row).find(f => f.id === item.field)
  if (!field) return null
  return readFact(field,String(item.value))
}
const duplicate = (list: Offer[], item: Evidence) => list.some(o => o.row === item.row && o.field === item.field && o.source === item.source && o.value === item.value && (!o.decision || o.decision.state === 'refused'))
export function propose(box: Box, inputs: Evidence[], submission?: {key:string;batch:string;dry:boolean}) {
  const me = box.one('person',box.me), added: Offer[] = []
  if (!me) return added
  const existing = box.all('factOffer').slice()
  box.quietly(() => {
    for (const input of inputs) {
      const row = box.one('row',input.row), value = canonical(box,input)
      if (!row || value === null || !permitsSource(box,me,input.source) || !mayOffer(box,me,row,input.field)) continue
      const item: Offer = { ...(submission ? {submitted:{key:submission.key,batch:submission.batch}} : {}), row:input.row, field:input.field, source:input.source, ref:input.ref, value, id:newId(), by:box.me, at:Date.now() }
      if (duplicate(existing,item)) continue
      if (!submission?.dry) box.put('factOffer',item)
      existing.push(item); added.push(item)
    }
  })
  return added
}
export function ranked(offers: Offer[]) {
  const open = offers.filter(o => !o.decision)
  return open.map(o => {
    const agreeing = open.filter(a => a.row === o.row && a.field === o.field && a.value === o.value && a.id !== o.id)
    const base = scores[o.source], confidence = base >= 50 ? base : Math.min(45,base + 5*new Set(agreeing.map(a => a.source)).size)
    return { ...o, confidence, agreeing }
  }).sort((a,b) => b.confidence-a.confidence || b.at-a.at)
}
export function decide(box: Box, ids: string[], state: 'accepted' | 'refused', batch = newId(), matching = false) {
  const me = box.one('person',box.me), applied: Offer[] = [], skipped: Offer[] = []
  if (!me || me.agent) return {applied,skipped,batch}
  const related = new Map<string,Offer[]>()
  const key = (o: Offer) => JSON.stringify([o.row,o.field])
  for (const o of box.all('factOffer')) if (!o.decision) {
    const group = related.get(key(o)) ?? []
    group.push(o); related.set(key(o),group)
  }
  box.quietly(() => {
    for (const id of new Set(ids)) {
      const o = box.one('factOffer',id)
      if (!o || o.decision) continue
      const row = box.one('row',o.row), old = row?.values[o.field], by = me.id, at = Date.now()
      if (!row || !permitsSource(box,me,o.source) || !mayOffer(box,me,row,o.field) || (state === 'accepted' && (canonical(box,o) !== o.value || !(old == null || old === '')))) { skipped.push(o); continue }
      box.patch('factOffer',id,{ decision:{state,by,at,batch,...(matching ? {matching:true} : {}),...(state === 'accepted' && (old === '' || old === null) ? {old} : {})} })
      if (state === 'accepted') {
        box.patch('row',row.id,{ values:{ ...row.values,[o.field]:o.value },by,at })
        for (const other of related.get(key(o)) ?? []) if (other.id !== id && !box.one('factOffer',other.id)?.decision && permitsSource(box,me,other.source)) {
          box.patch('factOffer',other.id,{ decision:{state:'stale',by,at,batch} })
        }
      }
      applied.push(o)
    }
  })
  return {applied,skipped,batch}
}
export function undoOffers(box: Box,batch: string, submitted=false, rows?:ReadonlySet<string>) {
  const me = box.one('person',box.me)
  let restored = 0, kept = 0
  if (!me || me.agent) return {restored,kept}
  box.quietly(() => {
    for (const o of box.all('factOffer')) {
      const d = o.decision
      if ((rows && !rows.has(o.row)) || o.undo || !d || Date.now()>=d.at+604800000 || (submitted ? o.submitted?.batch : d.batch) !== batch || d.state !== 'accepted' || (me.id !== d.by && me.access !== 'owner')) continue
      const row = box.one('row',o.row), by = me.id, at = Date.now()
      if (!row || !mayOffer(box,me,row,o.field) || !permitsSource(box,me,o.source)) continue
      const changed = !same(row.values[o.field],o.value)
      if (changed) kept++
      else {
        const values = { ...row.values }
        if (d.old === undefined) delete values[o.field]; else values[o.field] = d.old
        box.patch('row',row.id,{values,by,at}); restored++
      }
      box.patch('factOffer',o.id,{undo:{by,at,kept:changed}})
    }
  })
  return {restored,kept}
}
export function writeOffer({ me, here, was, now, only, sees, app }: WritesCtx<Offer>) {
  if (!now) return 'fixed'
  const row = here.one('row',now.row)
  if (!row || !sees(here,me.id,'row',row) || !mayOffer(here,me,row,now.field) || !permitsSource(here,me,now.source)) return 'role'
  const signed = (o: {by:string;at:number}) => o.by === me.id && Number.isSafeInteger(o.at) && Math.abs(Date.now()-o.at)<3600000
  if (!was && (now.source === 'external' || app || now.submitted)) {
    if (!app || now.source !== 'external' || now.submitted?.key !== app || typeof now.submitted.batch !== 'string' || !now.submitted.batch ||
        !missing(row.values[now.field]) || now.field === here.one('table',row.table)?.sell?.code) return 'fixed'
  }
  if (!was) return (!now.decision && !now.undo && signed(now) && canonical(here,now) === now.value && !duplicate(here.all('factOffer'),now)) || 'fixed'
  if (me.agent) return 'agent'
  if (was.decision) return (only(was,now,['undo']) && Date.now()<was.decision.at+604800000 && !was.undo && !!now.undo && signed(now.undo) && was.decision.state === 'accepted' && (me.access === 'owner' || me.id === was.decision.by)) || 'fixed'
  const d = now.decision
  if (!d || !signed(d) || typeof d.batch !== 'string' || !d.batch || d.batch.length > 100 || !only(was,now,['decision'])) return 'fixed'
  if (d.matching && here.all('factOffer').some(o => !o.decision && o.row === now.row && o.field === now.field && o.value !== now.value)) return 'fixed'
  if (d.state === 'refused') return true
  if (d.state === 'stale') return !missing(row.values[now.field]) || 'fixed'
  return (d.state === 'accepted' && canonical(here,now) === now.value && (d.old == null || d.old === '') && d.old === row.values[now.field]) || 'fixed'
}
