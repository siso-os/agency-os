// origin: siso build. Reuse My Day's bilingual grammar, keeping invitations explicit.
import { readLine } from '../mine/read.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { daysOn } from '../time/hours.ts'
import { MINUTE } from './times.ts'

type Span = {start:number;end:number;all?:boolean}
const on = (day:string, minute:number) => {
  const date = new Date(dayAt(day))
  return date.setHours(0,minute,0,0)
}
export function eventLine(text:string, base:Span, now:number) {
  if (base.all || /^\s*["“]/.test(text)) return
  // “with mai” refers to a person even in lower case. Keep the original spelling.
  const safe = text.normalize('NFC').replace(/((?:with|với|voi)\s+)mai\b/giu,'$1Mai')
  const local = new Date(now), selected = dayKey(base.start)
  const read = readLine(safe,{day:dayKey(now),minute:local.getHours()*60+local.getMinutes()})
  if (!read.title || !read.marks.length || read.marks.some(m=>m.is!=='day' && m.is!=='time')) return
  const day = read.marks.some(m=>m.is==='day') ? read.day ?? selected : selected
  const original = new Date(base.start)
  const start = on(day,read.time ?? original.getHours()*60+original.getMinutes())
  const end = read.until === undefined ? start + base.end - base.start : on(day,read.until)
  if (end-start < 15*MINUTE || end>daysOn(start,1)) return
  const guest = /^(.+?)\s+(?:with|với|voi)\s+([\p{L}\p{M} .'-]+)$/iu.exec(read.title)
  return {title:read.title,start,end, guest:guest?.[2], short:guest?.[1]}
}
