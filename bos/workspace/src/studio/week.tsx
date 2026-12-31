// origin: siso build. The week as seven days beside each other: what is due with its still, and the days with nothing, where a new piece is one press away.
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import type { Clip } from '../base/model.ts'
import { to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { mondayOfIso, shiftDayIso, weekPlan } from './engine.ts'
import { Still } from './screen.tsx'
import { Stands } from './wall.tsx'
import { useT } from './words.ts'

const said = (day: string, how: Intl.DateTimeFormatOptions) => dateFormat(intlLocale(getLocale()), how).format(new Date(`${day}T12:00:00`))
export function Week({ clips, today, me, onDay }: { clips: Clip[]; today: string; me: string; onDay: (day: string) => void }) {
  const t = useT(), [from, setFrom] = useState(mondayOfIso(today)), days = weekPlan(clips, from), free = days.filter((one) => one.gap && one.day >= today).length
  return (
    <div className="ws-st-page">
      <div className="ws-st-weekhead">
        <p className="ws-st-say">{free ? fill(free === 1 ? t.free1 : t.freeN, { n: free }) : t.free0}</p>
        <span><button type="button" className="ws-quiet" aria-label={t.weekBack} onClick={() => setFrom(shiftDayIso(from, -7))}><ChevronLeft size={16} aria-hidden="true" /></button>{said(from, { day: 'numeric', month: 'short' })} – {said(shiftDayIso(from, 6), { day: 'numeric', month: 'short' })}<button type="button" className="ws-quiet" aria-label={t.weekOn} onClick={() => setFrom(shiftDayIso(from, 7))}><ChevronRight size={16} aria-hidden="true" /></button></span>
      </div>
      <div className="ws-st-week">{days.map((one) => (
        <section key={one.day} data-today={one.day === today || undefined} data-past={one.day < today || undefined}>
          <h2>{said(one.day, { weekday: 'long' })}<b>{said(one.day, { day: 'numeric' })}</b></h2>
          {one.clips.map((each) => <a key={each.id} className="ws-st-card" href={to('studio', each.id)}><Still clip={each} /><b>{each.title}</b><Stands clip={{ ...each, due: undefined }} today={today} me={me} /></a>)}
          {one.gap ? one.day >= today ? <button type="button" className="ws-st-free" onClick={() => onDay(one.day)}><Plus size={16} aria-hidden="true" />{t.planOne}</button> : <p className="ws-none">{t.nothing}</p> : null}
        </section>))}</div>
    </div>
  )
}
