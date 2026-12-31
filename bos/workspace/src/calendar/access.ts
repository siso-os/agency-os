// origin: siso build. Earlier private invitations keep their original audience. New private entries belong to their author and owners.
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Person } from '../base/model.ts'
import { openDay } from '../base/seen.ts'
import type { Day } from './kinds.ts'

export const detailsFor = (day:Day, me:Person) => day.kind || day.resource
  ? !day.private || day.by===me.id || isOwner(me)
  : openDay(day,me.id)
export function visibleDay(d:Day, box:Box) {
  const me=box.one('person',box.me)
  return !!d.resource || (!!me && detailsFor(d,me))
}
export function bookingFor(d:Day, me:Person, vi:boolean):Day {
  if(!d.resource || detailsFor(d,me)) return d
  const {id,start,end,by,resource,cancelled}=d
  return {id,start,end,by,resource,title:vi?'Đã đặt':'Booked',tone:'neutral',private:true,people:[by],
    ...(cancelled ? {cancelled:{by:cancelled.by,reason:''}}:{})}
}
