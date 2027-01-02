import { useState } from 'react'
import { ChevronRight, Unlink } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { go } from '../base/words.ts'
import { Picture } from '../base/picture.tsx'
import { money } from '../fields/values.ts'
import { standsOf } from './as-one.ts'
import { formatGroupCounts, useLabels } from './group-words.ts'
import { removeVariant } from './kinds.ts'
import { colourStates, expandedMembers, familyColourSummary, variantRows, type VariantGroup } from './left.ts'
import { useMayChange } from './use.ts'
import { useT } from './words.ts'
import type { Thing } from './list.ts'
import './group-row.css'

export function useVariantRows(things:Thing[]) {
  const [open,set]=useState(new Set<string>())
  const toggle=(key:string)=>set(before=>{
    const next=new Set(before)
    if(!next.delete(key)) next.add(key)
    return next
  })
  const rows=variantRows(things,open)
  const members=expandedMembers(rows)
  return {rows,toggle,members}
}
export function GroupRow({group,toggle}:{group:VariantGroup;toggle:(key:string)=>void}) {
  const house=useHouse(), w=useLabels(), t=useT(), {first,low,high,members}=group
  const price=(n:number)=>money(n/10**minorDigits(first.currency),first.currency,first.currency===house.currency,true)
  const count=group.stock, stands=standsOf(members), some='some' in stands && stands.some!=='blank'?stands:undefined
  const names=colourStates(members,{here:w.hereShort,out:w.outShort,ask:w.askShort},3)
  const summary=familyColourSummary(members)
  const counts=formatGroupCounts(summary,Boolean(first.table.sell?.picture),w,formatNumber)
  return <button className="gd-group" type="button" aria-expanded={group.open} onClick={()=>toggle(group.key)}>
    <ChevronRight aria-hidden="true" size={18}/>
    <Picture src={first.pictures[0]} small className="gd-pic-row"/>
    <span><b>{group.name}</b><small title={colourStates(members,{here:w.hereShort,out:w.outShort,ask:w.askShort},members.length)}>{w.variants} ({members.length}) · {names}</small>{counts?<small className="gd-group-counts" data-family-summary>{counts}</small>:null}</span>
    <span><b>{low===undefined?t.ask:price(low)}{high!==undefined && high!==low?'\u00a0– '+price(high):''}</b>
      {count!==undefined && ('all' in stands && stands.all==='out'
        ? <small data-state="out">{t.noneNow}</small>
        : <small><span>{t.nLeft.replace('{n}',formatNumber(count))}{some?',':''}</span>{some && <> <span data-state={some.some}>{w[some.some].replace('{n}',formatNumber(some.n))}</span></>}</small>)}</span>
  </button>
}
export function RemoveVariant({one}:{one:Thing}) {
  const box=useBox(), may=useMayChange(), w=useLabels(), t=useT(), {toast}=useToast()
  if(!may(one.table,one.row,one.table.sell?.family)) return null
  const remove=async ()=>{
    if(!removeVariant(box,one.id)) return
    if((await box.settled()).state==='saved') toast({type:'success',title:w.removed+' · '+one.name,
      action:{label:t.runs,onClick:()=>go('goods','runs')}})
  }
  return <button className="gd-separate" type="button" title={w.remove} aria-label={w.remove+' · '+one.name}
    onClick={event=>{event.stopPropagation();void remove()}}><Unlink aria-hidden="true" size={16}/></button>
}
