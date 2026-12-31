// origin: siso build. The reporter gets only its own next instruction, never the agency book.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newKey } from '../doors/keys.ts'
import { isOn } from '../own/block.ts'
import { limits } from '../server/limits.ts'
import type { Keep } from '../server/sql.ts'
import { advance, DAY, latest, mayPush, version } from './updates.ts'
import type { Signal, Store } from './kinds.ts'

const digest = async (key:string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)))))
const reply = (data:object,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}})
const denied = (status:number)=>reply({ok:false},status)
const number = (v:number)=>Number.isSafeInteger(v) && v>=0 && v<=1e13
export function signal(v:Signal,now:number) {
  if(!v || typeof v!=='object' || Object.keys(v).some(k=>!['at','version','up','checkout','currency','days','run','failed','open','target'].includes(k))) return false
  if((v.open!==undefined || v.target!==undefined) && (!Number.isSafeInteger(v.open) || (v.open??0)<1 || !version(v.target))) return false
  if(!number(v.at) || v.at>now || !version(v.version) || typeof v.up!=='boolean' || typeof v.checkout!=='boolean' ||
    (v.run!==undefined && !version(v.run)) || (v.failed!==undefined && typeof v.failed!=='boolean')) return false
  if(v.currency===undefined && v.days===undefined) return true
  if(typeof v.currency!=='string' || !/^[A-Z]{3}$/.test(v.currency)) return false
  return Array.isArray(v.days) && v.days.length===14 && v.days.every((d,i)=>d && Object.keys(d).length===3 &&
    number(d.orders) && number(d.sales) && d.day===new Date(v.at-(13-i)*DAY).toISOString().slice(0,10))
}
type Turn=<T>(run:()=>Promise<T>)=>Promise<T>
export function storeDoor(box:Box,keep:Keep,inTurn:Turn,body:(req:Request,max:number)=>Promise<Uint8Array|null>) {
  const meter=limits(keep,'stores'), slow=meter.slowed('reports',30,60000), misses=meter.slowed('bad',60,60000)
  const on=()=>isOn(box.one('house','house')!,'stores')
  const slot=(id:string)=>'stores/'+id
  return {
    key: (who:string, id:unknown, revoke:unknown)=>inTurn(async()=>{
      if(!on() || !mayPush(box,box.one('person',who))) return denied(403)
      if(typeof id!=='string' || !box.one('stores',id)) return denied(404)
      if(revoke===true) { await keep.secrets.take(slot(id)); return reply({revoked:true}) }
      const key=newKey()
      await keep.secrets.put(slot(id),await digest(key))
      return reply({key})
    }),
    async report(request:Request,from:string) {
      if(request.method!=='POST') return denied(405)
      if(!on()) return denied(404)
      const id=new URL(request.url).searchParams.get('id')??'', key=/^Bearer ([\w-]{24})$/.exec(request.headers.get('authorization')??'')?.[1]
      await meter.ready()
      const hash=key && await digest(key)
      if(!hash || !box.one('stores',id) || await keep.secrets.get(slot(id))!==hash) return denied(misses(from)?429:401)
      if(slow(id)) return denied(429)
      const bytes=await body(request,4096)
      if(!bytes) return denied(413)
      let seen:Signal
      try { seen=JSON.parse(new TextDecoder().decode(bytes)) } catch { return denied(400) }
      const at=Date.now()
      if(!signal(seen,at)) return denied(400)
      return inTurn(async()=>{
        if(!on() || await keep.secrets.get(slot(id))!==hash) return denied(401)
        const s=box.one('stores',id)!
        if(seen.at <= (s.signal?.at??0) || seen.at < Date.now()-DAY) return reply({ignored:true})
        const last=latest(box)
        let run=last
        box.together(()=>{
          const assigned=last && seen.run===last.id && last.results.some(r=>r.store===s.id && r.sent && r.to===seen.version)
          const history:Store['history']=s.signal?.version===seen.version ? s.history : [...s.history,{what:'version',by:assigned ? last.by : 'server',at,detail:seen.version}]
          box.patch('stores',id,{signal:seen,history:history.slice(-200)})
          if(last?.state==='running') {
            run=advance(box,last,at)
            if(!same(run,last)) box.put('storeRun',run)
          }
        })
        if((await box.settled()).state!=='saved') return denied(503)
        const job=run?.state==='running' && run.results.find(r=>r.store===id && r.state==='sent')
        return reply(job && seen.up && seen.checkout && !seen.open && !s.hold && job.from===seen.version ? {run:run!.id,from:job.from,to:job.to} : {ok:true})
      })
    },
  }
}
