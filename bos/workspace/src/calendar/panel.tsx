// origin: siso build. The person looking at the calendar can tell an empty source from one that failed.
import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import { DateBox, Dialog, DialogContent, DialogTitle, Switch } from '@siso-blocks/bos/ui'
import { useBox, useMe, useOne } from '../base/box.ts'
import type { Feed } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { newKey } from '../doors/keys.ts'
import { useCopied } from '../doors/use-window.ts'
import type { AgendaRules, Health } from './sources.ts'

const useT=words({
  sources:'Calendar sources',off:'Switched off',absent:'Not installed',error:'Could not load',external:'External calendar',waiting:'Waiting for first sync',
  ownLeave:'Hide colleagues’ time off',teamShifts:'Show team shifts',phone:'Allow combined calendar subscriptions',months:'Months to include',mine:'Create my phone subscription',copy:'Copy address',copied:'Copied',download:'Download calendar',warn:'Anyone with this address can see your combined calendar. Turn it off to revoke the address.',
  today:'Today',week:'Next 7 days',search:'Search this calendar',date:'Go to date',close:'Done',team:'For everyone',missing:'Ask an owner to enable phone subscriptions.',server:'Phone subscriptions require a workspace server.',
},{
  sources:'Nguồn lịch',off:'Đã tắt',absent:'Chưa cài đặt',error:'Không tải được',external:'Lịch bên ngoài',waiting:'Đang chờ đồng bộ lần đầu',
  ownLeave:'Mỗi người chỉ thấy ngày nghỉ của mình',teamShifts:'Hiện ca làm của nhóm',phone:'Cho phép đăng ký lịch chung',months:'Số tháng hiển thị',mine:'Tạo liên kết lịch cho điện thoại',copy:'Sao chép địa chỉ',copied:'Đã sao chép',download:'Tải lịch xuống',warn:'Ai có địa chỉ này cũng xem được lịch chung của bạn. Tắt để thu hồi địa chỉ.',
  today:'Hôm nay',week:'7 ngày tới',search:'Tìm trong lịch',date:'Đến ngày',close:'Xong',team:'Cho mọi người',missing:'Nhờ chủ bật đăng ký lịch trên điện thoại.',server:'Đăng ký lịch điện thoại cần máy chủ.',
})
interface Source {id:string;name:string;status:Health;days:unknown[]}
export function Panel({bands,rules,today,week,query,search,date,jump,compact}:{
  compact?:boolean
  bands:Source[];rules:AgendaRules;today:number;week:number;query:string;search:(value:string)=>void;date:string;jump:(date:string)=>void
}) {
  const box=useBox(),me=useMe(),owner=isOwner(me),t=useT(), [open,setOpen]=useState(false)
  const feed:Feed=useOne('feed',me.id)??{id:me.id,from:[]}, key=feed.subscription, [did,copy]=useCopied(key?new URL('/api/cal/ics/'+key,location.href).href:'')
  const update=(part:Partial<AgendaRules>)=>box.put('agenda',{...rules,...part})
  const bad=bands.flatMap(b=>b.status==='ok'?[]:[b.name+' · '+t[b.status]])
  for(const [n,one] of feed.from.entries()){
    const went=feed.went?.[one.id]
    if(!went||went.wrong)bad.push((one.name||t.external+' '+(n+1))+' · '+(went?t.error:t.waiting))
  }
  return <div className="ws-cal-sources">
    <div>{!compact && <><span>{t.today} <b>{today}</b></span><span>{t.week} <b>{week}</b></span></>}
      {query?<button className="ws-quiet" onClick={()=>search('')}>{query} ×</button>:null}
      <button className="ws-quiet" onClick={()=>setOpen(true)}><Settings2/>{t.sources}</button>
    </div>
    {bad.length?<p role="status">{bad.join(' • ')}</p>:null}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="ws-event">
      <div className="ws-cal-settings">
        <DialogTitle>{t.sources}</DialogTitle>
        <div><input className="ws-box" type="search" placeholder={t.search} aria-label={t.search} value={query} onChange={e=>search(e.target.value)}/>
        <DateBox className="ws-box" aria-label={t.date} value={date} onChange={e=>e.target.value&&jump(e.target.value)}/></div>
        {owner?<h3>{t.team}</h3>:null}
        <section>{bands.map(b=><div key={b.id}>
          {owner?<Switch checked={!rules.off.includes(b.id)} label={b.name} onCheckedChange={on=>update({off:on?rules.off.filter(id=>id!==b.id):[...rules.off,b.id]})}/>:b.name}
          <small>{b.status==='ok'?b.days.length:t[b.status]}</small>
        </div>)}</section>
        {owner?<><Switch checked={rules.ownLeave} label={t.ownLeave} onCheckedChange={ownLeave=>update({ownLeave})}/>
          <Switch checked={rules.teamShifts} label={t.teamShifts} onCheckedChange={teamShifts=>update({teamShifts})}/>
          {box.source.rules?<Switch checked={rules.phone} label={t.phone} onCheckedChange={phone=>update({phone})}/>:null}
          {rules.phone?<label>{t.months} <input className="ws-box" type="number" min={1} max={12} value={rules.months} onChange={e=>{const months=Number(e.target.value); if(Number.isInteger(months)&&months>=1&&months<=12)update({months})}}/></label>:null}
        </>:null}
        {!box.source.rules?<p>{t.server}</p>:rules.phone?<><a href="/api/cal/ics" download="calendar.ics">{t.download}</a>
          <Switch checked={!!key} label={t.mine} onCheckedChange={on=>box.put('feed',{...feed,subscription:on?newKey():undefined})}/>
          {key?<><p>{t.warn}</p><button className="ws-quiet" onClick={copy}>{did?t.copied:t.copy}</button></>:null}
        </>:!owner?<p>{t.missing}</p>:null}
        <button className="ws-quiet" onClick={()=>setOpen(false)}>{t.close}</button>
      </div>
    </DialogContent></Dialog>
  </div>
}
