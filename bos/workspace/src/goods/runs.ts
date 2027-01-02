import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import { newId, type Pair, type PairStep } from '../base/model.ts'
import { applyRun, reverse } from '../prices/batch.ts'
import { mayManageMatches, standsAt } from '../supply/door.ts'
import { say } from '../fields/values.ts'
import { backOf, mayGoBack, takeBack as undoFile } from './file.ts'
import { holdersOf } from './holders.ts'
import { canApprovePrices } from './price-wait.ts'
import { byProduct, emptyAgain, type FactFill } from './night-facts.ts'
import { readableCells, mayOffer, undoOffers } from './offers.ts'
import { restored, unchanged, week, type CellChange, type ProductRun } from './receipt.ts'

type State = 'ready'|'changed'|'undone'|'locked'|'used'|'blocked'
type Match = {pair:Pair; step:PairStep}
interface Line {
  row:string; name:string; cells:(CellChange & {from?:Pick<FactFill,'from'|'ref'>})[]; state:State; matches:Match[]
}
interface Run {
  id:string; key:string; at:number; by:string
  kind:ProductRun['kind']|'batch'|'facts'|'night'|'matches'|'file'
  lines:Line[]
}

// Read each source of truth directly. A price or supplier decision must never acquire a second undo.
export function catalogue(box:Box, at=Date.now()):Run[] {
  const me = box.one('person',box.me)
  if (!me || me.agent || me.left || me.access==='guest') return []
  const seesField = readableCells(box,me), runs = new Map<string,Run>(), index = new Map<string,Line>()
  const visible = (by:string,time:number) => (by===me.id || isOwner(me)) && at<time+week
  function add(kind:Run['kind'], key:string, by:string, time:number, id:string, cells:Line['cells'], state:State, match?:Match) {
    const row = box.one('row',id)
    if (!row || !visible(by,time) || (!match && cells.some(c=>!seesField(row,c.field)))) return
    if (state==='ready' && !match && cells.some(c=>!mayOffer(box,me!,row,c.field))) state='locked'
    const runId = kind+'/'+key, lineId = JSON.stringify([runId,id])
    const run:Run = runs.get(runId) ?? {id:runId,key,kind,by,at:time,lines:[]}
    const line:Line = index.get(lineId) ?? {row:id,name:rowName(box,id),cells:[],matches:[],state}
    if (!index.has(lineId)) { run.lines.push(line); index.set(lineId,line) }
    if (line.state!==state) line.state='changed'
    line.cells.push(...cells)
    if (match) line.matches.push(match)
    runs.set(runId,run)
  }
  for (const r of box.all('productRun')) {
    if (!visible(r.by,r.at)) continue
    const used = holdersOf(box,new Set(r.lines.flatMap(l=>l.made?[l.row]:[])))
    const back = new Set(r.backs?.flatMap(b=>b.rows))
    for (const l of r.lines) {
      const blocked = r.kind==='split' && used.size>0
      add(r.kind,r.id,r.by,r.at,l.row,l.cells,back.has(l.row)?'undone':
        blocked ? used.has(l.row)?'used':'blocked' : unchanged(box,l,used)?'ready':'changed')
    }
  }
  for (const file of box.all('haul')) {
    if (file.source || !visible(file.by,file.at) || !box.one('table',file.table)?.sell) continue
    const back = new Set(file.partial?.flatMap(b=>b.rows))
    const plan = new Map(backOf(box,file).map(p=>[p.row,p]))
    for (const l of file.lines) if (plan.has(l.row)) {
      const cells = Object.keys(l.now).map(field=>({field,was:l.was[field],now:l.now[field]}))
      add('file',file.with ?? file.id,file.by,file.at,l.row,cells,file.back || back.has(l.row)?'undone':
        !mayGoBack(file,at)?'locked':plan.get(l.row)?.stays?'changed':'ready')
    }
  }
  const prices = box.all('priceRun'), undone = new Set(prices.flatMap(r=>r.undo?r.lines.map(l=>r.undo+'/'+l.row):[]))
  for (const r of prices) if (!r.undo && visible(r.by,r.at)) for (const l of r.lines) {
    const row = box.one('row',l.row), amount = (n:number|null)=>n===null?undefined:n/10**minorDigits(l.currency)
    const state = undone.has(r.id+'/'+l.row)?'undone':row?.priceSign?.id!==r.id || row.at!==r.at?'changed':row.priceWaitFrom?.runId===r.id && !canApprovePrices(box,me)?'locked':'ready'
    add('batch',r.id,r.by,r.at,l.row,[{field:l.field,was:amount(l.previous),now:amount(l.next)}],state)
  }
  for (const o of box.all('factOffer')) {
    const d = o.decision
    if (d?.state!=='accepted' || !visible(d.by,d.at)) continue
    const row = box.one('row',o.row)
    add('facts',d.batch,d.by,d.at,o.row,[{field:o.field,was:d.old,now:o.value}],
      o.undo && !o.undo.kept?'undone':row?.values[o.field]===o.value?'ready':'changed')
  }
  for (const night of box.all('factNight')) if (isOwner(me) && at<night.at+week) {
    const back = new Set(night.backs?.flatMap(b=>b.rows)), source = new Map(night.fills.flatMap(f=>f.rows.map(row=>[f.field+' '+row,f] as const)))
    for (const [id,cells] of byProduct(night)) {
      const row = box.one('row',id), fields = (row && box.one('table',row.table)?.fields) ?? [], place = (field:string) => fields.findIndex(f=>f.id===field)
      add('night',night.id,night.by,night.at,id,cells.sort((a,b)=>place(a.field)-place(b.field)).map(c=>({...c,from:source.get(c.field+' '+id)!})),back.has(id)?'undone':cells.some(c=>row?.values[c.field]===c.now)?'ready':'changed')
    }
  }
  if (mayManageMatches(box,me)) for (const pair of box.all('pair')) {
    const back = new Set(pair.steps.map(s=>s.undoes))
    pair.steps.forEach((step,i)=>{
      if (!step.batch || step.undoes || !visible(step.by,step.at)) return
      const prior = standsAt({steps:pair.steps.slice(0,i)}).held
      const state = back.has(step.id)?'undone':i===pair.steps.length-1?'ready':'changed'
      add('matches',step.batch,step.by,step.at,step.row,[{field:pair.code,was:prior?.row,now:step.to==='held'?step.row:undefined}],state,{pair,step})
    })
  }
  return [...runs.values()].sort((a,b)=>b.at-a.at)
}

export function takeBack(box:Box, id:string, picked?:readonly string[], at=Date.now()):number {
  const run = catalogue(box,at).find(r=>r.id===id)
  if (!run) return 0
  const subset = picked && new Set(picked)
  const lines = run.lines.filter(l=>l.state==='ready' && (!subset || subset.has(l.row)))
  const rows = new Set(lines.map(l=>l.row))
  if (!rows.size) return 0
  const by = box.me
  if (run.kind==='file') {
    const file = box.all('haul').find(f=>(f.with ?? f.id)===run.key && !f.back)
    return file ? undoFile(box,file.id,rows) : 0
  }
  if (run.kind==='batch') {
    const price = box.one('priceRun',run.key)!
    return applyRun(box,reverse(price,by,rows)) ? 0 : rows.size
  }
  if (run.kind==='facts') {
    undoOffers(box,run.key,false,rows)
    return rows.size
  }
  if (run.kind==='night') return emptyAgain(box,run.key,rows,at)
  if (run.kind==='matches') {
    const batch = newId()
    box.quietly(()=>{
      for (const {pair,step} of lines.flatMap(l=>l.matches)) {
        const undo:PairStep = {id:newId(),to:'off',row:step.row,by,at,batch,undoes:step.id}
        box.patch('pair',pair.id,{steps:[...pair.steps,undo],at})
      }
    })
    return rows.size
  }
  const source = box.one('productRun',run.key)!
  box.quietly(()=>{
    for (const l of source.lines) if (rows.has(l.row)) box.put('row',restored(box.one('row',l.row)!,l,by,at))
    box.patch('productRun',source.id,{backs:[...(source.backs ?? []),{by,at,rows:[...rows]}]})
  })
  return rows.size
}

export function selection(run:Run, selected:string[]) {
  const ready = run.lines.filter(l=>l.state==='ready')
  return {ready,chosen:ready.filter(l=>selected.includes(l.row)),allBack:run.lines.every(l=>l.state==='undone')}
}

export function displayValue(box:Box, id:string, key:string, match:boolean, value:unknown, blank:string) {
  if (value==null || value==='') return blank
  if (match) return rowName(box,String(value))
  const row = box.one('row',id)!, table = box.one('table',row.table)!, field = table.fields.find(f=>f.id===key)
  return field ? say(box,table,{...row,values:{...row.values,[key]:value}},field) || String(value) : String(value)
}
