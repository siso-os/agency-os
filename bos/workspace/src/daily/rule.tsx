// origin: a partner's rule, set by the owner here: the hour a day closes, that evening or the next one, and of whom a report is asked.
import { useState } from 'react'
import { Button, SegmentedControl, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { isOwner, works } from '../base/line.ts'
import { PickPerson } from '../tables/fields.tsx'
import { LEAST, MOST, USUAL_UNTIL } from './day.ts'
import { useT } from './say.ts'
import { useClock } from './use.ts'

const clock = (minutes: number) => `${String(Math.floor((minutes % 1440) / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
export function Rule({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), had = useHouse().daily, { today } = useClock(), { toast } = useToast(), was = had?.until ?? USUAL_UNTIL, [next, setNext] = useState(was >= 1440), [time, setTime] = useState(clock(was)), [some, setSome] = useState(!!had?.who.length), [who, setWho] = useState<string[]>(had?.who ?? [])
  const [hours = NaN, minutes = NaN] = time.split(':').map(Number), until = hours * 60 + minutes + (next ? 1440 : 0), fits = until >= LEAST && until <= MOST, ready = fits && (!some || who.length > 0)
  const keep = () => { if (!ready) return; box.patch('house', 'house', { daily: { from: had?.from ?? today, who: some ? who : [], until } }); toast({ type: 'success', title: t.kept }); onDone() }
  return (
    <div className="dy-form">
      <label><span>{t.closesAt}</span><TimeBox className="ws-box" value={time} onChange={(event) => setTime(event.target.value)} /></label>
      <SegmentedControl label={t.which} value={next ? 'next' : 'same'} onValueChange={(to) => setNext(to === 'next')} options={[{ value: 'same', label: t.evening }, { value: 'next', label: t.morning }]} />
      <SegmentedControl label={t.from} value={some ? 'some' : 'all'} onValueChange={(to) => setSome(to === 'some')} options={[{ value: 'all', label: t.allBut }, { value: 'some', label: t.pick }]} />
      {some ? <PickPerson label={t.pick} chosen={who} onPick={(id) => setWho((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id]))} only={(one) => works(one) && (!isOwner(one) || one.id === box.me)} /> : null}
      {had ? <button type="button" className="ws-quiet" onClick={() => { box.patch('house', 'house', { daily: undefined }); toast({ type: 'success', title: t.stopped }); onDone() }}>{t.stop}</button> : null}
      <ActionFoot stick note={fits ? undefined : t.short}><Button disabled={!ready} onClick={keep}>{t.keep}</Button></ActionFoot>
    </div>
  )
}
