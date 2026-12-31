// uihub: siso:bos-calendar-day
// origin: siso build. The same hours as Week with a date strip and folded untimed work.
import { useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { words } from '../base/words.ts'
import { DateStrip, useDaySwipe } from './agenda.tsx'
import { Item, onDay } from './days.tsx'
import { opening } from './day-grid.ts'
import { Hours, type Column } from './hours.tsx'
import { isLong } from './lay.ts'
import './phone-day.css'

const useT = words({all:'All day', empty:'No timed events'}, {all:'Cả ngày', empty:'Không có sự kiện theo giờ'})
export function PhoneDay({column, work, onAt, onMove, onAdd, status}: {
  column: Column; work: {from:number; until:number}; onAt:(day:number)=>void
  onMove:(id:string,start:number,end:number)=>void; onAdd:(start:number,end:number)=>void
  status?: React.ReactNode
}) {
  const t = useT(), now = useNow(60_000), {day,items} = column
  const some = onDay(items, day), all = some.filter(isLong), timed = some.filter(item => !isLong(item))
  const [opens] = useState(() => opening(day, now, timed, work.from))
  const [over, setOver] = useState<number>()
  const gesture = useDaySwipe(day,onAt)
  return <div className="ws-phone-day" data-verify-calendar-day="" {...gesture}>
    <DateStrip at={day} items={items} onAt={onAt} over={over}/>
    {all.length > 0 && <details><summary>{t.all} ({all.length})</summary>
      <div>{all.map(item => <Item key={item.id} item={item}/>)}</div></details>}
    {status || (!timed.length && <p role="status">{t.empty}</p>)}
    <Hours bare columns={[{...column,items:timed}]} tall={88} opens={opens} work={work}
      onMove={(id,start,end)=>onMove(id,start,end)} onAdd={(start,end)=>onAdd(start,end)} onOverDay={setOver}/>
  </div>
}
