// origin: a partner's drawer, drawn in our own hand. What one carrier still holds for one parcel: how long, until when it can be claimed, who asked and what they said.
// Each time is one more line; none is changed. The one button says that the money is here.
import { useState } from 'react'
import { Button, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Chips, Line, Lines, Paper, PaperHead } from '@siso-blocks/bos/desk'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { Chased } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { to, when } from '../base/words.ts'
import { arrived, chase } from '../debts/acts.ts'
import { stopSays } from '../order-rules/say.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import type { Held } from './held.ts'
import { ownName } from './parcel.ts'
import { day, fill, useT } from './say.ts'
import { useMoney } from './use.ts'

const HOW: Chased['how'][] = ['app', 'phone', 'driver', 'other']
export function HeldOne({ held, onDone }: { held?: Held; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), money = useMoney(), people = usePeople(), { toast } = useToast(), [how, setHow] = useState<Chased['how'] | ''>(''), [words, setWords] = useState(''), [again, setAgain] = useState(''), [wrong, setWrong] = useState(''), names = { app: t.app, phone: t.call, driver: t.driverHow, other: t.other }
  if (!held) return <NotHere bare title={t.gone} onBack={onDone} backLabel={t.title} />
  const { parcel, transit, left, carrier, level } = held, who = carrier.id === 'own' ? ownName(lang, carrier.name) : carrier.name, today = dayKey(Date.now())
  const keep = () => { if (!how) return; chase(box, transit.id, how, words, again || undefined); toast({ type: 'success', title: t.chaseSaved }); setHow(''); setWords(''); setAgain('') }
  const here = () => { const stop = arrived(box, held.way, carrier.id === 'own' ? 'cash' : 'transfer'); if (stop) { setWrong(stopSays(stop, lang)); return } toast({ type: 'success', title: fill(t.arrivedSaved, { v: money(left, parcel.currency) }) }); onDone() }
  return (
    <Paper>
      <p className="ws-dlv-big">{money(left, parcel.currency)}</p>
      <PaperHead name={who} facts={[<a key="p" href={to('deliver', 'at', parcel.id)}>{parcel.number}</a>, parcel.to.name, fill(t.since, { d: day(held.since) })]} />
      <p className={level === 'fine' ? 'ws-dlv-soft' : level === 'past' ? 'ws-dlv-soft text-crit' : 'ws-dlv-soft text-warn'}>{level === 'past' ? fill(t.wasDue, { d: day(held.by) }) : level === 'last' ? t.last : fill(t.by_, { d: day(held.by) })}</p>
      <section className="ws-dlv-ask" aria-label={t.chase}><h3 className="ws-dlv-h">{t.chase}</h3>
        <Chips label={t.how} value={how} onValueChange={(next) => setHow(next as typeof how)} options={HOW.map((value) => ({ value, label: names[value] }))} />
        {how ? <><Field label={t.said}>{(props) => <Input {...props} value={words} onChange={(event) => setWords(event.target.value)} />}</Field><DateField label={t.again_} value={again ? new Date(dayAt(again) + 43_200_000) : undefined} onChange={(date) => { const next = date ? toDateKey(date) : ''; setAgain(next >= today ? next : '') }} /><Button variant="outline" onClick={keep}>{t.save}</Button></> : null}
      </section>
      <section aria-label={t.asked}><h3 className="ws-dlv-h">{t.asked}</h3>{transit.chased?.length ? <Lines label={t.asked}>{[...transit.chased].reverse().map((one) => <Line key={one.id} name={`${names[one.how]}${one.words ? `: ${one.words}` : ''}`} hint={[people.get(one.by)?.name, one.again ? `${t.again_} ${day(one.again)}` : ''].filter(Boolean).join(' · ')} value={<span className="text-muted-foreground">{when(one.at)}</span>} />)}</Lines> : <p className="ws-dlv-soft">{t.chaseNone}</p>}</section>
      <ThingFoot {...(wrong ? { note: wrong } : {})}><Button onClick={here}>{t.arrived}</Button></ThingFoot>
    </Paper>
  )
}
