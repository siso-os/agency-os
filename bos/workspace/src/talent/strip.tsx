// origin: siso build. Days in a row, small enough for a hand: what is sure, what is only held, what they said no to. Under each other in weeks, so nothing
// has to be pushed aside.
import type { CSSProperties } from 'react'
import { useHouse } from '../base/box.ts'
import type { Booking, Talent } from '../base/model.ts'
import { dayAfter } from '../base/clock.ts'
import { keeps } from './dates.ts'
import { dayWords, useT } from './say.ts'

export type DayIs = 'sure' | 'hold' | 'off' | 'free'
export const dayIs = (one: Pick<Talent, 'id' | 'off'>, day: string, all: Booking[], now: number): { is: DayIs; booking?: Booking } => {
  const on = all.filter((each) => each.talent === one.id && keeps(each, now) && each.from <= day && day <= each.until), sure = on.find((each) => each.state === 'sure')
  return sure ? { is: 'sure', booking: sure } : one.off?.includes(day) ? { is: 'off' } : on[0] ? { is: 'hold', booking: on[0] } : { is: 'free' }
}
export function Strip({ one, bookings, from, days = 14, today, now, onDay }: { one: Pick<Talent, 'id' | 'off'>; bookings: Booking[]; from: string; days?: number; today: string; now: number; onDay?: (day: string, is: DayIs, booking?: Booking) => void }) {
  const t = useT(), { lang } = useHouse()
  return (
    <ol className="tal-strip" style={{ '--n': Math.min(days, 14) } as CSSProperties}>{Array.from({ length: days }, (_, n) => {
      const day = dayAfter(from, n), { is, booking } = dayIs(one, day, bookings, now), says = `${dayWords(day, lang)}: ${booking ? `${booking.state === 'sure' ? t.sure : t.holdDays}, ${booking.title || booking.client}` : is === 'off' ? t.offDay : t.free}`, inside = <><small>{dayWords(day, lang, { weekday: 'narrow' })}</small><b>{Number(day.slice(8))}</b></>
      return <li key={day} data-is={is} data-today={day === today || undefined} data-past={day < today || undefined} title={says}>{onDay && day >= today ? <button type="button" aria-label={says} aria-pressed={is === 'off'} onClick={() => onDay(day, is, booking)}>{inside}</button> : <span aria-label={says}>{inside}</span>}</li>
    })}</ol>
  )
}
