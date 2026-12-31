// origin: siso build. Clock transitions and dense days on the calendar.
import { describe, expect, it } from 'vitest'
import { eventLine } from './event-line.ts'
import { elapsed, instant, minutesIn, opening, swipe } from './day-grid.ts'
import { columns, isLong } from './lay.ts'
import { daysOn } from '../time/hours.ts'

describe('calendar day', () => {
  const day = new Date(2026,11,30).getTime()
  it('opens on the current hour or the first appointment without jumping to yesterday', () => {
    expect(opening(day,instant(day,600),[],9)).toBe(9.875)
    expect(opening(day,day-1,[],9)).toBe(8)
    expect(opening(day,day-1,[{id:'night',start:instant(day,-120),end:instant(day,120)}],9)).toBe(0)
    expect(opening(day,day-1,[{id:'one',start:instant(day,720)}],9)).toBe(11.875)
  })
  it('keeps night shifts timed and gives overlaps separate columns', () => {
    const night = {id:'night',start:instant(day,-120),end:instant(day,120)}
    expect(isLong(night)).toBe(false)
    expect(isLong({...night,all:true})).toBe(true)
    const layout = columns([night,{id:'early',start:day},{id:'free',start:night.end}])
    expect(layout.get('early')?.of).toBe(2)
    expect(layout.get('free')?.of).toBe(1)
  })
  it.each([0,1,14,1000])('places %i simultaneous meetings', count => {
    const layout = columns(Array.from({length:count},(_,i)=>({id:String(i),start:day})))
    expect(new Set([...layout.values()].map(p=>p.at)).size).toBe(count)
  })
  it('preserves elapsed time across missing and repeated hours', () => {
    for (const month of [2,9]) {
      const midnight = new Date(2026,month,month===2?29:25).getTime()
      const span = minutesIn(midnight)
      expect(instant(midnight,span)).toBe(daysOn(midnight,1))
      if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Europe/London')
        expect(span).toBe(month===2 ? 1380 : 1500)
      for (let n=0;n<span;n+=15) expect(elapsed(midnight,instant(midnight,n))).toBe(n)
    }
  })
  it('leaves vertical scrolling and small movements alone', () => {
    expect([swipe(-90,6),swipe(95,-12),swipe(25,0),swipe(-90,100)]).toEqual([1,-1,0,0])
  })
})

describe('a spoken event', () => {
  const now = new Date(2026,11,30,9).getTime(), base = {start:now,end:instant(now,60)}
  it.each(['Lunch with Mai Thursday 1pm','Ăn trưa với Mai thứ năm 13h'])('reads %s without inviting anybody', text => {
    const preview = eventLine(text,base,now)
    expect(preview?.guest).toBe('Mai')
    expect(preview?.start).toBe(new Date(2026,11,31,13).getTime())
    expect(preview?.end).toBe(new Date(2026,11,31,14).getTime())
  })
  it('keeps literal titles, names and overnight ranges', () => {
    expect(eventLine('Lunch with mai',base,now)).toBeUndefined()
    expect(eventLine('"Friday 1pm"',base,now)).toBeUndefined()
    expect(eventLine('Night shift 23:00–02:00',base,now)?.end).toBe(new Date(2026,11,31,2).getTime())
  })
})
