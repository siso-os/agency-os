// origin: siso build. How the order gets to them: they pick it up or we deliver it, two choices that are both seen, and the day it is promised for right
// below. An order without an address used to be one they come for, said in small letters; now somebody says so, and a delivery is not placed without where.
import { useRef } from 'react'
import { DateBox, Input, SegmentedControl, TimeBox } from '@siso-blocks/bos/ui'
import { words } from '../base/words.ts'
import { inDays } from '../money/sums.ts'
import { Field } from '../till/fold.tsx'
import { wayOf, type Draft, type Way } from './draft.ts'

const useT = words(
  { how: 'How do they get it?', pick: 'They pick it up', bring: 'We deliver it', readyOn: 'Ready on', bringOn: 'Delivered on', time: 'Time', address: 'Address' },
  { how: 'Khách nhận hàng thế nào?', pick: 'Khách đến lấy', bring: 'Mình giao', readyOn: 'Ngày hẹn lấy', bringOn: 'Ngày hẹn giao', time: 'Giờ', address: 'Địa chỉ giao' },
)
export function Goes({ draft, put }: { draft: Draft; put: (part: Partial<Draft>) => void }) {
  const t = useT(), way = wayOf(draft), was = useRef(''), choose = (next: Way) => {
    if (next === way) return
    // Whoever changes their mind twice does not type the address again. What is paid when it comes needs somebody who brings it.
    if (next === 'pick') { was.current = draft.place; put({ way: next, place: '', ...(draft.pay === 'brought' ? { pay: 'none' } : {}) }) } else put({ way: next, place: draft.place || was.current })
  }
  return (
    <fieldset className="ws-co-pays ws-co-goes"><legend>{t.how}</legend>
      <SegmentedControl label={t.how} value={way} onValueChange={(next) => choose(next as Way)} options={[{ value: 'pick', label: t.pick }, { value: 'bring', label: t.bring }]} />
      <div className="ws-pos-fields"><Field label={way === 'bring' ? t.bringOn : t.readyOn}><DateBox min={inDays(0)} value={draft.day} onChange={(event) => put({ day: event.target.value })} /></Field><Field label={t.time}><TimeBox value={draft.time} onChange={(event) => put({ time: event.target.value })} /></Field></div>
      {way === 'bring' ? <Field label={t.address}><Input value={draft.place} data-need="place" autoComplete="off" onChange={(event) => put({ place: event.target.value })} /></Field> : null}
    </fieldset>
  )
}
