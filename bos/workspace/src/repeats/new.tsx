// origin: siso build. A bill that will repeat, before it does: the sentence, and under it what goes out first and what goes out after that.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { billSum } from '../base/bill-sum.ts'
import { Fill } from '../base/fill.tsx'
import { newId } from '../base/model.ts'
import { DayFill, Keep } from '../base/says.tsx'
import { dayAfter } from '../calendar/times.ts'
import { linesOn, planned, writeRepeat, type NewRepeat } from './acts.ts'
import { dateSays, daySays, put, rhythmSays, useT, weekdaySays } from './say.ts'
import { NoWay, Sentence, useSum, type Said } from './sentence.tsx'
import { spanWords } from './span.ts'
import { nextFrom, spanOf } from './terms.ts'

type Typed = Said & { begins: string; /** '' is the day it begins; otherwise a weekday (1 is Monday) or a date. */ on: string; part: boolean }
/** The first day of the rhythm that was picked, on the day it begins or after it. */
function rhythmFrom({ begins, every, on }: Pick<Typed, 'begins' | 'every' | 'on'>): string {
  if (!on) return begins
  if (every === 'week') { let day = begins; while ((new Date(`${day}T00:00:00Z`).getUTCDay() || 7) !== Number(on)) day = dayAfter(day); return day }
  return nextFrom(`${begins.slice(0, 8)}${on.padStart(2, '0')}`, 'month', begins)
}
const asked = ({ begins, on, part, ...one }: Typed): NewRepeat => ({ ...one, begins, from: rhythmFrom({ begins, on, every: one.every }), part })
export function NewPlan({ today, mails, onDone }: { today: string; mails: boolean; onDone: (id: string) => void }) {
  const box = useBox(), t = useT(), { lang, currency } = useHouse(), last = box.all('repeat').at(-1), [typed, setTyped] = useState<Typed>(() => ({ who: '', lines: [{ id: newId(), words: '', count: 1, price: 0 }], currency, tax: planned(box, { who: '', lines: [], every: 'month', due: 0, send: true, begins: today }).tax, every: 'month', due: last?.due ?? 14, send: true, stopAt: 2, begins: today, on: '1', part: true }))
  const set = (part: Partial<Typed>) => setTyped((had) => ({ ...had, ...part, ...(part.every && part.every !== had.every ? { on: part.every === 'week' || part.every === 'year' ? '' : '1' } : {}) }))
  const from = rhythmFrom(typed), early = from > typed.begins, one = planned(box, asked(typed)), first = linesOn(one, one.next), sum = useSum(currency), all = billSum({ ...one, lines: first }).all, whole = billSum(one).all
  const lacks = !typed.who.trim() ? t.needWho : whole <= 0 || typed.lines.some((line) => !line.words) ? t.needSum : typed.send && !typed.email ? t.needMail : undefined
  const days = typed.every === 'week' ? Array.from({ length: 7 }, (_, n) => ({ id: String(n + 1), label: weekdaySays(lang, dayAfter('2024-01-01', n)) })) : ['1', '15', '28'].map((id) => ({ id, label: dateSays(t, lang, Number(id)) }))
  const onSaid = typed.on ? days.find((each) => each.id === typed.on)!.label : typed.every === 'week' ? weekdaySays(lang, typed.begins) : typed.every === 'year' ? daySays(lang, typed.begins, typed.begins) : dateSays(t, lang, Number(typed.begins.slice(8)))
  return (
    <div className="ws-rep-new">
      <Sentence one={typed} set={set} today={today} onLines={(lines) => set({ lines })} when={<>
        {' '}{t.on}{' '}<Keep><Fill label={t.pickDay} said={onSaid} items={[{ id: '', label: t.same }, ...days]} chosen={[typed.on]} onPick={(on) => set({ on })} />{','}</Keep>{' '}
        {t.starting}{' '}<Keep><DayFill label={t.pickStart} said={typed.begins === today ? t.today : daySays(lang, typed.begins, today)} day={typed.begins} onPick={(begins) => set({ begins })} />{'.'}</Keep>
        {early ? <>{' '}{put(t.early, { day: onSaid })}{' '}<Keep><Fill label={t.pickPart} said={typed.part ? t.part : t.free} items={[{ id: 'part', label: t.part }, { id: '', label: t.free }]} chosen={[typed.part ? 'part' : '']} onPick={(id) => set({ part: !!id })} />{'.'}</Keep></> : null}
      </>} />
      {typed.send && !mails ? <NoWay /> : null}
      <ActionFoot stick label={t.first} value={whole > 0 ? sum(all) : undefined} note={lacks ?? `${put(t.due, { day: daySays(lang, one.next, today), span: spanWords(spanOf(one, one.next), lang) })}${Number(one.tax) ? `, ${t.withTax}` : ''}. ${all === whole ? '' : put(t.then, { sum: sum(whole), every: rhythmSays(t, lang, one.every, one.from) })}`}>
        <Button disabled={!!lacks} onClick={() => onDone(writeRepeat(box, asked(typed)).id)}>{t.start}</Button>
      </ActionFoot>
    </div>
  )
}
