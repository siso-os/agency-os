// origin: siso build. Look for a free stretch on the clock where the business is, then take it or move an existing booking.
import { useState } from 'react'
import { ArrowLeft, Car, Building2, Lock, Pencil, Plus, Wrench } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Button, DateBox, Dialog, DialogContent, DialogTitle, Select, Switch, TimeBox } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId } from '../base/model.ts'
import { to, words } from '../base/words.ts'
import { dayIn, MINUTE } from './clock.ts'
import { resourceKinds, type Day, type Resource } from './kinds.ts'
import { bookingFor } from './access.ts'
import { fit, gaps, hm, localTime, minutesByHour, newResource, statusNow, validResource } from './resources.ts'
import './reserve.css'

const useT = words({
  resources:'Rooms & equipment', back:'Calendar', add:'Add resource', book:'Book', booked:'Booked', save:'Save', manage:'Edit resource',
  today:'Bookings today', now:'In use now', upcoming:'My upcoming', on:'Day', length:'Minimum gap', minutes:'min', heat:'Minutes booked per hour',
  room:'Room', vehicle:'Vehicle', tool:'Tool', other:'Other', code:'Code', name:'Name', kind:'Type', capacity:'Capacity', location:'Location',
  description:'Description', active:'Active', off:'Unavailable', hours:'Hours (blank for 24 hours)', buffer:'Minutes between bookings', ahead:'Days ahead', maxHours:'Maximum hours', past:'Allow cancelling past bookings',
  title:'Title', start:'Start', end:'End', note:'Notes', attendees:'People', private:'Keep title and notes private', change:'Booking details', why:'Reason for cancelling', cancel:'Cancel booking', confirm:'Confirm cancellation', restore:'Restore booking', cancelled:'Cancelled',
  free:'Free', until:'Free until', inUse:'In use until', none:'No gap this long', list:'Bookings', empty:'No bookings on this day', duplicate:'Choose a different code.', addFirst:'Add a room, vehicle or tool to start taking bookings.',
},{
  resources:'Phòng và thiết bị', back:'Lịch', add:'Thêm tài nguyên', book:'Đặt lịch', booked:'Đã đặt', save:'Lưu', manage:'Sửa tài nguyên',
  today:'Lượt đặt hôm nay', now:'Đang sử dụng', upcoming:'Lịch sắp tới của tôi', on:'Ngày', length:'Giờ trống tối thiểu', minutes:'phút', heat:'Số phút đã đặt mỗi giờ',
  room:'Phòng', vehicle:'Xe', tool:'Dụng cụ', other:'Khác', code:'Mã', name:'Tên', kind:'Loại', capacity:'Sức chứa', location:'Vị trí',
  description:'Mô tả', active:'Hoạt động', off:'Không khả dụng', hours:'Giờ mở cửa (để trống nếu cả ngày)', buffer:'Số phút giữa hai lượt đặt', ahead:'Số ngày đặt trước', maxHours:'Số giờ tối đa', past:'Cho phép huỷ lịch đã qua',
  title:'Tiêu đề', start:'Bắt đầu', end:'Kết thúc', note:'Ghi chú', attendees:'Số người', private:'Giữ riêng tiêu đề và ghi chú', change:'Thông tin đặt lịch', why:'Lý do huỷ', cancel:'Huỷ đặt lịch', confirm:'Xác nhận huỷ', restore:'Khôi phục lịch', cancelled:'Đã huỷ',
  free:'Đang trống', until:'Trống đến', inUse:'Đang dùng đến', none:'Không đủ thời gian trống', list:'Lịch đặt', empty:'Chưa có lịch đặt ngày này', duplicate:'Chọn mã khác.', addFirst:'Thêm phòng, xe hoặc dụng cụ để bắt đầu nhận lịch.',
})
const icons = {room:Building2, vehicle:Car, tool:Wrench, other:Building2}
const fields = ['name','code','location','description','hours'] as const
function Manage({ initial, close }: { initial: Resource; close: () => void }) {
  const box=useBox(), t=useT(), [r,set]=useState(initial), taken=useAll('resource').some(other => other.id !== r.id && other.code.trim().toUpperCase()===r.code.trim().toUpperCase())
  return <form className="ws-reserve-edit" onSubmit={e=>{e.preventDefault(); if(validResource(r) && !taken){box.put('resource',r);close()}}}>
    <DialogTitle>{box.one('resource',r.id)?t.manage:t.add}</DialogTitle>
    {fields.map(k=><label key={k}>{t[k]}<input className="ws-box" value={r[k]??''} onChange={e=>set({...r,[k]:e.target.value})}/></label>)}
    <label>{t.kind}<Select className="ws-box" value={r.kind} onChange={e=>set({...r,kind:e.target.value as Resource['kind']})}>{resourceKinds.map(k=><option key={k} value={k}>{t[k]}</option>)}</Select></label>
    {(['capacity','buffer','ahead','maxHours'] as const).map(k=><label key={k}>{t[k]}<input className="ws-box" type="number" min={k==='buffer'?0:1} max={{capacity:undefined,buffer:120,ahead:365,maxHours:24}[k]} value={r[k]} onChange={e=>set({...r,[k]:Number(e.target.value)})}/></label>)}
    <Switch checked={r.active} label={t.active} onCheckedChange={active=>set({...r,active})}/>
    <Switch checked={!!r.allowPastCancel} label={t.past} onCheckedChange={allowPastCancel=>set({...r,allowPastCancel})}/>
    {taken?<p role="alert">{t.duplicate}</p>:null}
    <Button type="submit" disabled={!validResource(r)||taken}>{t.save}</Button>
  </form>
}
function Booking({ initial, close }: { initial: Day; close: () => void }) {
  const t=useT(), box=useBox(), me=useMe(), {zone,lang}=useHouse(), [d,set]=useState(initial), [reason,ask]=useState<string>()
  const now=useNow(60_000), stored=box.one('day',d.id), r=box.one('resource',d.resource)!, date=dayIn(d.start,zone)
  const editable=me.id===d.by||isOwner(me), ended=initial.end<=now, issue=fit(box,d,now)
  const save=(day:Day)=>{box.put('day',day);close()}
  const from=hm(d.start,zone), end=hm(d.end,zone)
  const move=(day:string,start:string,until:string)=>{if(day&&start&&until)set({...d,start:localTime(day,start,zone),end:localTime(day,until==='00:00'?'24:00':until,zone)})}
  return <form className="ws-reserve-edit" onSubmit={e=>{e.preventDefault(); if(reason!==undefined)save({...initial,cancelled:{by:me.id,reason}});else if(!issue&&editable&&!ended&&d.title.trim()){const {cancelled:_,...now}=d;save(now)}}}>
    <DialogTitle>{stored?t.change:t.book} · {r.name}</DialogTitle>
    <p>{box.one('person',d.by)?.name} · {zone} · {r.hours||'24h'} · {t.buffer} {r.buffer}</p>
    {reason!==undefined?<><label>{t.why}<input autoFocus className="ws-box" value={reason} onChange={e=>ask(e.target.value)}/></label><Button type="submit">{t.confirm}</Button></>:<>
      <fieldset disabled={!editable||!!d.cancelled||ended}>
        <label>{t.title}<input autoFocus className="ws-box" required value={d.title} onChange={e=>set({...d,title:e.target.value})}/></label>
        <label>{t.on}<DateBox className="ws-box" value={date} onChange={e=>move(e.target.value,from,end)}/></label>
        <label>{t.start}<TimeBox className="ws-box" value={from} onChange={e=>move(date,e.target.value,end)}/></label>
        <label>{t.end}<TimeBox className="ws-box" value={end} onChange={e=>move(date,from,e.target.value)}/></label>
        {d.attendees?<label>{t.attendees}<input className="ws-box" type="number" min={1} max={r.capacity} value={d.attendees} onChange={e=>set({...d,attendees:Math.max(1,Number(e.target.value))})}/></label>:null}
        {editable||d.about?<label>{t.note}<input className="ws-box" value={d.about??''} onChange={e=>set({...d,about:e.target.value})}/></label>:null}
        {editable?<Switch label={t.private} checked={!!d.private} onCheckedChange={value=>set({...d,private:value})}/>:null}
      </fieldset>
      {d.cancelled?<p>{t.cancelled} · {box.one('person',d.cancelled.by)?.name} · {d.cancelled.reason}</p>:null}
      {editable&&!ended&&issue?<p role="alert">{issue.words[lang==='vi'?1:0]}</p>:null}
      <footer>{stored&&editable&&!d.cancelled&&(!ended||r.allowPastCancel)?<button type="button" className="ws-quiet" data-danger="" onClick={()=>ask('')}>{t.cancel}</button>:null}
      {editable&&!ended?<Button disabled={!!issue||!d.title.trim()} type="submit">{d.cancelled?t.restore:t.save}</Button>:null}</footer>
    </>}
  </form>
}

export function Resources({ selected }: { selected?:Day }) {
  const box=useBox(), me=useMe(), {zone,lang}=useHouse(), t=useT(), now=useNow(60_000), today=dayIn(now,zone)
  const rooms=useAll('resource'), days=useAll('day').filter(d=>d.resource).map(d=>bookingFor(d,me,lang==='vi')).sort((a,b)=>a.start-b.start), live=days.filter(d=>!d.cancelled)
  const [day,pick]=useState(selected?dayIn(selected.start,zone):today), [minutes,setMinutes]=useState(30), [edit,open]=useState<Day|Resource|undefined>(selected && bookingFor(selected,me,lang==='vi'))
  const on=days.filter(d=>dayIn(d.start,zone)===day), active=rooms.filter(r=>r.active)
  const list=rooms.filter(r=>r.active||isOwner(me)||on.some(d=>d.resource===r.id)).map(r=>({r, status:statusNow(r,live,now), free:gaps(r,live,day,zone,now,minutes)}))
  const book=(r:Resource,start:number)=>open({id:newId(),title:'',by:me.id,people:[me.id],tone:'info',start,end:start+minutes*MINUTE,attendees:1,resource:r.id})
  const first=list.find(x=>x.free.length), when=(at:number)=>dayIn(at,zone)===today?hm(at,zone):dayIn(at,zone)+' '+hm(at,zone)
  return <div className="ws-sheet ws-reserve">
    <a className="ws-quiet ws-event-back" href={to('calendar')}><ArrowLeft/>{t.back}</a>
    <header className="ws-head"><h1>{t.resources}</h1>{isOwner(me)?<button className="ws-quiet" onClick={()=>open(newResource(newId()))}><Plus/>{t.add}</button>:null}</header>
    {rooms.length?<><dl>{[[active.length,t.resources],[live.filter(d=>dayIn(d.start,zone)===today).length,t.today],[list.filter(x=>x.status.inUse).length,t.now],[live.filter(d=>d.by===me.id&&d.start>=now).length,t.upcoming]].map(([n,label])=><div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
    <div className="ws-reserve-tools"><label>{t.on}<DateBox className="ws-box" value={day} onChange={e=>e.target.value&&pick(e.target.value)}/></label>
      <label>{t.length}<Select className="ws-box" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{[5,15,30,45,60,90,120,180,240].map(n=><option key={n} value={n}>{n} {t.minutes}</option>)}</Select></label>
      <Button disabled={!first} onClick={()=>first&&book(first.r,first.free[0]!.from)}>{t.book}</Button><small>{zone}</small>
    </div>
    <div className="ws-reserve-grid"><table><thead><tr><th>{t.heat}</th>{Array.from({length:24},(_,h)=><th key={h}>{h}</th>)}</tr></thead><tbody>
      {list.map(({r})=><tr key={r.id}><th>{r.name}</th>{minutesByHour(r,on,day,zone).map((n,h)=><td key={h} style={{backgroundColor:`color-mix(in oklab, var(--sys-action) ${n}%, var(--sys-surface-sunken))`}}>{n||''}</td>)}</tr>)}
    </tbody></table></div>
    {list.map(({r,status,free})=>{const Icon=icons[r.kind];return <article key={r.id}>
      <div><strong><Icon size={18}/>{r.name}</strong><small>{[r.location,r.description,t.capacity+' '+r.capacity,r.buffer?t.buffer+' '+r.buffer:''].filter(Boolean).join(' · ')}</small></div>
      <span data-busy={status.inUse||undefined}>{!r.active?t.off:status.until?(status.inUse?t.inUse:t.until)+' '+when(status.until):t.free}</span>
      <div className="ws-reserve-gaps">{free.length?free.map(g=><button key={g.from} className="ws-pill" onClick={()=>book(r,g.from)}>{hm(g.from,zone)}–{hm(g.until,zone)}</button>):<small>{r.active?t.none:t.off}</small>}</div>
      {isOwner(me)?<button className="ws-quiet" aria-label={t.manage+' '+r.name} onClick={()=>open(r)}><Pencil/></button>:null}
    </article>})}
    <h2>{t.list}</h2>
    {on.length?on.map(d=><button key={d.id} className="ws-reserve-row" onClick={()=>open(d)}>
      <time>{hm(d.start,zone)}–{hm(d.end,zone)}</time><strong>{d.private?<Lock size={14}/>:null}{d.title}</strong>
      <span>{box.one('resource',d.resource)?.name}</span><span>{box.one('person',d.by)?.name}{d.cancelled?' · '+t.cancelled:''}</span>
    </button>):<p>{t.empty}</p>}</>:<p>{t.addFirst}</p>}
    <Dialog open={!!edit} onOpenChange={on=>{if(!on)open(undefined)}}><DialogContent className="ws-event">{edit?('start' in edit?<Booking initial={edit} close={()=>open(undefined)}/>:<Manage initial={edit} close={()=>open(undefined)}/>):null}</DialogContent></Dialog>
  </div>
}
