// origin: siso build. How a task comes back, chosen in one list: on the days of the calendar, or so long after it was done; and the day it cannot be begun before.
import { useState, type ReactElement } from 'react'
import { Check } from 'lucide-react'
import { RepeatPicker, type Repeat } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import type { Row } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { usual } from '../calendar/change.ts'
import { sayRepeat, upFirst } from '../calendar/say.ts'
import './comes.css'
import { AFTER, sayAfter, type Again } from '../fields/comes.ts'
import { DateBox, Select } from '@siso-blocks/bos/ui'

const useT = words(
  { again: 'Comes back', once: 'Only once', own: 'Other days', days: 'On its days', after: 'After it is done', afterOwn: 'Another time', every: 'How many', day: 'days', week: 'weeks', month: 'months', keep: 'Take it', unit: 'Days, weeks or months', notBefore: 'Not before', any: 'Any time' },
  { again: 'Lặp lại', once: 'Chỉ một lần', own: 'Ngày khác', days: 'Theo lịch', after: 'Sau khi xong', afterOwn: 'Khoảng khác', every: 'Bao nhiêu', day: 'ngày', week: 'tuần', month: 'tháng', keep: 'Chọn', unit: 'Ngày, tuần hay tháng', notBefore: 'Không trước', any: 'Lúc nào cũng được' },
)
export const sayAgain = (again: Again | undefined, lang: 'en' | 'vi') => (!again ? '' : upFirst(again.after ? sayAfter(again.repeat, lang) : sayRepeat(again.repeat, again.start, lang)))
const same = (a: Repeat | undefined, z: Repeat | undefined) => JSON.stringify(a) === JSON.stringify(z)
export function ComesBack({ row, first, trigger }: { row: Row; first: string; trigger: ReactElement }) {
  const box = useBox(), t = useT(), { lang = 'en' } = useHouse(), [own, setOwn] = useState<'days' | 'after'>(), [n, setN] = useState('10'), [unit, setUnit] = useState<'day' | 'week' | 'month'>('day'), again = row.again
  const pick = (repeat: Repeat | undefined, after?: true) => box.patch('row', row.id, { again: repeat && { repeat, start: again?.start ?? first, ...(after ? { after } : {}) } }), many = Math.round(Number(n))
  const line = (repeat: Repeat | undefined, label: string, on: boolean, close: () => void, after?: true) => <li key={label}><button type="button" onClick={() => { pick(repeat, after); close() }}><span>{upFirst(label)}</span>{on ? <Check aria-hidden="true" /> : null}</button></li>
  return <Pop label={t.again} className="ws-rule-pop" trigger={trigger} onOpen={() => setOwn(undefined)}>{(close) => own === 'days' ? <RepeatPicker defaultOpen label={t.again} value={again && !again.after ? again.repeat : { every: 'week' }} start={first} onChange={(repeat) => pick(repeat)} />
    : own ? <form className="ws-comes" onSubmit={(event) => { event.preventDefault(); if (many >= 1 && many <= 366) { pick({ every: unit, ...(many > 1 ? { step: many } : {}) }, true); close() } }}><b>{t.after}</b><div><input className="ws-box" autoFocus inputMode="numeric" value={n} aria-label={t.every} onChange={(event) => setN(event.target.value.replace(/\D/g, '').slice(0, 3))} /><Select className="ws-box" aria-label={t.unit} value={unit} onChange={(event) => setUnit(event.target.value as 'day')}>{(['day', 'week', 'month'] as const).map((one) => <option key={one} value={one}>{t[one]}</option>)}</Select></div><button type="submit" className="ws-do" disabled={!(many >= 1 && many <= 366)}><span>{t.keep}</span></button></form>
      : <ul className="ws-pick" data-tall="">{line(undefined, t.once, !again, close)}<li><p>{t.days}</p></li>{Object.values(usual(first)).map((one) => line(one, sayRepeat(one, first, lang), !!again && !again.after && same(one, again.repeat), close))}<li><button type="button" onClick={() => setOwn('days')}><span>{t.own}…</span></button></li><li><p>{t.after}</p></li>{AFTER.map((one) => line(one, sayAfter(one, lang), !!again?.after && same(one, again.repeat), close, true))}<li><button type="button" onClick={() => setOwn('after')}><span>{t.afterOwn}…</span></button></li></ul>}</Pop>
}
/** A day of its own. Taken out, it can be begun at any time. */
export function NotBefore({ row, bare }: { row: Row; /** Its word stands beside it already. */ bare?: boolean }) {
  const box = useBox(), t = useT(), [open, setOpen] = useState(false)
  if (bare && !row.notBefore && !open) return <button type="button" className="ws-field" data-quiet="" onClick={() => setOpen(true)}>{t.any}</button>
  return <label className="ws-not-before">{bare ? null : <span>{t.notBefore}</span>}<DateBox className="ws-box" autoFocus={open} aria-label={t.notBefore} value={row.notBefore ?? ''} onChange={(event) => box.patch('row', row.id, { notBefore: event.target.value || undefined })} /></label>
}
export const useComes = useT
