import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Change, type Day, type Person } from '../workspace/src/base/model.ts'
import type { Resource } from '../workspace/src/calendar/kinds.ts'
import { bookingError, fit, gaps, localTime, minutesByHour, newResource, statusNow, validResource } from '../workspace/src/calendar/resources.ts'
import { DAY, HOUR, MINUTE, dayAfter, dayIn, timesOf } from '../workspace/src/calendar/times.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { asSeen, mayWrite } from '../workspace/src/server/sight.ts'

const zone = 'Asia/Bangkok', tomorrow = dayAfter(dayIn(Date.now(),zone)), at = (s:string) => localTime(tomorrow,s,zone)
const room = {...newResource('a'), name:'Studio', code:'S', buffer:15}
const person = (id:string): Person => ({id, name:id.toUpperCase(), access:'member', email:'', role:'', team:''})
const day = (start:string, end:string, by='b'):Day => ({id:newId(), title:'Private meeting', about:'Bring notes', private:true,
  start:at(start), end:at(end), by, people:[by], resource:room.id, attendees:2, tone:'info'})
const first = day('10:00','11:00')
const data = {...bare({zone},{id:'owner'}),person:[{...person('owner'),access:'owner' as const},person('b'),person('c')],resource:[room]}
const box = new Box(memorySource(),{...data,day:[first]})
const change = (now:Day | Resource,was:Day | Resource | null=null,by='b'): Change => ({id:newId(),item:now.id,of:'start' in now?'day':'resource',was,now,by,at:Date.now()})
describe('managed bookings',()=>{
  it('counts actual minutes and pads both ends of every gap in the business zone',()=>{
    const days=[day('09:30','11:15')]
    expect(minutesByHour(room,days,tomorrow,zone).slice(9,12)).toEqual([30,60,15])
    expect(gaps(room,days,tomorrow,zone,at('06:00'),30)).toEqual([{from:at('07:00'),until:at('09:15')},{from:at('11:30'),until:at('22:00')}])
    expect(gaps(room,days,tomorrow,zone,at('09:10'),30)).toEqual([{from:at('11:30'),until:at('22:00')}])
    expect(statusNow(room,days,at('09:00'))).toEqual({inUse:false,until:at('09:30')})
    expect(statusNow(room,days,at('09:30'))).toEqual({inUse:true,until:at('11:15')})
    expect(statusNow(room,days,at('11:15'))).toEqual({inUse:false,until:null})
  })
  it('enforces hours, advance, duration, capacity, active state, grace and valid settings',()=>{
    const now=at('07:05')
    expect(fit(box,day('07:00','09:00'),now)).toBeUndefined()
    expect(fit(box,day('07:00','09:00'),now+1)).toBeDefined()
    for(const d of [day('06:59','08:00'),day('21:00','22:01'),day('11:15','11:15'),day('11:15','19:16'),{...first,attendees:7},{...first,attendees:0},{...first,start:now+61*DAY,end:now+61*DAY+HOUR}])
      expect(fit(box,d,now-DAY)).toBeDefined()
    const allDay=new Box(memorySource(),{...data,resource:[{...room,hours:''}]})
    expect(fit(allDay,day('01:00','02:00'),now-DAY)).toBeUndefined()
    expect(fit(allDay,{...day('23:00','24:00'),end:at('24:00')+MINUTE},now-DAY)).toBeDefined()
    allDay.patch('resource','a',{active:false})
    expect(fit(allDay,first,now)).toBeDefined()
    for(const bad of [{hours:'24:00-25:00'},{hours:'18:00-08:00'},{buffer:121},{buffer:-1},{ahead:366},{maxHours:25},{capacity:0}])
      expect(validResource({...room,...bad})).toBe(false)
    expect(bookingError(box,[change({...room,id:'two',code:' s '})],now)?.status).toBe(409)
  })
  it('hides private details except from the booker and owner and refuses edits by others',()=>{
    const seen=asSeen(box,'c','day',first)
    expect(seen).toMatchObject({title:'Booked',by:'b'})
    expect(seen.about).toBeUndefined()
    for(const who of ['b','owner']) expect(asSeen(box,who,'day',first)).toEqual(first)
    const was={...first,private:false}, move={of:'day' as const,was,now:{...was,start:at('10:15')}}
    expect(mayWrite(box,'c',move)).not.toBe(true)
    expect(mayWrite(box,'owner',move)).toBe(true)
    expect(mayWrite(box,'b',{...move,now:null})).not.toBe(true)
    expect(mayWrite(box,'b',{of:'resource',was:null,now:room})).not.toBe(true)
    const callOff=change({...first,cancelled:{by:'b',reason:'Changed'}},first)
    expect(bookingError(box,[callOff],first.end)?.status).toBe(403)
    const allowed=new Box(memorySource(),{...data,resource:[{...room,allowPastCancel:true}]})
    expect(bookingError(allowed,[callOff],first.end)).toBeUndefined()
  })
  it('gives only one parallel writer the slot, accepts exact spacing and keeps cancellation history',async()=>{
    const path=mkdtempSync(join(tmpdir(),'daily-resource-')),os=await serve({keep:sqliteKeep(path),first:()=>data})
    try {
      const results=await Promise.allSettled([os.write('b',[change(first)]),os.write('c',[change(day('10:00','11:00','c'),null,'c')])])
      expect(results.map(r=>r.status)).toEqual(['fulfilled','rejected'])
      expect(results[1]).toMatchObject({reason:{status:409}})
      expect(os.box.all('day')).toHaveLength(1)
      await expect(os.write('b',[change(day('11:10','12:00'))])).rejects.toMatchObject({status:409,message:expect.stringContaining('Studio booked by B · '+tomorrow+' 10:00–11:00')})
      await os.write('b',[change(day('11:15','12:00'))])
      const cancelled={...first,cancelled:{by:'b',reason:'Changed'}}
      await os.write('b',[change(cancelled,first)])
      expect(os.box.one('day',first.id)?.cancelled).toEqual(cancelled.cancelled)
      expect(timesOf(os.box.all('day'),first.start,first.end,zone)).toHaveLength(0)
      await os.write('b',[change(day('10:00','11:00'))])
      await expect(os.write('b',[change(first,cancelled)])).rejects.toMatchObject({status:409})
    } finally { await os.close();rmSync(path,{recursive:true,force:true}) }
  })
})
