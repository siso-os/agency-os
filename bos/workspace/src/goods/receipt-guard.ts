import { fold } from '../base/fold.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { validSplit } from './split-guard.ts'
import { same as equal } from '../base/merge.ts'
import { holdersOf } from './holders.ts'
import type { Change, Row } from '../base/model.ts'
import type { SeesFn, ServerHere, WritesFn } from '../base/server-kind.ts'
import { differences, restored, unchanged, week, type ProductRun } from './receipt.ts'
import { readableCells, mayOffer } from './offers.ts'

export const seesProductRun: SeesFn<ProductRun> = (me, run, {here,sees,isOwner}) => {
  if (me.agent || me.access==='guest' || (!isOwner(me) && run.by!==me.id)) return false
  const seesField = readableCells(here,me)
  return run.lines.every(line=>{
    const row = here.one('row',line.row)
    return !!row && sees(here,me.id,'row',row) && line.cells.every(c=>seesField(row,c.field))
  })
}
export const writesProductRun: WritesFn<ProductRun> = ({here,me,was,now,same,only,isOwner}) => {
  if (!now || !Array.isArray(now.lines) || !now.lines.length || !['fill','prices','kinds','group','ungroup','split'].includes(now.kind)) return 'fixed'
  if (me.agent || me.access==='guest' || (now.by!==me.id && !isOwner(me))) return 'role'
  const recent = (at:number) => Number.isSafeInteger(at) && Math.abs(at-Date.now())<3600000
  if (!was && now.kind==='split' && !isDeputyOrOwner(here,me)) return 'role'
  if (!was) return (now.by===me.id && recent(now.at) && !now.backs) || 'name'
  if (!only(was,now,['backs']) || !Array.isArray(now.backs) || Date.now()>=was.at+week) return 'fixed'
  const last = now.backs.at(-1)
  if (!last || !same(was.backs ?? [],now.backs.slice(0,-1)) || last.by!==me.id || !recent(last.at) || !Array.isArray(last.rows)) return 'fixed'
  const prior = new Set(was.backs?.flatMap(b=>b.rows)), chosen = new Set(last.rows)
  if (!chosen.size || chosen.size!==last.rows.length) return 'fixed'
  for (const line of was.lines) if (chosen.delete(line.row)) {
    const row = here.one('row',line.row)
    if (!row || prior.has(line.row) || !line.cells.every(c=>mayOffer(here,me,row,c.field))) return 'role'
  }
  return chosen.size ? 'fixed' : true
}

// Reconstruct the diff on the server, before any of the proposed edits become visible.
export function validReceipts(here:ServerHere, changes:Change[]) {
  const records = changes.filter(c=>c.of==='productRun')
  if (!records.length) return true
  const record = records[0]!, run = record.now as ProductRun | null, prior = here.one('productRun',record.item)
  if (records.length!==1 || !run || !Array.isArray(run.lines) || !run.lines.length) return false
  const final = new Map(changes.filter(c=>c.of==='row').map(c=>[c.item,c.now as Row | null]))
  const back = prior && run.backs?.at(-1), chosen = new Set(back?.rows)
  if (prior && (!back || !chosen.size || Date.now()>=prior.at+week)) return false
  const used = holdersOf(here,new Set(prior?.lines.flatMap(l=>l.made?[l.row]:[])))
  if (prior?.kind==='split' && used.size) return false
  const seen = new Set<string>()
  for (const line of (prior ?? run).lines) {
    if (prior && !chosen.delete(line.row)) continue
    const before = here.one('row',line?.row), after = final.get(line?.row)
    if (!after || !here.one('table',after.table)?.sell || seen.has(line.row) || !Array.isArray(line.cells) || !line.cells.length) return false
    seen.add(line.row)
    if (back) {
      if (!before || !unchanged(here,line,used)) return false
      const expected = restored(before,line,back.by,back.at)
      if (expected.bin!==after.bin || differences(expected,after).length) return false
    } else {
      if (!!before===!!line.made || line.version!==after.at || after.bin || after.joined) return false
      const diff = new Map(differences(before,after).map(c=>[c.field,c]))
      if (line.cells.length!==diff.size) return false
      for (const c of line.cells) {
        const expected = diff.get(c?.field)
        if (!expected || !equal(expected.was,c.was) || !equal(expected.now,c.now)) return false
        diff.delete(c.field)
      }
    }
  }
  if (!prior && (run.kind==='group' || run.kind==='ungroup') && !validMembership(here,run,final)) return false
  return !chosen.size && seen.size===final.size && (!!prior || run.kind!=='split' || validSplit(here,run,final))
}

// A membership edit has no authority over names, codes, inventory or prices.
function validMembership(here:ServerHere,run:ProductRun,rows:Map<string,Row|null>) {
  const first=rows.values().next().value, table=first && here.one('table',first.table), family=table?.sell?.family
  if(!first || !table || !family || rows.size>50) return false
  const word=first.values[family], group=run.kind==='group', axes=table.sell?.options??[]
  if(group && (!word || rows.size<2)) return false
  const existing=here.all('row').filter(r=>r.table===table.id && !r.bin && !r.joined)
  const counts=new Map<unknown,number>()
  for(const row of existing) {
    const label=row.values[family]
    if(label) counts.set(label,(counts.get(label)??0)+1)
  }
  if(group && counts.has(word)) return false
  const seen=new Set<string>()
  for(const line of run.lines) {
    const row=rows.get(line.row), prior=here.one('row',line.row)
    if(!row || !prior || prior.joined || prior.bin || row.table!==table.id || prior.table!==table.id) return false
    if(line.cells.some(c=>c.field!==family && (!group || !axes.includes(c.field)))) return false
    const n=counts.get(prior.values[family])??0
    if(!group) {
      if(row.values[family] || n<2) return false
      continue
    }
    if(n>1 || row.values[family]!==word) return false
    const values=axes.map(id=>fold(String(row.values[id]??'').trim().replace(/\s+/g,' ')))
    const key=JSON.stringify(values)
    if(!values.some(Boolean) || seen.has(key)) return false
    seen.add(key)
  }
  return true
}
