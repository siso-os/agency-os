// origin: siso build. One sale of a client is written down, by hand or from a sale claim somebody said yes to.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, SearchSelect, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { ClientPick, useClients } from '../base/clients.tsx'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { sum, typedCents } from '../base/money-say.ts'
import { addSale } from './acts.ts'
import { freeClaims } from './look.ts'
import { MoneyPick } from './money-pick.tsx'
import { useT, wrongSays } from './words.ts'

export function NewSale({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useBox(), house = useHouse(), { list } = useClients(), { toast } = useToast(), claims = freeClaims(useAll('saleclaim'), useAll('sharesale'))
  const [client, setClient] = useState(''), [words, setWords] = useState(''), [currency, setCurrency] = useState(house.currency), [typed, setTyped] = useState(''), [day, setDay] = useState(() => new Date()), [state, setState] = useState<'settled' | 'pending'>('settled'), [claim, setClaim] = useState<string>()
  const net = typedCents(typed, currency) ?? 0, ready = !!client && !!words.trim() && net > 0
  const take = (id: string | null) => { const one = claims.find((each) => each.id === id); setClaim(one?.id); if (one) { setWords(one.words); setCurrency(one.currency); setTyped(typedOf(one.amount, one.currency)); setDay(new Date(one.soldAt)) } }
  const save = () => { const wrong = addSale(box, { client, words, currency, net, on: Math.min(day.getTime(), Date.now()), state, ...(claim ? { claim } : {}) }); if (wrong) toast({ type: 'error', title: wrongSays(wrong, house.lang === 'vi') }); else { toast({ type: 'success', title: t.saved }); onDone() } }
  return (
    <form className="rv-form" onSubmit={(event) => { event.preventDefault(); if (ready) save() }}>
      {claims.length ? <SearchSelect label={t.fromClaim} options={claims.map((one) => ({ value: one.id, label: one.words, hint: `${one.channel} · ${one.ref}`, meta: sum(one.amount, one.currency) }))} value={claim ?? null} onValueChange={take} /> : null}
      <ClientPick list={list} value={client} onPick={setClient} />
      <Field label={t.words}>{(part) => <Input {...part} value={words} maxLength={300} onChange={(event) => setWords(event.target.value)} />}</Field>
      <MoneyPick label={t.moneyOf} value={currency} onPick={(next) => { setCurrency(next); setClaim(undefined) }} />
      <MoneyBox label={t.amount} value={typed} onValueChange={(next) => { setTyped(next); setClaim(undefined) }} currency={currency} />
      <DateField label={t.day} value={day} maxDate={new Date()} onChange={(next) => next && setDay(next)} />
      <SegmentedControl label={t.state} value={state} onValueChange={(next) => setState(next as 'settled' | 'pending')} options={[{ value: 'settled', label: t.settled }, { value: 'pending', label: t.pending }]} />
      <ActionFoot stick note={ready ? t.settledLine : t.saleNeeds}><Button type="submit" disabled={!ready}>{t.addSale}</Button></ActionFoot>
    </form>
  )
}
