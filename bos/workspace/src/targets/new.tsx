// origin: siso build. A target is set: which account, which month, how many posts, and which kind counts.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, Field, Input, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { typedCount } from '../base/money-say.ts'
import { MonthPick, monthOf } from '../base/month-pick.tsx'
import { AccountPick } from './account-pick.tsx'
import { setTarget } from './acts.ts'
import { zoneOf } from './filled.tsx'
import { FORMS } from './kept.ts'
import { useT, wrongSays } from './words.ts'

export function NewTarget({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useBox(), house = useHouse(), { toast } = useToast(), zone = zoneOf(house.zone), now = monthOf(Date.now(), zone), [account, setAccount] = useState(''), [month, setMonth] = useState(now), [typed, setTyped] = useState(''), [form, setForm] = useState('any'), [words, setWords] = useState(''), [week, setWeek] = useState(''), [day, setDay] = useState('')
  const client = box.one('viewaccount', account)?.client, many = typedCount(typed), ready = !!client && many > 0
  const save = () => { if (!client) return; const wrong = setTarget(box, { client, account, month, zone, many, words, ...(typedCount(week) ? { week: typedCount(week) } : {}), ...(typedCount(day) ? { day: typedCount(day) } : {}), ...(form === 'any' ? {} : { forms: [form] }) }); if (wrong) toast({ type: 'error', title: wrongSays(wrong, house.lang === 'vi') }); else { toast({ type: 'success', title: t.saved }); onDone() } }
  return (
    <form className="tg-form" onSubmit={(event) => { event.preventDefault(); if (ready) save() }}>
      <AccountPick value={account} onPick={setAccount} /><MonthPick value={month} now={now} back={1} ahead={6} onPick={setMonth} />
      <Field label={t.many}>{(part) => <Input {...part} inputMode="numeric" value={typed} maxLength={6} onChange={(event) => setTyped(event.target.value)} />}</Field>
      <Field label={t.week}>{(part) => <Input {...part} inputMode="numeric" value={week} maxLength={6} onChange={(event) => setWeek(event.target.value)} />}</Field>
      <Field label={t.day}>{(part) => <Input {...part} inputMode="numeric" value={day} maxLength={6} onChange={(event) => setDay(event.target.value)} />}</Field>
      <SegmentedControl label={t.forms} value={form} onValueChange={setForm} options={[{ value: 'any', label: t.any }, ...FORMS.map((one) => ({ value: one, label: t[`form${one}`] }))]} />
      <Field label={t.words}>{(part) => <Input {...part} value={words} maxLength={200} onChange={(event) => setWords(event.target.value)} />}</Field>
      <ActionFoot stick note={ready ? undefined : t.needs}><Button type="submit" disabled={!ready}>{t.set}</Button></ActionFoot>
    </form>
  )
}
