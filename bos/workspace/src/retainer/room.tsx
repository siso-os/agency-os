// origin: siso build. Who has room in the coming six weeks, in half days, and where one more customer would fit. Each small square is a morning or an afternoon.
import { useState } from 'react'
import { QuantityStepper } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { called } from '../base/called.ts'
import { TONE } from '../base/glyph.tsx'
import { Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { mondayOn } from '../rota/plan.ts'
import { fits, isFull, type RoomLine, type RoomWeek } from './room.ts'
import { daySays, fill, useT } from './say.ts'
import { useRoom } from './use.ts'

const KINDS = ['promised', 'booked', 'off', 'free'] as const
/** The halves of a week in a row: promised first, then what stands in the calendar, days off, and what is free. More than there is stands out behind them. */
function Halves({ week }: { week: RoomWeek }) {
  const over = Math.max(0, -week.free), all = [...Array.from({ length: Math.max(0, week.promised - over) }, () => 'promised'), ...Array.from({ length: week.booked }, () => 'booked'), ...Array.from({ length: week.off }, () => 'off'), ...Array.from({ length: Math.max(0, week.free) }, () => 'free'), ...Array.from({ length: over }, () => 'over')]
  return <span className="ws-ret-halves" aria-hidden="true">{all.map((is, n) => <i key={n} data-is={is} />)}</span>
}
export function Room({ today }: { today: string }) {
  const t = useT(), { lang } = useHouse(), lines = useRoom(), [need, setNeed] = useState(2)
  if (!lines.length) return <Nothing under scene="road-map" title={t.roomNone} line={t.roomNoneLine} />
  const full = lines.filter(isFull), next = lines.reduce((n, one) => n + Math.max(0, one.weeks[1]?.free ?? 0), 0), found = fits(lines, need, today), first = found[0], other = found.find((one) => one !== first), now = mondayOn(today)
  const says = (week: RoomWeek) => (week.free < 0 ? `${-week.free} ${t.isOver}` : `${week.free} ${t.free}`)
  return (
    <div className="ws-ret-page">
      <Top figure={String(next)} says={t.roomFig} line={full.length ? <b style={TONE.crit} className="ws-ret-tone">{fill(full.length === 1 ? t.roomOverOne : t.roomOver, { n: new Intl.ListFormat(lang === 'vi' ? 'vi' : 'en-GB').format(full.map((one) => called(one.who))) })}</b> : t.roomFine} />
      <div className="ws-ret-fits"><div className="ws-ret-need"><span>{t.needs1}</span><QuantityStepper hideLabel label={`${t.needs1} … ${t.needs2}`} value={need} min={1} max={10} onValueChange={(n) => setNeed(n ?? 1)} /><span>{t.needs2}</span></div>
        <p aria-live="polite"><b>{!first ? t.fitsNone : first.monday === now ? fill(t.fitsNow, { n: first.who.name }) : fill(t.fitsFrom, { d: daySays(lang, first.monday), n: first.who.name })}</b>{other ? ` ${fill(t.orWith, { n: other.who.name, d: daySays(lang, other.monday) })}` : ''}</p></div>
      <p className="ws-ret-key">{KINDS.map((is) => <span key={is} data-half={is}>{is === 'promised' ? t.kPromised : is === 'booked' ? t.kBooked : is === 'off' ? t.kOff : t.kFree}</span>)}</p>
      <div className="ws-ret-room" role="table" aria-label={t.room}>
        <div role="row"><span role="columnheader" className="sr-only">{t.room}</span>{lines[0]!.weeks.map((week) => <span key={week.monday} role="columnheader">{week.monday === now ? t.thisWeek : daySays(lang, week.monday)}</span>)}</div>
        {lines.map((line) => <Person key={line.who.id} line={line} says={says} fit={first?.who.id === line.who.id ? first.monday : undefined} heads={(week) => (week.monday === now ? t.thisWeek : daySays(lang, week.monday))} />)}
      </div>
    </div>
  )
}
function Person({ line, says, fit, heads }: { line: RoomLine; says: (week: RoomWeek) => string; fit: string | undefined; heads: (week: RoomWeek) => string }) {
  return (
    <div role="row">
      <span role="rowheader" className="ws-ret-man"><Faces ids={[line.who.id]} size={32} /><span className="ws-duo"><span>{line.who.name}</span><span>{line.who.role}</span></span></span>
      {line.weeks.map((week) => <span key={week.monday} role="cell" className="ws-ret-week" data-fits={(fit !== undefined && week.monday >= fit) || undefined} data-over={week.free < 0 || undefined}><small className="ws-ret-when">{heads(week)}</small><b>{says(week)}</b><Halves week={week} /></span>)}
    </div>
  )
}
