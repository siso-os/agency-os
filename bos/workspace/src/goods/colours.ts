// origin: siso build. Products that were made as one although they come in several colours. Found by what their own name says, or the supplier's line they are
// matched to; split by one press for many, each colour with its own code and the same price; taken back by one press too. Nothing is split by itself.
import type { Box } from '../base/box.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { newId } from '../base/model.ts'
import { colourField, coloursOf, nameIn, nameWithout, standsAt, type ColourList } from '../supply/door.ts'
import { codesTaken, kindCode } from './codes.ts'
import { AXES, axesOf, giveAxes } from './kinds.ts'
import { textIn, thingsOf, type Thing } from './list.ts'
import { week, type ProductRun } from './receipt.ts'
import { catalogue, takeBack } from './runs.ts'
import { planSplit, singles, splitProduct } from './split.ts'

export interface Short { one:Thing; found:ColourList; /** Its name without them. */ head:string; /** What the codes of the other colours begin with. */ base:string }

/** Those that may be short of colours, the sure ones first. One that says which colour it is, is not. */
export function shortOf(box:Box,all:Thing[]):Short[] {
  const lines=new Map(box.all('supply').flatMap(s=>s.off?[]:s.lines.map(line=>[s.seller+'\0'+line.code,line] as const)))
  // Where the supplier's own lines tell the colours of a code apart, one line is one of them.
  const apart=new Set([...lines].flatMap(([key,line])=>line.of ? [key.slice(0,key.indexOf('\0')+1)+line.of] : []))
  const held=new Map(box.all('pair').flatMap(p=>{const at=standsAt(p).held, line=at && lines.get(p.seller+'\0'+p.code); return line && !apart.has(p.seller+'\0'+(line.of ?? line.code)) ? [[at.row,line] as const] : []}))
  const some=new Set(singles(all))
  return all.flatMap(one=>{
    if(!one.table.sell || one.row.joined || (one.table.sell.family ? !some.has(one) : false)) return []
    const axis=colourField(one.table), own=axis ? textIn(one.table,one.row,axis.id) : ''
    const line=held.get(one.id), mine=coloursOf(one.name,own), theirs=mine || own ? undefined : line && coloursOf(line.name,line.colour)
    const found=mine ?? theirs
    if(!found || (!axis && axesOf(one.table).length>=AXES)) return []
    return [{one,found,head:nameWithout(one.name,theirs ? {...theirs,from:'cell'} : found),base:(one.code ?? '').split(/[,;\s]+/)[0] || line?.of || line?.code || ''}]
  }).sort((a,z)=>Number(!!a.found.doubt)-Number(!!z.found.doubt))
}

/** As `planSplit` wants them: the colour, its code, its name. The one that stays as it is keeps its code. */
export const linesFor=({one,found,head,base}:Short,keep:number,taken:Set<string>)=>
  found.colours.map((colour,n)=>[colour,n===keep || !one.table.sell?.code ? '' : kindCode(base,colour,taken),nameIn(head,colour)])

export interface SplitDone { split:number; made:number; left:Short[]; together:string }
/** One step for each product, so that one that cannot be split holds up no other. */
export function splitColours(box:Box,some:readonly Short[],keep:Readonly<Record<string,number>>,names:{colour:string;family:string},shape=true):SplitDone {
  const together=newId(), left:Short[]=[], taken=codesTaken(box)
  if(!isDeputyOrOwner(box,box.one('person',box.me))) return {split:0,made:0,left:[...some],together}
  for(const id of new Set(some.map(s=>s.one.table.id))) {
    const table=box.one('table',id)!
    if(shape && (!table.sell!.family || !colourField(table))) box.quietly(()=>giveAxes(box,table,[names.colour],names.family))
  }
  let all=thingsOf(box), split=0, made=0
  for(const short of some) {
    const now=all.find(o=>o.id===short.one.id), axis=now && colourField(now.table), at=keep[short.one.id] ?? 0
    const plan=now && axis && now.name===short.one.name ? planSplit(all,now.id,axis.id,linesFor({...short,one:now},at,taken),at,shape) : undefined
    if(!plan || !splitProduct(box,plan,{share:true,together,head:short.head,all})) {left.push(short); continue}
    const word=String(box.one('row',short.one.id)!.values[now!.table.sell!.family!])
    split++; made+=plan.lines.filter(l=>l.action==='create').length
    // The next one's family must not get the same word.
    all=all.map(o=>o.id===short.one.id ? {...o,family:word,name:plan.lines[at]!.name} : o)
  }
  return {split,made,left,together}
}

/** What was split last with one press, and can still go back. */
export function lastSplit(box:Box,at=Date.now()):{together:string;at:number;runs:ProductRun[]}|undefined {
  const mine=box.all('productRun').filter(r=>r.kind==='split' && r.with && r.by===box.me && at<r.at+week && !r.backs?.length).sort((a,z)=>z.at-a.at), first=mine[0]
  return first && {together:first.with!,at:first.at,runs:mine.filter(r=>r.with===first.with)}
}
/** All of that press. One whose new colours are in use already stays as it is. */
export function unsplit(box:Box,together:string,at=Date.now()):{back:number;kept:number} {
  const ids=box.all('productRun').filter(r=>r.kind==='split' && r.with===together && !r.backs?.length).map(r=>'split/'+r.id), runs=new Map(catalogue(box,at).map(r=>[r.id,r]))
  let back=0
  // All of a product or nothing of it: half a split helps nobody.
  for(const id of ids) if(runs.get(id)?.lines.every(l=>l.state==='ready') && takeBack(box,id,undefined,at)) back++
  return {back,kept:ids.length-back}
}
