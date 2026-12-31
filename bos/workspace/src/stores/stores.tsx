// origin: siso build. The public identity and totals of each house. Limit the live table to one page.
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { SearchInput } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { PageTabs, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { fold, go, to } from '../base/words.ts'
import { exact } from '../till/said.ts'
import type { Store } from './kinds.ts'
import { issue, latest, mayPush, stateOf, totals } from './updates.ts'
import { Detail, Import, Updates } from './pages.tsx'
import { useT } from './words.ts'
import './stores.css'

const tabs = ['attention','live','draft','behind','all','updates'] as const
export function Brand({s}:{s:Store}) {
  return <Two mark={<span className="ws-st-logo" style={{backgroundColor:s.colours[0]}}>{s.logo?<img alt="" referrerPolicy="no-referrer" src={s.logo}/>:s.title[0]}</span>} top={s.title} under={s.address}/>
}
export default function Stores({path}:{path:string[]}) {
  const box=useBox(), me=useMe(), t=useT(), now=useNow(60000), list=useAll('stores'), runs=useAll('storeRun')
  const run=latest(box), can=mayPush(box,me), [q,setQ]=useState(''), [page,setPage]=useState(0)
  const [where,id]=path, tab=tabs.find(x=>x===where)??'attention', open=list.find(s=>s.id===where)
  const rows=useMemo(()=>{
    const map=new Map(run?.results.map(r=>[r.store,r]))
    return list.map(s=>{
      const result=map.get(s.id), state=stateOf(s,now), problem=issue(s,result,now)
      return {s,state,problem,sum:totals(s),behind:!!result && s.signal?.version!==result.to && result.state!=='moved',find:fold([s.title,s.address,s.client].join(' '))}
    })
  },[list,run,now])
  type Line=typeof rows[number]
  const filter=(k:string,r:Line)=>k==='all' || (k==='attention'?!!r.problem:k==='behind'?r.behind:r.state===k)
  const needle=fold(q.trim()), shown=rows.filter(r=>filter(tab,r) && r.find.includes(needle)), start=Math.min(page*40, Math.floor(Math.max(0,shown.length-1)/40)*40)
  const age=(ms:number)=>ms<3600000?Math.floor(ms/60000)+' '+t.min:ms<86400000?Math.floor(ms/3600000)+' '+t.hour:Math.floor(ms/86400000)+' '+t.day
  const columns:DeskColumn<Line>[]=[
    {id:'name',header:t.titleStore,cell:({s})=><Brand s={s}/>,value:({s})=>s.title},
    {id:'client',header:t.client,priority:3,cell:({s})=>s.client,value:({s})=>s.client},
    {id:'state',header:t.state,phone:'sub',cell:({problem,state})=><span className={problem?'ws-st-bad':''}>{problem?t[problem]:state==='draft'?t.new:t.live}</span>,value:r=>r.problem??r.state},
    {id:'version',header:t.version,phone:'named',cell:({s})=><Two top={s.signal?.version??'·'} under={s.hold?t.holding:null}/>,value:({s})=>s.signal?.version??''},
    {id:'orders',header:t.orders,numeric:true,phone:'named',cell:({sum})=>sum?.orders??'·',value:r=>r.sum?.orders??0},
    {id:'sales',header:t.sales,numeric:true,phone:'end',cell:({sum,s})=>sum && s.signal?.currency?exact(sum.sales,s.signal.currency):'·',value:r=>r.sum?.sales??0},
    {id:'last',header:t.last,priority:2,cell:({s})=>s.signal?age(now-s.signal.at):'·',value:({s})=>s.signal?.at??0},
  ]
  return <div className="ws-sheet ws-work">
    <Head title={t.title}><Do icon={<Plus/>} label={t.add} onClick={()=>go('stores','new')}/></Head>
    <PageTabs label={t.title} at={tab} all={tabs.map(k=>({id:k,label:t[k]+(k==='updates'?'':' '+rows.filter(r=>filter(k,r)).length),href:to('stores',k)}))}/>
    {tab==='updates'?<Updates run={runs.find(r=>r.id===id)??run} can={can}/>:!list.length?<Nothing under scene="reading-room" title={t.empty} line={t.help}/>:<div className="ws-st">
      <div className="ws-st-actions"><SearchInput value={q} onValueChange={v=>{setQ(v);setPage(0)}} label={t.search} placeholder={t.search}/><small>{t.week}</small></div>
      {shown.length?<DataTable label={t.title} rows={shown.slice(start,start+40)} columns={columns} rowKey={r=>r.s.id} state="ready" columnFilters={false} onOpen={r=>go('stores',r.s.id,tab)}/>:<p>{t.none}</p>}
      {shown.length>40 && <div className="ws-st-actions"><button disabled={!start} onClick={()=>setPage(start/40-1)}>{t.prev}</button>{start+1}–{Math.min(start+40,shown.length)} / {shown.length}<button disabled={start+40>=shown.length} onClick={()=>setPage(start/40+1)}>{t.more}</button></div>}
    </div>}
    <Opened open={!!open || where==='new'} title={open?.title??t.add} onClose={()=>go('stores',open?id:undefined)} wide>
      {open?<Detail key={open.id} s={open} can={can}/>:where==='new'?<Import/>:null}
    </Opened>
  </div>
}
