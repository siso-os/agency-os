// origin: siso build. What an agent does with the shops of our clients: the tool `stores`.
import type { Box } from '../base/box.ts'
import { theirs } from '../base/theirs.ts'
import { isOn } from '../own/block.ts'
import { Wrong } from '../hands/names.ts'
import { make, rowsOf, textOk } from './import.ts'
import { change, issue, latest, mayPush, pin } from './updates.ts'
export function storesHand(box:Box, given:Record<string,unknown>) {
  if(!isOn(box.one('house','house')!,'stores')) throw new Wrong('Stores is off.')
  const action=given.do, id=String(given.store??'').replace(/^stores\//,'')
  if(!action || action==='list') {
    const n=Math.max(0,Number(given.from)||0), last=latest(box), results=new Map(last?.results.map(r=>[r.store,r]))
    return [last?last.title+' '+last.state:'Stores', ...box.all('stores').slice(n,n+50).map(s=>[s.id,theirs(s.title),s.address,s.signal?.version??'draft',issue(s,results.get(s.id),Date.now())??''].join(' '))].join('\n')
  }
  if(action==='add') {
    const draft=rowsOf(String(given.address??''),box.all('stores'))[0]?.draft
    if(!draft) throw new Wrong('Invalid or duplicate address.')
    const made=make(box,{...draft,...(given.name?{title:String(given.name),client:String(given.name)}:{})})
    if(made) return made.id
  }
  if(!mayPush(box,box.one('person',box.me))) throw new Wrong('Only the owner or store manager can change versions.')
  if(action==='hold') {
    const s=box.one('stores',id)
    const reason=String(given.reason??'')
    if(s?.signal && (!reason || textOk(reason))) return box.put('stores',pin(s,reason,box.me,Date.now())).id
  }
  if(action==='push' || action==='urgent' || action==='stop') {
    const run=change(box,action,String(given.version??''))
    if(run) return run.id+' '+run.state
  }
  throw new Wrong('Say which store or version, as the list has it.')
}
