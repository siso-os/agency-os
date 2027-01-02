// uihub: siso:bos-desk-undo
import { firstSheet, cellsOf, toWords } from './sheets.ts'
import { useRef, useState } from 'react'
import { PickOne } from '@siso-blocks/bos/desk'
import { Button, StateNotice } from '@siso-blocks/bos/ui'
import { useBox, useAll } from '../base/box.ts'
import { Bar } from '../base/page-bar.tsx'
import { go, to } from '../base/words.ts'
import { colourField } from '../supply/door.ts'
import { codesTaken } from './codes.ts'
import { linesFor, type Short } from './colours.ts'
import { MissingColours } from './colours.tsx'
import { useShort } from './use-colours.ts'
import { axesOf } from './kinds.ts'
import type { Thing } from './list.ts'
import { awaitingPrice, describe, label, planSplit, splitChoices, splitProduct } from './split.ts'
import { useMayChange, useMayShape, useThings } from './use.ts'
import { useT } from './words.ts'
import { useSplit } from './split-words.ts'
import './split.css'

export default function Split({id}:{id?:string}) {
  const box=useBox(), t=useT(), w=useSplit(), all=useThings(), may=useMayChange()
  useAll('productRun')
  const [selected,pick]=useState(id)
  const choices=splitChoices(all,may), {allowed,every:shorts}=useShort(all)
  const source=choices.find(o=>o.id===selected), waiting=awaitingPrice(box,all)
  return <div className="ws-sheet gd-page">
    <Bar title={t.split} say={t.more} back={{at:['goods'],label:t.title}}>
      <Button variant="outline" onClick={()=>go('goods','runs')}>{t.runs}</Button>
    </Bar>
    <div className="gd-split">
      {!allowed?<StateNotice kind="empty" title={w.whoMay}/>:<>
      {!!waiting.length && <details><summary>{w.waiting} ({waiting.length})</summary>
        {waiting.map(o=><a key={o.id} href={to('goods',o.id,'price')}>{label(o)}</a>)}</details>}
      {!id && <MissingColours every={shorts} onEdit={one=>{pick(one);go('goods','split',one)}}/>}
      <h2>{w.byHand}</h2>
      {!choices.length?<StateNotice kind="empty" title={w.empty}/>:<>
        <PickOne showLabel label={w.choose} placeholder={w.find} value={source?.id??''} onChange={pick}
          options={choices.map(o=>({value:o.id,label:label(o)}))}/>
        {source?<Editor key={source.id} source={source} all={all} short={shorts.find(s=>s.one.id===source.id)}/>:selected && <p role="alert">{w.grouped}</p>}
      </>}</>}
    </div>
  </div>
}
function Editor({source,all,short}:{source:Thing;all:Thing[];short?:Short}) {
  const box=useBox(), w=useSplit(), shape=useMayShape(), file=useRef<HTMLInputElement>(null)
  const axes=axesOf(source.table), colour=colourField(source.table), [axis,setAxis]=useState((short && colour || axes[0])?.id??''), [text,type]=useState(()=>short?toWords(linesFor(short,0,codesTaken(box))):'')
  // The same thing in another colour costs the same; another size or model need not.
  const share=!!colour && axis===colour.id, [keep,select]=useState(0)
  const [error,fail]=useState(''), [busy,save]=useState(false)
  const cells=cellsOf(text), plan=planSplit(all,source.id,axis,cells,keep,shape(source.table))
  const change=(next:string)=>{type(next);select(0);fail('')}
  async function open(input:File) {
    try {
      const sheet=await firstSheet(input)
      if(!sheet?.length) throw new Error()
      change(toWords(sheet))
    } catch {change('');fail(w.broken)}
  }
  async function apply() {
    if(!splitProduct(box,plan,{share,...(share && short ? {head:short.head} : {})})) return fail(w.stale)
    save(true)
    const result=await box.settled()
    if(result.state==='saved') go('goods','runs')
    else {save(false);fail(w.stale)}
  }
  return <>
    <div className="gd-split-picker">
      <PickOne showLabel label={w.by} value={axis} onChange={setAxis} empty={w.model}
        options={axes.map(f=>({value:f.id,label:f.name}))}/>
      <Button variant="outline" onClick={()=>file.current?.click()}>{w.upload}</Button>
      <input type="file" hidden ref={file} accept=".csv,.tsv,.xlsx" onChange={e=>{const f=e.target.files?.[0]; if(f) void open(f); e.target.value=''}}/>
    </div>
    <label>{w.list}<textarea rows={4} placeholder={w.example} value={text} onChange={e=>change(e.target.value)}/><small>{w.hint}</small></label>
    {cells.length>1 && cells.length<=50 && <PickOne showLabel label={w.keepTitle} value={String(keep)}
      options={cells.map((row,i)=>({value:String(i),label:(i+1)+' · '+row[0]}))} onChange={v=>select(Number(v))}/>}
    {error && <p role="alert">{error}</p>}
    {text && (plan.stop?<p role="alert">{plan.at!==undefined && w.line+' '+(plan.at+1)+' · '}{w[plan.stop]}</p>:
      <section aria-label={w.preview}>
        <strong>{w.preview} ({plan.lines.length})</strong>
        {plan.lines.map(l=><div className="gd-split-row" key={l.value}><span>{l.name}<small>{describe(l.value,l.code)}</small></span><span>{share && l.action==='create'?w.fresh:w[l.action]}</span></div>)}
        <p>{share?w.sameColour:w.keeps}</p>
        <Button disabled={busy} onClick={apply}>{w.confirm}</Button>
      </section>)}
  </>
}
