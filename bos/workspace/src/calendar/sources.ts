// origin: siso build. Resolve each calendar source separately against the reader's view of the workspace.
import { throughAll, toTheEnd, type Bites } from '../base/bites.ts'
import type { Kinds } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import { isOwner } from '../base/line.ts'
import { pageOn } from '../roles/pages.ts'
import { bookingFor, visibleDay } from './access.ts'
import type { Dated } from './dated.ts'
import type { AgendaRules, Day } from './kinds.ts'
import { type Time, dayAfter, dayIn, fromWall, MINUTE, wallOf, zoneOf, timesInBites } from './times.ts'

export type { AgendaRules }
export const defaultRules: AgendaRules = {id:'agenda', off:[], ownLeave:false, teamShifts:false, phone:false, months:3}
export type Health = 'ok'|'off'|'absent'|'error'
export interface Band { id:string; name:string; icon:string; status:Health; days:Dated[] }
export function readBand<T>(off:boolean, read?:()=>T[]|undefined): {status:Health; days:T[]} {
  if (off) return {status:'off',days:[]}
  try {
    const days=read?.()
    return days ? {status:'ok',days} : {status:'absent',days:[]}
  } catch { return {status:'error',days:[]} }
}
export const overlaps = (start:number,end:number,from:number,until:number) => start < until && end > from
const midnight = (date:string,zone:string) => fromWall(wallOf(date),zone)
/** A bare last date includes the whole day. All other end times are exclusive. */
export function dates(first:string,last:string,zone:string) {
  return {start:midnight(first,zone),end:midnight(dayAfter(last),zone),all:true}
}
export function phoneWindow(now:number,months:number,zone:string) {
  const first=dayIn(now,zone).slice(0,7)+'-01', stop=new Date(wallOf(first))
  stop.setUTCMonth(stop.getUTCMonth()+months)
  return {from:midnight(first,zone),until:fromWall(stop.getTime(),zone)}
}
export function schedule(box:Box, from:number, until:number, rules:AgendaRules) {
  return toTheEnd(scheduleInBites(box, from, until, rules))
}
export function* scheduleInBites(box:Box, from:number, until:number, rules:AgendaRules) {
  const vi=box.one('house','house')?.lang==='vi', me=box.one('person',box.me)
  const visits=readBand(false,()=>box.all('visit')), byVisit=new Set<string>()
  for (const [n, visit] of visits.days.entries()) { if (n % 100 === 0) yield; byVisit.add(visit.day) }
  const input=readBand(false,()=>box.all('day'))
  const idFor=(d:Day)=>d.resource?'resources':byVisit.has(d.id)?'visits':d.kind==='task'?'tasks':'days'
  const byKind = new Map<string, Day[]>()
  try {
    for (const [n, day] of input.days.entries()) {
      if (n % 100 === 0) yield
      if (day.start >= until || !visibleDay(day,box)) continue
      const shown=me?bookingFor(day,me,vi):day, id=idFor(shown)
      if (rules.off.includes(id)) continue
      const list=byKind.get(id) ?? []
      list.push(shown)
      byKind.set(id,list)
    }
  } catch { input.status='error' }
  const groups = []
  for (const [id='',name='',icon=''] of [
    ['days',vi?'Sự kiện':'Events','CalendarDays:action'],
    ['tasks',vi?'Việc trên lịch':'Calendar tasks','ListTodo:info'],
    ['visits',vi?'Cuộc hẹn':'Appointments','CalendarCheck:ok'],
    ['resources',vi?'Phòng và thiết bị':'Rooms & equipment','Building2:info'],
  ]) {
    const bad=id==='visits' && visits.status!=='ok' ? visits.status:input.status
    let status: Health = rules.off.includes(id) ? 'off' : bad
    let days: Time[] = []
    if (status==='ok') {
      try { days=yield* timesInBites(byKind.get(id) ?? [],from,until,zoneOf(box)) }
      catch { status='error' }
    }
    groups.push({id,name,icon,status,days})
  }
  return {groups, days:groups.flatMap(g=>g.days).sort((a,b)=>a.start-b.start)}
}
export function sources(box:Box, from:number, until:number, rules:AgendaRules): Band[] {
  return toTheEnd(sourcesInBites(box,from,until,rules))
}
export function* sourcesInBites(box:Box, from:number, until:number, rules:AgendaRules): Bites<Band[]> {
  const zone=zoneOf(box), me=box.me, owner=isOwner(box.one('person',me)), vi=box.one('house','house')?.lang==='vi'
  const name=(who:string)=>box.one('person',who)?.name ?? who
  const first=Number.isFinite(from)?dayIn(from,zone):'', last=Number.isFinite(until)?dayIn(until,zone):'~'
  function source<K extends 'leave'|'duty'|'order'|'row'>(id:string,en:string,vn:string,icon:string,read:(one:Kinds[K])=>Dated[]) {
    const band:Band={id,name:vi?vn:en,icon,status:rules.off.includes(id)?'off':'ok',days:[]}
    const fail = () => { if (band.status==='ok') { band.status='error'; band.days=[] } }
    const take = (one:Kinds[K]) => {
      if (band.status!=='ok') return
      try { for (const day of read(one)) if (overlaps(day.start,day.end,from,until)) band.days.push(day) }
      catch { fail() }
    }
    return {band,take,fail}
  }
  function* collect<K extends 'leave'|'duty'|'order'|'row'>(kind:K, readers:ReturnType<typeof source<K>>[],table?:string): Bites<Band[]> {
    const active=readers.filter(r=>r.band.status==='ok')
    if (active.length) {
      try { yield* throughAll(box,kind,table ? {table} : {},one=>{ for (const reader of active) reader.take(one) }) }
      catch { for (const reader of active) reader.fail() }
    }
    return readers.map(r=>r.band)
  }
  const bands=[
    ...yield* collect('leave',[source<'leave'>('leave','Time off','Nghỉ phép','CalendarDays:info',leave=>{
      if (leave.until<first || leave.from>last) return []
      const mine=leave.who===me||owner
      if (leave.state!=='yes'||(!mine&&rules.ownLeave)) return []
      const label=mine ? (vi?{sick:'Nghỉ ốm',holiday:'Nghỉ phép',other:'Nghỉ khác'}:{sick:'Sick leave',holiday:'Holiday',other:'Leave'})[leave.kind] : vi?'Vắng mặt':'Away'
      const span=dates(leave.from,leave.until,zone)
      if (leave.half) {
        span.all=false
        const noon=fromWall(wallOf(leave.from)+720*MINUTE,zone)
        if(leave.half==='am') span.end=noon
        else span.start=noon
      }
      return [{id:'leave-'+leave.id,...span,title:label+': '+name(leave.who),tone:'neutral',who:[leave.who],...(pageOn(box,'time')?{href:to('time')}:{})}]
    })]),
    ...yield* collect('duty',[source<'duty'>('shifts','Shifts','Ca làm','CalendarClock:ok',({id,told})=>{
      if(!told?.who || !overlaps(told.start,told.end,from,until) || (told.who!==me&&!rules.teamShifts)) return []
      const post=box.one('post',told.post), label=post?.name.trim()??'', prefix=vi?'Ca':'Shift'
      const title=(/^(?:shift|ca)(?:\s|$)/i.test(label)?label:(prefix+' '+label).trim())+(rules.teamShifts?' · '+name(told.who):'')
      return [{id:'duty-'+id,start:told.start,end:told.end,title,who:[told.who],tone:post?.tone??'info',...(pageOn(box,'rota')?{href:to('rota','at',id)}:{})}]
    })]),
    // One pass over the orders, keeping deliveries ahead of quotes for ties.
    ...yield* collect('order',[source<'order'>('deliver','Deliveries','Giao hàng','Truck:info',order=>{
      if(!order.day || order.day<first || order.day>last || order.placed?.pickup || !['confirmed','ready','over'].includes(order.state)) return []
      const span=dates(order.day,order.day,zone)
      if(order.time) {
        span.start=fromWall(Date.parse(order.day+'T'+order.time+'Z'),zone)
        span.end=span.start+MINUTE
        span.all=false
      }
      return [{id:'order-'+order.id,...span,title:(vi?'Giao hàng ':'Delivery ')+order.number,tone:'info',who:[order.whose??order.by],...(pageOn(box,'orders')?{href:to('orders',order.id)}:{})}]
    }),
    source<'order'>('quotes','Quote expiries','Báo giá hết hạn','FileText:warn',order=>{
      const until=order.quote?.until
      if(!until || until<first || until>last || order.quote?.step!=='sent' || order.state==='cancelled') return []
      return [{id:'quote-'+order.id,...dates(until,until,zone),title:(vi?'Hết hạn báo giá ':'Quote expires ')+order.number,tone:'warn',who:[order.whose??order.by],...(pageOn(box,'orders')?{href:to('orders',order.id)}:{})}]
    })]),
  ]
  // Tables keep their own labels and switches. Only text names travel, never a money or calculated cell.
  const tables=readBand(false,()=>box.all('table')?.filter(table=>table.fields.some(f=>f.type==='date')))
  if(tables.status!=='ok') bands.push({id:'tables',name:vi?'Bảng':'Tables',icon:'Table',status:tables.status,days:[]})
  for(const table of tables.days) {
    const view=table.views.find(v=>['calendar','timeline','diary'].includes(v.kind))
    const field=table.fields.find(f=>f.type==='date' && f.id===view?.date) ?? table.fields.find(f=>f.type==='date'&&f.due) ?? (view?table.fields.filter(f=>f.type==='date').at(-1):undefined)
    if(!field) continue
    const text=table.fields.find(f=>f.type==='text'), person=table.fields.find(f=>f.type==='person'), mark=table.fields.find(f=>f.type==='choice')
    bands.push(...yield* collect('row',[source<'row'>('table-'+table.id,table.name,table.name,table.icon,row=>{
      if(row.table!==table.id || row.bin || row.erased) return []
      const raw=row.values[field.id]
      if(typeof raw!=='string' || !/^\d{4}-\d\d-\d\d/.test(raw)) return []
      const day=raw.slice(0,10)
      // Explicit offsets can put a timed value on another local date.
      if (!raw.includes('T') && (day<first || day>last)) return []
      const span=dates(day,day,zone)
      if(raw.includes('T')) {
        span.start=/Z$|[+-]\d\d:\d\d$/.test(raw)?Date.parse(raw):fromWall(Date.parse(raw+'Z'),zone)
        span.end=span.start+MINUTE
        span.all=false
      }
      const title=text&&row.values[text.id], who=person&&row.values[person.id]
      return [{id:'row-'+row.id,...span,title:typeof title==='string'?title:table.name,who:typeof who==='string'?[who]:[],tone:mark?.options?.find(o=>o.id===row.values[mark.id])?.tone??'neutral',href:to('tables',table.id,'row',row.id)}]
    })],table.id))
  }
  return bands
}
