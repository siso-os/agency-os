// The store is the only writer of its own totals. The agency only assigns a version.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, expect } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { listFor } from '../workspace/src/hands/mcp.ts'
import { inspect, lookRound } from '../workspace/src/stores/look.ts'
import { sampleStores } from '../workspace/src/stores/sample.ts'
import { advance, change, connect, issue, latest, pin, plan, totals, DAY } from '../workspace/src/stores/updates.ts'
import { storesHand } from '../workspace/src/stores/hand.ts'
import { enrich, rowsOf } from '../workspace/src/stores/import.ts'

const person=(id:string,access:Person['access']='member'):Person=>({id,access,name:id,email:id+'@example.org',role:'',team:''})
const now=Date.now()
function fixture(count=40):Held {
  const held=sampleStores(now,count,'ann')
  return {house:[{...HOUSE,places:['+stores'],me:'ann'}],person:[person('ann','owner'),person('bob'),person('manager')],stores:held.stores}
}
const workspace=(count=40)=>new Box(memorySource(),fixture(count))
it('ingests a hundred records, quotes, unsafe cells, repeated domains and a broken row independently',async()=>{
  const csv='address,name,client\nhttps://www.hush.example/,"Hush, Inc",Oak\nno\n=bad,Name\nHUSH.EXAMPLE,Other\nhttps://127.0.0.1/,Private\ntwo.example,Two'
  const rows=rowsOf(csv,[])
  expect(rows.map(r=>r.why)).toEqual([undefined,'bad','formula','duplicate','bad',undefined])
  expect(rows[0]!.draft?.title).toBe('Hush, Inc')
  const records=Array.from({length:100},(_,i)=>({schema:'site.json/1',canonical:'https://door'+i+'.example',business:{name:'Juniper '+i},menu:[{sku:'same',price:i}]}))
  const drafts=rowsOf(JSON.stringify(records),[])
  expect(drafts.filter(r=>r.draft)).toHaveLength(100)
  expect(JSON.stringify(drafts)).not.toContain('sku')
  const got=await enrich(rowsOf('pine.example',[])[0]!.draft!,async at=>({at,blob:new Blob(['<title>Pine Pantry</title><meta name="theme-color" content="#0b4f5c"><link rel="icon" href="/logo.png"><p>Restaurant pizza burger dinner breakfast cafe menu</p>']),type:'text/html'}))
  expect(got.title).toContain('Pine')
  expect(got.colours).toContain('#0b4f5c')
  expect(got.logo).toContain('logo.png')
})
it('indexes a thousand stores, detects unusual silence and keeps the tools small',()=>{
  const box=workspace(1000), start=performance.now()
  const all=box.all('stores').map(s=>[s.id,issue(s,undefined,now),totals(s)])
  expect(all).toHaveLength(1000)
  expect(all[5]![1]).toBe('quiet')
  const run=change(box,'push','3.0.0')!
  expect(run.results.filter(r=>r.state==='sent').map(r=>r.store)).toEqual(['store0001'])
  expect(run.results.some(r=>!box.one('stores',r.store)?.house)).toBe(false)
  console.log('1000 summaries and first ring ms',Math.round(performance.now()-start))
  expect(listFor(box).some(one=>one.name==='stores')).toBe(true)
  box.patch('house','house',{places:['home']})
  expect(listFor(box).some(one=>one.name==='stores')).toBe(false)
})
// Exercise the subsequent groups separately once the agency is already verified on this release.
function afterAgency(title:string) {
  const box=workspace(), agency=box.one('stores','store0001')!
  const signal={...agency.signal!,version:title,at:Date.now()}
  box.patch('stores',agency.id,{signal,look:{version:title,at:signal.at,up:true,checkout:true}})
  return box
}
it('requires every confirmation and excludes holds, independent changes and read-only platforms',()=>{
  const box=afterAgency('3.0.0'), run=change(box,'push','3.0.0')!
  expect(run.results.find(r=>r.store==='store0009')?.state).toBe('held')
  const moved=box.one('stores','store0005')!
  box.patch('stores',moved.id,{signal:{...moved.signal!,version:'9'}})
  const first=run.results.filter(r=>r.state==='sent')
  for(const [i,r] of first.entries()) {
    const s=box.one('stores',r.store)!
    box.patch('stores',s.id,{signal:{...s.signal!,version:r.to,at:run.at+1000,run:run.id,failed:false,checkout:true,up:true}})
    expect(advance(box,run,run.at+1000).ring).toBe(1)
    box.patch('stores',s.id,{look:{run:'older',at:run.at+1030,version:r.to,checkout:true,up:true}})
    expect(advance(box,run,run.at+1040).ring).toBe(1)
    box.patch('stores',s.id,{look:{run:run.id,at:run.at+1050,version:r.to,checkout:true,up:true}})
    const next=advance(box,run,run.at+1100)
    expect(next.ring).toBe(i===2?2:1)
    expect(next.results.find(x=>x.store===moved.id)?.state).toBe('moved')
  }
  expect(change(box,'stop')?.state).toBe('stopped')
  const back=change(box,'back')!
  expect(back.results).toHaveLength(3)
  expect(back.results.every(r=>r.from==='3.0.0'&&r.to!=='3.0.0')).toBe(true)
})
it('automatically stops only above the agreed share, and cannot send a later ring on failure',()=>{
  const box=afterAgency('3'), run=change(box,'push','3')!, r=run.results[0]!, s=box.one('stores',r.store)!
  box.patch('stores',s.id,{signal:{...s.signal!,at:run.at+1,run:run.id,failed:true}})
  const stop=advance(box,run,run.at+1)
  expect(stop.state).toBe('stopped')
  expect(stop.results.filter(r=>r.ring!==1).every(r=>!r.sent)).toBe(true)
  const waiting=advance(box,{...run,limit:34},run.at+1)
  expect(waiting.state).toBe('running')
  let current=waiting
  for(const ring of [1,2,3]){
    expect(current.ring).toBe(ring)
    for(const job of current.results.filter(x=>x.state==='sent'||x.state==='failed')) {
      const store=box.one('stores',job.store)!
      box.patch('stores',job.store,{look:{run:run.id,at:run.at+ring*100+1,version:job.to,checkout:true,up:true},signal:{...store.signal!,at:run.at+ring*100,run:run.id,failed:false,up:true,checkout:true,version:job.to}})
    }
    current=advance(box,current,run.at+ring*100)
  }
  expect(current.state).toBe('done')
  expect(current.results.every(x=>x.state==='good'||x.state==='held')).toBe(true)
})
it('rejects forged reports, a colleague pushing, or a manager skipping the first group',()=>{
  const box=workspace(), s=box.all('stores')[0]!
  box.put('role',{...draftOf(box,'manager',false),id:'mgr',by:'ann',at:now,order:1})
  box.patch('person','manager',{roles:['mgr']})
  const run=plan(box,{title:'3',id:'release',by:'manager',at:Date.now(),limit:10})!
  expect(judge(box,'bob',{of:'storeRun',was:null,now:{...run,by:'bob'}})).toBe('role')
  expect(judge(box,'manager',{of:'storeRun',was:null,now:run})).toBe(true)
  expect(judge(box,'manager',{of:'storeRun',was:null,now:{...run,ring:3}})).not.toBe(true)
  expect(judge(box,'ann',{of:'stores',was:s,now:{...s,signal:undefined}})).not.toBe(true)
  expect(judge(box,'bob',{of:'stores',was:s,now:pin(s,'Review','bob',now)})).toBe('role')
  expect(sees(box,'manager','stores',s)).toBe(true)
  const undecided={...rowsOf('seed.example',[])[0]!.draft!,at:now,by:'ann',history:[],id:'draft'}
  const connected=connect(undecided,'client-house','manager',now)
  expect(judge(box,'manager',{of:'stores',was:undecided,now:connected})).toBe(true)
  expect(judge(box,'manager',{of:'stores',was:connected,now:connect(connected,'elsewhere','manager',now)})).not.toBe(true)
  box.put('role',{...draftOf(box,'warehouse',false),id:'wh',by:'ann',at:now,order:2})
  box.patch('person','bob',{roles:['wh']})
  expect(sees(box,'bob','stores',s)).toBe(false)
  box.me='bob'
  expect(()=>storesHand(box,{do:'push',version:'4'})).toThrow()
  expect(latest(box)).toBeUndefined()
  box.me='ann'
  expect(storesHand(box,{do:'add',address:'one.example'})).toBeTruthy()
  expect(storesHand(box,{do:'hold',store:s.id,reason:'Review'})).toBe(s.id)
  expect(()=>storesHand(box,{do:'push',version:'4'})).toThrow()
  expect(storesHand(box,{do:'hold',store:s.id,reason:''})).toBe(s.id)
  expect(storesHand(box,{do:'push',version:'4'})).toContain('running')
  expect(storesHand(box,{do:'stop'})).toContain('stopped')
})
it('serves store-specific keys, only aggregate reports, one command and an automatic stop on disk',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'stores-')),keep=sqliteKeep(dir),os=await serve({keep,first:()=>fixture(),who:r=>r.headers.get('x-person')})
  const origin='http://127.0.0.1', send=(path:string,data:unknown,key='',who='ann')=>os.fetch(new Request(origin+path,{method:'POST',headers:{origin,'x-person':who,'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify(data)}),'127.0.0.1')
  try {
    const a=os.box.all('stores')[0]!, b=os.box.all('stores')[1]!, get=(revoke=false,who='ann')=>send('/api/stores/key',{id:a.id,revoke},'',who)
    expect((await get(false,'bob')).status).toBe(403)
    const made=await get()
    expect(made.status).toBe(200)
    const {key}=await made.json()
    expect(typeof key).toBe('string')
    expect((await keep.secrets.get('stores/'+a.id))===key).toBe(false)
    const post=(data:unknown,id=a.id)=>send('/in/stores?id='+id,data,key)
    const at=Date.now(), seen={...a.signal!,at,days:a.signal!.days!.map((d,i)=>({...d,day:new Date(at-(13-i)*DAY).toISOString().slice(0,10)}))}
    expect((await post(seen,b.id)).status).toBe(401)
    expect((await post({...seen,name:'private'})).status).toBe(400)
    expect((await post({...seen,days:seen.days.map(d=>({...d,sku:'same'}))})).status).toBe(400)
    expect((await post('x'.repeat(4100))).status).toBe(413)
    const run=plan(os.box,{by:'ann',id:'release',at:Date.now(),title:'4',limit:10})!
    const push=(by:string)=>send('/api/changes',{changes:[{id:'change'+by,of:'storeRun',item:run.id,was:null,now:{...run,by},by,at:run.at}]},'',by)
    expect((await push('bob')).status).toBe(403)
    expect(latest(os.box)).toBeUndefined()
    expect((await push('ann')).status).toBe(200)
    const health = {at,version:seen.version,up:true,checkout:true}
    expect(await (await post(health)).json()).toMatchObject({run:run.id,to:'4'})
    expect(os.box.one('stores',a.id)?.signal).toEqual(health)
    expect(await (await post(seen)).json()).toEqual({ignored:true})
    expect(await (await post({...seen,at:seen.at-1})).json()).toEqual({ignored:true})
    await new Promise(resolve=>setTimeout(resolve,3))
    expect((await post({...seen,at:Date.now(),run:run.id,failed:true})).status).toBe(200)
    expect(latest(os.box)?.state).toBe('stopped')
    expect((await keep.all()).held.storeRun?.at(-1)?.state).toBe('stopped')
    for(let n=0;n<30;n++) await post(seen)
    expect((await post(seen)).status).toBe(429)
    expect((await get(true)).status).toBe(200)
    expect((await post(seen)).status).toBe(401)
  } finally { await os.close();rmSync(dir,{recursive:true,force:true}) }
})

it('keeps identical SKUs in different houses and reports only the two independent totals',()=>{
  const desk=workspace(2)
  const houses=desk.all('stores').map((store,i)=>{
    const house=new Box(memorySource(),{house:[{...HOUSE,me:'ann',name:store.house!}],person:[person('ann','owner')]})
    house.put('row',{id:'sku',table:'goods',order:1,values:{sku:'SHARED-44',stock:10,price:1000+i},by:'ann',made:now,at:now})
    return house
  })
  const [left,right]=houses
  left!.patch('row','sku',{values:{...left!.one('row','sku')!.values,stock:8}})
  expect(right!.one('row','sku')!.values.stock).toBe(10)
  expect(desk.all('row')).toHaveLength(0)
  expect(JSON.stringify(desk.all('stores'))).not.toContain('SHARED-44')
  expect(totals(desk.all('stores')[0]!)).not.toEqual(totals(desk.all('stores')[1]!))
})

it('cannot promote one of five until the desk checks the exact version and the public checkout',async()=>{
  const box=workspace(5), run=change(box,'push','v3.0.0')!
  expect(run.results.map(r=>r.ring)).toEqual([1,2,3,3,3])
  const first=box.one('stores',run.results[0]!.store)!
  await new Promise(resolve=>setTimeout(resolve,5))
  box.patch('stores',first.id,{signal:{...first.signal!,at:Date.now(),version:run.title,run:run.id,up:true,checkout:true}})
  expect(advance(box,run,Date.now()).ring).toBe(1)
  const reach=async(at:string)=>{
    const health=at.endsWith('version=1')
    if(at.endsWith('checkout')) throw Error('Broken checkout')
    return {at,type:health?'application/json':'text/html',bytes:new TextEncoder().encode(health?JSON.stringify({version:run.title}):'<html/>')}
  }
  await lookRound(box,reach,fn=>fn())
  expect(latest(box)?.state).toBe('stopped')
  expect(latest(box)?.results.filter(r=>r.sent)).toHaveLength(1)
  expect(box.one('stores',first.id)?.look).toMatchObject({version:run.title,up:true,checkout:false})
  const wrong=await inspect(first.address,async at=>({...await reach(at),at:'https://other.example/'}))
  expect(wrong.up).toBe(false)
  expect(wrong.version).toBeUndefined()
  const seen=box.one('stores',first.id)!
  expect(judge(box,'ann',{of:'stores',was:seen,now:{...seen,look:{at:Date.now(),version:run.title,up:true,checkout:true}}})).not.toBe(true)
})
