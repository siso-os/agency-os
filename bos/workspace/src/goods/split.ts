import type { Box } from '../base/box.ts'
import { plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import { makeRows } from '../fields/values.ts'
import { axesOf, chosen, headOf, MOST, wordFor } from './kinds.ts'
import { thingsOf, type Thing } from './list.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { colourField } from '../supply/door.ts'
import { record } from './receipt.ts'
import { sharedFields } from './split-guard.ts'

type Action='match'|'keep'|'create'
type Problem='count'|'keepOne'|'conflict'|'duplicate'|'columns'|'grouped'|'choice'|'missing'
interface Line { value:string; code:string; name:string; action:Action; existing?:Thing }
interface Proposal {
  id:string; axis:string; input:string[][]; keep:number; shape:boolean; lines:Line[]
  stop?:Problem; at?:number
}

const groupKey=(one:Thing)=>JSON.stringify([one.table.id,one.family])
export function singles(all:Thing[]) {
  const counts=new Map<string,number>()
  for(const one of all) counts.set(groupKey(one),(counts.get(groupKey(one))??0)+1)
  return all.filter(one=>!one.row.joined && one.table.sell?.family && (!one.family || counts.get(groupKey(one))===1))
}

export function awaitingPrice(box:Box,all:Thing[]) {
  const waiting=new Set(box.all('productRun').filter(r=>r.kind==='split').flatMap(r=>r.lines.flatMap(l=>l.made?[l.row]:[])))
  return all.filter(o=>waiting.has(o.id) && o.price===undefined && !o.row.joined)
}

export function planSplit(all:Thing[],id:string,axis:string,input:string[][],keep:number,shape=true):Proposal {
  const lines:Line[]=[], plan={id,axis,input,keep,lines,shape}
  const available=new Set(singles(all)), source=all.find(o=>o.id===id)
  if(!source || !available.has(source)) return {...plan,stop:'grouped'}
  const field=axesOf(source.table).find(f=>f.id===axis)
  if(!field && axis!=='') return {...plan,stop:'missing'}
  const head=headOf(all,source), codes=new Set<string>(), values=new Set<string>(), matched=new Set<string>()
  for(const [at,cells] of input.entries()) {
    const [value='',typed='',title='']=cells.map(v=>v.trim().replace(/\s+/g,' '))
    if(!value || cells.slice(3).some(Boolean) || /[,;\s]/.test(typed) || (typed && !source.table.sell?.code)) return {...plan,stop:'columns',at}
    if(field?.type==='choice' && !shape && !field.options?.some(o=>fold(o.label)===fold(value))) return {...plan,stop:'choice',at}
    const key=plainCode(typed)
    if(values.has(fold(value)) || (key && codes.has(key))) return {...plan,stop:'duplicate',at}
    values.add(fold(value)); codes.add(key)
    const hits=key?all.filter(o=>o.codes.includes(key)):[]
    if(hits.length>1) return {...plan,stop:'conflict',at}
    const prior=hits[0]
    if(at===keep && key && prior!==source || at!==keep && prior===source) return {...plan,stop:'keepOne',at}
    if(prior && (prior.table.id!==source.table.id || !available.has(prior) || matched.has(prior.id))) return {...plan,stop:'conflict',at}
    if(prior) matched.add(prior.id)
    const existing=at===keep?source:prior, action=at===keep?'keep':prior?'match':'create'
    lines.push({value,code:existing?.code??typed,name:action==='match'?prior!.name:title || head+', '+value,action,...(existing?{existing}:{})})
  }
  if(lines.length<2 || lines.length>MOST) return {...plan,stop:'count'}
  if(!lines[keep]) return {...plan,stop:'keepOne'}
  return plan
}

// Re-resolve the codes on commit. A changed match requires another preview.
// `share`: the new ones are the same thing in another colour, so they begin with its price, cost and facts.
export function splitProduct(box:Box,plan:Proposal,{share=false,together,head,all=thingsOf(box)}:{share?:boolean;together?:string;/** What they are all called, where the old name says more. */ head?:string;all?:Thing[]}={}):boolean {
  // One product becomes several only when the owner or a deputy says so; the server asks the same (`receipt-guard.ts`).
  if(!isDeputyOrOwner(box,box.one('person',box.me))) return false
  const {id,axis,input,keep,shape}=plan, next=planSplit(all,id,axis,input,keep,shape)
  if(plan.stop || next.stop || next.lines.some((line,i)=>line.existing?.row!==plan.lines[i]?.existing?.row || line.name!==plan.lines[i]?.name)) return false
  const source=next.lines[keep]!.existing!, {table}=source, sell=table.sell!, field=axesOf(table).find(f=>f.id===axis)
  const word=source.family || wordFor(all,head ? {...source,name:head} : source), existing=next.lines.flatMap(l=>l.existing?[l.existing.id]:[])
  box.quietly(()=>record(box,'split',existing,()=>{
    const cells=chosen(box,table,field?[field]:[],next.lines.map(l=>[l.value]))
    const fresh:Record<string,unknown>[]=[]
    const like=share?Object.fromEntries(sharedFields(table).flatMap(f=>source.row.values[f]===undefined?[]:[[f,source.row.values[f]]])):{}
    for(const line of next.lines) {
      const values={...(line.existing?{}:like),...line.existing?.row.values,[sell.family!]:word,...cells([line.value]),[table.fields[0]!.id]:line.name}
      if(line.existing) {
        box.patch('row',line.existing.id,{values,by:box.me,at:Date.now()})
      } else {
        if(sell.code && line.code) values[sell.code]=line.code
        if(sell.online) values[sell.online]=false
        fresh.push(values)
      }
    }
    // No arbitrary first choice from a category, colour or status column.
    const made=makeRows(box,{...table,fields:table.fields.filter(f=>f.type!=='choice')},fresh).map(r=>r.id)
    // A line of a supplier that lists these colours stays with the one that was kept: the others read its price there (`supply/shares.ts`).
    if(field && colourField(table)?.id===field.id) for(const id of made) box.patch('row',id,{colourOf:source.id})
    return made
  },ids=>ids,together))
  return true
}

export const label=(one:Thing)=>[one.name,one.code].filter(Boolean).join(' · ')
export const describe=(value:string,code:string)=>[value,code].filter(Boolean).join(' · ')
export function splitChoices(all:Thing[],may:(table:Thing['table'],row?:Thing['row'])=>boolean) {
  return singles(all).filter(o=>may(o.table) && may(o.table,o.row))
}
