// origin: siso build. Every place our money is in, one line each: what it opened with, what our books have in it, what was
// counted or stands on the statement, and the difference. A line goes where that difference is looked into. The safe is counted here.
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { MoneyBox } from '../base/money-box.tsx'
import { isOwner } from '../base/line.ts'
import { BOOKS, useClosed } from '../roles/sees.ts'
import { clearSafe, countSafe } from './acts.ts'
import type { MoneyAt } from './boxes.ts'
import { day, fill, shortDay, typedCents, useMoney, useSigned, useT } from './say.ts'
import { useTillsAt } from './tills.tsx'
import { usePlaces } from './use.ts'
import './boxes.css'

const nameIn = (t: ReturnType<typeof useT>, one: MoneyAt) => (one.kind === 'safe' ? t.safe : one.kind === 'way' ? t.onWay : one.name)
/** Shown once the cash book knows what there was at the start. `bank`: the accounts alone. */
export function Places({ bank, onSafe }: { bank?: boolean; onSafe?: () => void }) {
  const t = useT(), has = useHas(), tills = useTillsAt(), closed = useClosed(BOOKS, true), money = useMoney(), signed = useSigned(), all = usePlaces().filter((one) => !bank || one.kind === 'bank' || one.kind === 'way')
  if (closed || (all.length < 2 && !all.some((one) => one.off))) return null
  const what = (one: MoneyAt) => (one.kind === 'till' ? (one.open ? fill(t.isOpen, { d: shortDay(one.opened!.on) }) : t.isShut) : one.kind === 'safe' ? t.inSafe : one.kind === 'bank' ? t.atBank2 : t.wayHow), goes = (one: MoneyAt) => (one.kind === 'till' ? tills : one.kind === 'bank' && has('money') ? to('money', 'bank', 'proof', one.id.slice(5)) : undefined)
  return (
    <section className="ws-places" data-few={bank ? undefined : ''} aria-labelledby="ws-places"><h3 id="ws-places" className={bank ? 'sr-only' : undefined}>{t.places}</h3>
      <div className="ws-places-head" aria-hidden="true"><span>{t.place}</span><span>{t.openedWith}</span><span>{t.nowIn}</span><span>{t.saidIs}</span><span>{t.offBy}</span></div>
      <ul>{all.map((one) => {
        const inside = <>
          <span className="ws-places-name"><b>{nameIn(t, one)}</b><small>{what(one)}</small></span>
          <span data-wide="">{one.opened ? <><b>{money(one.opened.cents)}</b><small>{day(one.opened.on)}</small></> : null}</span>
          <span className="ws-places-now"><b>{money(one.now)}</b></span>
          <span data-said="">{one.said ? <><em>{one.kind === 'bank' ? t.onPaper : t.isCounted}</em><b>{money(one.said.cents)}</b><small>{day(one.said.on)}</small></> : one.kind === 'way' ? null : <small>{one.kind === 'bank' ? t.noStatement : t.never}</small>}</span>
          <span data-differs={one.off ? '' : undefined}>{one.kind === 'way' || (!one.said && !one.off) ? null : one.off ? <><b>{signed(one.off)}</b>{one.of ? <small>{fill(t.nToSee, { n: one.of })}</small> : null}</> : <small>{t.right}</small>}</span>
          {goes(one) || (one.kind === 'safe' && onSafe) ? <ChevronRight aria-hidden="true" /> : <i />}
        </>
        return <li key={one.id}>{goes(one) ? <a href={goes(one)}>{inside}</a> : one.kind === 'safe' && onSafe ? <button type="button" onClick={onSafe}>{inside}</button> : <div>{inside}</div>}</li>
      })}</ul>
    </section>
  )
}
/** What is in the safe: count it, and what is done about a difference nobody finds. */
export function Safe({ onClose }: { onClose: () => void }) {
  const box = useBox(), t = useT(), house = useHouse(), money = useMoney(), signed = useSigned(), { toast } = useToast(), [typed, setTyped] = useState(''), [why, setWhy] = useState(''), one = usePlaces().find((each) => each.kind === 'safe'), cents = typedCents(typed, house.currency), mine = isOwner(box.one('person', box.me)!)
  if (!one) return null
  const count = () => { if (cents === undefined) return; countSafe(box, cents); setTyped(''); toast({ type: 'success', title: t.counted }); if (cents === one.now) onClose() }, give = () => { if (typeof clearSafe(box, why) === 'string') return; toast({ type: 'success', title: t.madeRight }); onClose() }
  return (
    <div className="ws-cash-form">
      <p className="ws-places-big"><b>{money(one.now)}</b><span>{t.nowIn}</span></p>
      {house.safe ? <p className="ws-cash-note">{fill(t.wasCounted, { d: day(house.safe.on), v: money(house.safe.cents), b: money(house.safe.was) })}</p> : null}
      {one.off ? <section className="ws-places-off"><p><b>{t.offBy}</b> <strong>{signed(one.off)}</strong></p><p className="ws-cash-note">{t.offStays}</p>
        {mine ? <form onSubmit={(event) => { event.preventDefault(); give() }}><label><span>{t.giveWhy}</span><Input value={why} maxLength={200} onChange={(event) => setWhy(event.target.value)} /></label><Button type="submit" variant="outline" disabled={!why.trim()}>{fill(t.giveDo, { v: money(Math.abs(one.off)) })}</Button></form> : null}</section> : null}
      {mine ? <form className="ws-places-count" onSubmit={(event) => { event.preventDefault(); count() }}><MoneyBox label={t.countIt} value={typed} onValueChange={setTyped} currency={house.currency} /><ActionFoot><Button type="submit" disabled={cents === undefined}>{t.keepCount}</Button></ActionFoot></form> : null}
    </div>
  )
}
