// origin: siso build. A product with variants as one line of the list on a computer: whatever it says stands under its own heading, as it does for a
// product without variants. What several say as one is decided in `as-one.ts`.
import { ChevronRight } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { StatusBadge, formatNumber, getLocale, onRowItself } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Picture } from '../base/picture.tsx'
import { day } from '../deliver/say.ts'
import { money, say } from '../fields/values.ts'
import { sayShelf } from '../stock/word.ts'
import { channelOf, comingOf, hasField, needsOf, onlineOf, paceOf, shared, span, standsOf, tickedOf } from './as-one.ts'
import { formatGroupTheirs, useLabels } from './group-words.ts'
import { kindSays } from './kinds.ts'
import { colourStates, familyColourSummary, type VariantGroup } from './left.ts'
import type { Column, Need } from './list.ts'
import { useT } from './words.ts'
import './group-row.css'

const NONE=<span className="gd-quiet">—</span>
export function GroupLine({group,columns,soon,toggle,ticked,turn,onOpen}:{
  group:VariantGroup;columns:Column[];soon:boolean;toggle:(key:string)=>void;ticked:ReadonlySet<string>
  turn:(ids:string[],on:boolean)=>void;onOpen:(id:string,need?:Need)=>void
}) {
  const box=useBox(), house=useHouse(), w=useLabels(), t=useT(), {first,members:all,stock}=group
  const on=tickedOf(all,ticked), stands=standsOf(all), summary=familyColourSummary(all)
  const price=(n:number)=><span>{money(n/10**minorDigits(first.currency),first.currency,first.currency===house.currency,true)}</span>
  const from=(cents:(number|undefined)[])=>{
    const two=span(cents)
    return !two?NONE:two.low===two.high?price(two.low):<span className="gd-span"><span>{price(two.low)} –</span> {price(two.high)}</span>
  }
  const same=(said:(string|undefined)[])=>{
    const one=shared(said)
    return one===null?<span className="gd-quiet">{w.varies}</span>:one?<span className="gd-line" title={one}>{one}</span>:NONE
  }
  const some='some' in stands?w[stands.some].replace('{n}',formatNumber(stands.n)):undefined
  const cell=(column:Column)=>{
    switch(column.id) {
      case 'picture':return <span className="gd-pic-group"><Picture src={first.pictures[0]} small soon={soon} className="gd-pic-row"/>{first.table.sell?.picture?<small className="gd-pic-count" data-pic-count title={w.pictured.replace('{p}',formatNumber(summary.pictured)).replace('{t}',formatNumber(summary.total))}>{`${formatNumber(summary.pictured)}/${formatNumber(summary.total)}`}</small>:null}</span>
      case 'name':return <><button type="button" className="gd-name gd-open" title={group.name} aria-expanded={group.open} onClick={()=>toggle(group.key)}><span>{group.name}</span><ChevronRight aria-hidden="true"/></button>
        <small className="gd-under" title={colourStates(all,{here:w.hereShort,out:w.outShort,ask:w.askShort},all.length)}>{w.variants} ({formatNumber(all.length)}) · {all.slice(0,3).map(one=>kindSays(one,all)).join(' · ')}{all.length>3?' …':''}</small></>
      case 'code':return same(all.map(one=>one.code.split(/[,;]/)[0]))
      case 'state':return 'some' in stands
        ? stands.some==='blank'?<span className="gd-quiet">{some}</span>:<StatusBadge tone={stands.some==='out'?'crit':'warn'}>{some}</StatusBadge>
        : stands.all==='out'||stands.all==='low'?<StatusBadge tone={stands.all==='out'?'crit':'warn'}>{t[stands.all]}</StatusBadge>:<span className={stands.all==='blank'?'gd-quiet':undefined}>{t[stands.all]}</span>
      case 'level':{
        const word=comingOf(all)
        return stock===undefined?some && 'some' in stands && stands.some==='blank'?<span className="gd-quiet">{some}</span>:NONE:<span className="gd-level" data-state={'all' in stands?stands.all:undefined}><b>{formatNumber(stock)}</b>{'some' in stands
          ? <small data-state={stands.some}>{some}</small>
          : stands.all==='out'?<small>{word?sayShelf(word,getLocale()==='vi',day):t.isOut}</small>:stands.all==='low'?<small>{t.runsLow}</small>:null}</span>
      }
      case 'theirs':{
        const view=formatGroupTheirs(summary,w,formatNumber)
        return view.kind==='none'
          ? NONE
          : view.kind==='ask'
            ? <span className="gd-theirs" data-kind="ask"><StatusBadge tone="warn">{view.badge}</StatusBadge><small>{view.detail}</small></span>
            : <span className="gd-theirs" data-kind="summary"><b>{view.head}</b>{view.detail?<small>{view.detail}</small>:null}</span>
      }
      case 'brand':return same(all.map(one=>one.brand))
      case 'group':return same(all.map(one=>one.group))
      case 'price':return from(all.map(one=>one.price))
      case 'full':{
        const needs=needsOf(all)
        return needs.length?<span className="gd-lacks">{needs.map(({need,id})=><button key={need} type="button" onClick={()=>onOpen(id,need)}>{t[need]}</button>)}</span>:null
      }
      case 'online':{
        const n=onlineOf(all)
        return n===all.length?t.on:n?w.online.replace('{n}',formatNumber(n)).replace('{all}',formatNumber(all.length)):<span className="gd-quiet">{t.offWhy}</span>
      }
      case 'pace':{ const pace=paceOf(all); return pace?formatNumber(Math.round(pace*30)):NONE }
    }
    if(column.channel) {
      const {cents,own}=channelOf(all,column.channel)
      return <span className={own?undefined:'gd-ruled'}>{from(cents)}</span>
    }
    const field=column.field
    return field?same(all.map(one=>hasField(one,field.id)?say(box,one.table,one.row,field):undefined)):NONE
  }
  return <tr data-on={on===all.length||undefined} onClick={event=>{ if(onRowItself(event)) toggle(group.key) }}>
    <td data-col="tick"><label><input type="checkbox" aria-label={`${t.pick}: ${group.name}`} checked={on===all.length} ref={box=>{ if(box) box.indeterminate=on>0 && on<all.length }} onChange={event=>turn(all.map(one=>one.id),event.target.checked)}/></label></td>
    {columns.map(column=><td key={column.id} data-col={column.id} data-number={column.number}>{cell(column)}</td>)}
  </tr>
}
