// The desk calls the public origin itself. Reach checks DNS, every redirect and the unpacked response size.
import type { Reach } from '../server/reach.ts'
import type { Box } from '../base/box.ts'
import type { Look } from './kinds.ts'
import { advance, latest, version } from './updates.ts'
import { same } from '../base/merge.ts'
import { isOn } from '../own/block.ts'

export async function inspect(address:string, reach:Reach):Promise<Look> {
  const origin='https://'+address
  const read=async(path:string, type:string, allowed=[path])=>{
    const page=await reach(origin+path, type==='json'?1024:2_000_000)
    const url=new URL(page.at)
    if(url.origin!==origin || !allowed.includes(url.pathname+url.search) || !page.type.includes(type) || !page.bytes.length) throw Error('Unexpected page')
    return new TextDecoder().decode(page.bytes)
  }
  const result:Look={at:Date.now(),up:false,checkout:false}
  try {
    const health=JSON.parse(await read('/health?version=1','json'))
    if(version(health.version)) result.version=health.version
  } catch { /* a missing version cannot confirm a release */ }
  try { result.up=!!await read('/s/','html') } catch { /* unavailable */ }
  // An empty basket takes the buyer to the cart. Never put an order through to check a page.
  try { result.checkout=!!await read('/s/checkout','html',['/s/checkout','/s/cart']) } catch { /* unavailable */ }
  return result
}
type Turn=<T>(run:()=>Promise<T>)=>Promise<T>
export async function lookRound(box:Box,reach:Reach,inTurn:Turn,signal?:AbortSignal) {
  const on=()=>isOn(box.one('house','house')!,'stores')
  if(!on()) return 0
  // Expire assignments on the desk's clock, even when no store sends a report or is due a probe.
  if (latest(box)?.state==='running') await inTurn(async()=>{
    const run=latest(box)
    if (!on() || run?.state!=='running') return
    const next=advance(box,run,Date.now())
    if (!same(run,next)) { box.put('storeRun',next); await box.settled() }
  })
  const last=latest(box), arriving=new Set(last?.state==='running'?last.results.filter(r=>r.state==='sent').map(r=>r.store):[])
  const due=box.all('stores').filter(s=>s.house && s.signal && (!s.look || s.look.at<Date.now()-300000 ||
    (arriving.has(s.id) && s.signal.run===last?.id && s.look.run!==last?.id)))
    .sort((a,b)=>Number(arriving.has(b.id))-Number(arriving.has(a.id)) || (a.look?.at??0)-(b.look?.at??0))
  let n=0
  for(const store of due.slice(0,20)){
    if(signal?.aborted || !on()) break
    const look=await inspect(store.address,reach)
    // Bind to the run already reported before the request. Clock skew or a new heartbeat cannot confirm another release.
    const assigned=last?.results.find(r=>r.store===store.id)
    if(last && assigned?.sent && store.signal?.run===last.id && store.signal.version===assigned.to) look.run=last.id
    await inTurn(async()=>{
      const s=box.one('stores',store.id), run=latest(box)
      if(!on() || !s || s.address!==store.address || (s.look && s.look.at>=look.at)) return
      box.together(()=>{
        box.patch('stores',s.id,{look})
        if(run?.state==='running'){
          const next=advance(box,run,Date.now())
          if(!same(run,next)) box.put('storeRun',next)
        }
      })
      await box.settled()
      n++
    })
  }
  return n
}
