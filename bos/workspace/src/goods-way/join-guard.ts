import type { Change, Person, Row, Sells, Table } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { same } from '../base/merge.ts'
import { lotsOf } from '../stock/stock.ts'

export type NameRule = NonNullable<Sells['names']>[number]
export function owner(me:Person|undefined) { return me?.access==='owner' && !me.agent && !me.left }
export function validNames(me:Person,was:Table|null,now:Table|null) {
  const rules=now?.sell?.names
  if(same(was?.sell?.names,rules))return true
  return owner(me) && (!rules || (Array.isArray(rules) && rules.every(r=>r && ['synonym','series_brand'].includes(r.kind) &&
    [r.from,r.to].every(w=>typeof w==='string' && !!w.trim() && w.length<=100) && r.from!==r.to)))
}

export type Obstacle = 'quote'|'count'|'live'|'held'|'quality'
export function blocking(here:ServerHere, keep:Row, gone:Row):{why:Obstacle;paper:string}[] {
  const both=new Set([keep.id,gone.id]), out:{why:Obstacle;paper:string}[]=[]
  for(const order of here.all('order')) {
    if(order.state!=='draft' || !order.lines.some(l=>l.stock && both.has(l.stock)))continue
    if(order.quote && !['yes','no'].includes(order.quote.step))out.push({why:'quote',paper:order.number})
    if(order.drawer || (order.placed?.holds && !order.placed.holds.ended && order.placed.holds.until>Date.now()))out.push({why:'held',paper:order.number})
  }
  for(const slip of here.all('slip'))if(slip.do==='count' && slip.state==='draft' && slip.lines.some(l=>both.has(l.row)))out.push({why:'count',paper:slip.number})
  for(const show of here.all('evening'))if(show.state!=='over' && show.shows.some(s=>both.has(s.good)))out.push({why:'live',paper:show.name})
  for(const row of [keep,gone])if(row.lots) {
    const shelf=lotsOf(here,here.one('table',row.table),row)
    for(const lot of shelf?.lots ?? [])if(lot.stopped && lot.left>0)out.push({why:'quality',paper:lot.batch.code})
  }
  return out
}
export function validJoin(here:ServerHere,me:Person,was:Row|null,now:Row|null) {
  if(now?.distinct && !same(was?.distinct,now.distinct)) {
    const d=now.distinct, other=here.one('row',d.from)
    if(was?.distinct || !other || other.id===now.id || other.table!==now.table || d.by!==me.id || !Number.isSafeInteger(d.at) ||
       typeof d.reason!=='string' || d.reason.trim().length<3 || d.reason.length>300)return false
  }
  if(was?.joined)return owner(me) && !!now && !now.joined && !now.bin && same(was.values,now.values)
  if(!now?.joined)return true
  const keep=here.one('row',now.joined.to)
  // A customer merge can be proposed by a member. wrongCustomerJoin checks
  // their access to both pages and matches the owner's approval to the deed.
  const table = here.one('table', now.table)
  const customer = now.joined.customer && table && !table.sell &&
    table.fields.some(field => field.type === 'phone' || field.type === 'email')
  const allowed = customer ? now.joined.by === me.id || owner(me) : owner(me) && now.joined.by === me.id
  return allowed && !!was && !was.bin && !!now.bin && !!keep && !keep.bin && !keep.joined &&
    keep.table===now.table && keep.id!==now.id && !blocking(here,keep,was).length
}
// Check the original documents as well, before any draft in this request was moved to a different product.
export function joinConflict(here:ServerHere, changes:Change[]) {
  return changes.some(c=>{
    if(c.of!=='row')return false
    const now=c.now as Row|null, old=here.one('row',c.item)
    if(!now?.joined || old?.joined)return false
    const keep=here.one('row',now.joined.to)
    return !keep || !old || !!old.bin || !!keep.bin || !!blocking(here,keep,old).length
  })
}
