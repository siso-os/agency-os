// origin: siso build. Store details, import preview and the current release.
import { useMemo, useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { go } from '../base/words.ts'
import { exact } from '../till/said.ts'
import { enrich, make, rowsOf, textOk } from './import.ts'
import type { Draft, Run, Store } from './kinds.ts'
import { change, connect, disagrees, latest, mayPush, pin, stalled, version } from './updates.ts'
import { useT } from './words.ts'
import { Brand } from './stores.tsx'

export function Import() {
  const box=useBox(), t=useT(), stores=useAll('stores')
  const [raw,setRaw]=useState(''), [busy,setBusy]=useState(0), [notes,setNotes]=useState<string[]>([]), [done,setDone]=useState(0)
  const can=mayPush(box,box.one('person',box.me))
  const rows=useMemo(()=>rowsOf(raw,stores),[raw,stores]), ready=rows.filter(r=>r.draft && (!r.draft.house || can))
  function edit(text:string){setRaw(text);setDone(0);setNotes([])}
  async function create(){
    const missed:string[]=[], drafts:Draft[]=[]
    setBusy(1)
    try {
      for(const [i,row] of ready.entries()) {
        setBusy(i+1)
        let draft=row.draft!
        if(box.source.reach && !draft.factoryId && !draft.address.endsWith('.example')) {
          try {draft=await enrich(draft,box.source.reach)} catch {missed.push(draft.address+' · '+t.skipped)}
        }
        drafts.push(draft)
      }
      // Send each batch as a single edit. A bad import row was already isolated in the preview.
      let made=0
      for(let start=0;start<drafts.length;start+=100) {
        const batch=drafts.slice(start,start+100)
        const created=box.together(()=>batch.filter(draft=>make(box,draft)))
        const saved=await box.settled()
        if(saved.state==='saved') made+=created.length
        else {missed.push(saved.state==='refused'?saved.why:t.pending);break}
      }
      setDone(made);setNotes(missed)
    } finally { setBusy(0) }
  }
  return <div className="ws-st">
    <label>{t.paste}<textarea disabled={!!busy} rows={5} placeholder={'wren.example\ncoral.example'} value={raw} onChange={e=>edit(e.target.value)}/></label>
    <p>{t.hint}</p>
    <div className="ws-st-actions">
      <label className="ws-st-action">{t.file}<input className="sr-only" type="file" disabled={!!busy} accept=".json,.jsonl,.csv,.txt" onChange={async e=>{const f=e.target.files?.[0]; if(f) {if(f.size>2000000) {edit('');setNotes([t.large])} else edit(await f.text())}}}/></label>
      <Button disabled={!ready.length||!!busy} onClick={create}>{busy?t.read+' '+busy:t.save+' ('+ready.length+')'}</Button>
    </div>
    {done>0 && <div className="ws-st-actions" role="status">{t.saved} · {done}<button onClick={()=>go('stores','draft')}>{t.draft}</button></div>}
    {notes.map(name=><p key={name}>{name}</p>)}
    {!done && !busy && <div>{rows.map(({draft,why,line})=><div key={line} className="ws-st-row"><span>{line}</span>{draft?<><Two top={draft.title} under={draft.address}/><span>{draft.house&&!can?t.manager:t.ready}</span></>:<strong>{t[why??'bad']}</strong>}</div>)}</div>}
  </div>
}
export function Detail({s,can}:{s:Store;can:boolean}) {
  const box=useBox(), t=useT(), {lang}=useHouse(), [reason,setReason]=useState(''), [message,setMessage]=useState('')
  const [house,setHouse]=useState('')
  const seen=s.signal, max=Math.max(1,...(seen?.days?.map(d=>d.sales)??[]))
  async function key(revoke:boolean) {
    setMessage('')
    try {
      const res=await fetch('/api/stores/key',{method:'POST',signal:AbortSignal.timeout(10_000),headers:{'content-type':'application/json'},body:JSON.stringify({id:s.id,revoke})})
      if(!res.ok) throw Error()
      const answer=await res.json()
      setMessage(revoke?t.revoked:t.copy+' '+answer.key)
    } catch { setMessage(t.unavailable) }
  }
  function download(){
    const {signal,look,history,hold,...draft}=s
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}))
    a.download=s.address+'.json';a.click();URL.revokeObjectURL(a.href)
  }
  const events=[...s.history,...box.all('storeRun').flatMap(r=>{
    const job=r.results.find(x=>x.store===s.id)
    return job?.sent?[{at:job.sent,by:r.by,what:'update' as const,detail:job.to+' · '+t[job.state]}]:[]
  })].sort((a,b)=>b.at-a.at)
  return <div className="ws-st">
    <div className="ws-st-row"><Brand s={s}/><span>{s.client} · {s.trade}</span></div>
    <div className="ws-st-row"><span>{s.house?t.house+' · '+s.house:t.platform}</span><strong>{seen?.version??t.new}</strong></div>
    {!!seen?.open && <p className="ws-st-bad">{seen.target} · {t.partial} · {seen.open}</p>}
    {can && !seen && !s.house && <div className="ws-st-actions">
      <label>{t.house}<input value={house} maxLength={64} onChange={e=>setHouse(e.target.value)}/></label>
      <button disabled={!version(house)} onClick={()=>box.put('stores',connect(s,house,box.me,Date.now()))}>{t.link}</button>
    </div>}
    <div className="ws-st-actions">{t.look}{s.colours.map((c,i)=><span key={i} className="ws-st-swatch" style={{backgroundColor:c}} title={c}/>)}{s.colours.join(' ')}</div>
    {s.house && seen && <div>
      <strong className={disagrees(s)?'ws-st-bad':''}>{disagrees(s)?t.mismatch:t.desk}</strong>
      <p>{s.look ? [new Date(s.look.at).toLocaleString(lang),s.look.version??t.unknown,!s.look.up?t.away:!s.look.checkout?t.broken:t.ok].join(' · ') : t.noCheck}</p>
    </div>}
    {seen?<>{seen.days && seen.currency && <><h3>{t.sales} · {t.days}</h3><div className="ws-st-chart">{seen.days.map(d=><i key={d.day} style={{height:100*d.sales/max+'%',backgroundColor:s.colours[0]}} title={d.day+' · '+exact(d.sales,seen.currency!)}/>)}</div>
      <small className="ws-st-range"><span>{seen.days[0]?.day}</span><span>{seen.days.at(-1)?.day}</span></small>
      <details><summary>{t.orders} · {t.sales}</summary>{seen.days.map(d=><div key={d.day} className="ws-st-row"><span>{d.day}</span><span>{d.orders}</span><b>{exact(d.sales,seen.currency!)}</b></div>)}</details></>}
      {s.hold && <p>{t.holding} · {s.hold.version} · {s.hold.reason}</p>}
      {can && <div className="ws-st-actions">{!s.hold && <label>{t.reason}<input maxLength={150} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
        <button disabled={!s.hold&&!textOk(reason)} onClick={()=>{box.put('stores',pin(s,s.hold?'':reason.trim(),box.me,Date.now()));setReason('')}}>{s.hold?t.release:t.hold}</button></div>}
    </>:<p>{t.waitingFor}</p>}
    <div className="ws-st-actions"><button onClick={download}>{t.get}</button>{can && box.source.reach && <><button onClick={()=>key(false)}>{t.key}</button><button onClick={()=>key(true)}>{t.revoke}</button></>}</div>
    {message && <code role="status">{message}</code>}
    <h3>{t.history}</h3><div>{[...events,{at:s.at,by:s.by,what:'created',detail:''}].map((e,i)=><div key={i} className="ws-st-row">
      <Two top={e.what==='created'?t.when:e.what==='hold'?t.hold:e.what==='release'?t.release:e.what==='update'?t.updates:e.what==='connect'?t.connect:t.changed} under={e.detail}/>
      <Two top={box.one('person',e.by)?.name??t.auto} under={new Date(e.at).toLocaleString(lang)}/></div>)}</div>
  </div>
}
export function Updates({run,can}:{run?:Run;can:boolean}) {
  const box=useBox(), t=useT(), [title,setTitle]=useState(''), [limit,setLimit]=useState('10'), [error,setError]=useState(false)
  const stores=new Map(useAll('stores').map(s=>[s.id,s])), group=run?.results.filter(r=>r.ring===run.ring && !['held','moved'].includes(r.state))??[]
  const failed=group.filter(r=>r.state==='failed').length
  const urgent=!!run && stalled(run, Date.now())
  function submit(what:'push'|'urgent'|'stop'|'back') {
    const next=change(box,what,title.trim(),Number(limit))
    setError(!next)
    if(next){setTitle('');go('stores','updates')}
  }
  return <div className="ws-st">
    {run && <Top figure={run.results.filter(r=>r.state==='good').length+' / '+run.results.length} says={(run.back?t.rollback:run.title)+' · '+t[run.state]} line={t.ring+' '+run.ring+' · '+t.failed+' '+failed+' / '+group.length+' · '+t.threshold+' '+run.limit+'%'}/>}
    <p>{t.rule}</p>
    {can && latest(box)?.id===run?.id && <div className="ws-st-actions">
      {run?.state==='running' && <Button onClick={()=>submit('stop')}>{t.stop}</Button>}
      {(run?.state!=='running' || urgent) && <>
        <label>{t.version}<input placeholder="v2.4.2" value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label>{t.limit}<input type="number" min="0" max="100" value={limit} onChange={e=>setLimit(e.target.value)}/></label>
        <Button onClick={()=>submit(urgent?'urgent':'push')} disabled={!title || !limit}>{urgent?t.urgent:t.push}</Button>
        {run && !urgent && !run.back && <button onClick={()=>submit('back')}>{t.back}</button>}
      </>}
    </div>}
    {error && <p role="alert">{t.noChange}</p>}
    {run && <div>{run.results.map(r=><div key={r.store} className="ws-st-row">
      <Two top={stores.get(r.store)?.title??r.store} under={t.ring+' '+r.ring+' · '+r.from+' → '+r.to}/>
      <span className={r.state==='failed'||r.state==='unreachable'?'ws-st-bad':''}>{t[r.state]}</span></div>)}</div>}
  </div>
}
