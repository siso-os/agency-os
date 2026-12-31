// Historical source recorded in partner.jsonl.
import { useState } from 'react'
import { Button, DateField, Field, Input, SegmentedControl, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, NextStep, SearchSelect } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { heapsOf } from '../bank/books.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { inDays } from '../money/sums.ts'
import { newId } from '../base/model.ts'
import { isKept } from '../order-rules/acts.ts'
import { MOST, keepPaper } from '../proof/papers.ts'
import { Pick } from '../proof/papers.tsx'
import { readPaper } from '../proof/read.ts'
import { useT as useProof } from '../proof/say.ts'
import { cantWrite, setOpening, writeDown } from './acts.ts'
import type { Where } from './book.ts'
import { cantSays, fill, toDay, typedCents, useMoney, useT } from './say.ts'

type Draft = { id: string; words: string; amount: string; receipt?: { file: File; photo: boolean } }
const blank = (): Draft => ({ id: newId(), amount: '', words: '' })
function useDate(initial: string) {
  const [day, set] = useState(initial)
  return { day, field: { value: toDay(day), onChange: (date: Date | null | undefined) => { if (date) set(toDateKey(date)) } } }
}

export function Opening({ onClose }: { onClose: () => void }) {
  const box = useBox(), { book, currency } = useHouse(), t = useT(), { toast } = useToast()
  const date = useDate(book?.on ?? inDays(-1))
  const [values, change] = useState(() => ({ cash: typedOf(book?.cash, currency), bank: typedOf(book?.bank, currency) }))
  const cash = typedCents(values.cash, currency), bank = typedCents(values.bank, currency)
  const ready = !!date.day && cash !== undefined && bank !== undefined
  return <form className="ws-cash-form" onSubmit={event => {
    event.preventDefault()
    if (!ready) return
    setOpening(box, date.day, cash, bank)
    toast({ title: t.saved, type: 'success' })
    onClose()
  }}>
    <p className="ws-cash-note">{t.openSays}</p>
    <DateField {...date.field} label={t.openDay} />
    {(['cash', 'bank'] as const).map(key => <MoneyBox key={key} currency={currency} value={values[key]}
      label={key === 'cash' ? t.openCash : t.openBank} onValueChange={value => change({ ...values, [key]: value })} />)}
    <ActionFoot note={ready ? undefined : t.openNeeds} stick><Button disabled={!ready} type="submit">{t.save}</Button></ActionFoot>
  </form>
}

export function Write({ onClose }: { onClose: () => void }) {
  const box = useBox(), t = useT(), proof = useProof(), { currency } = useHouse(), money = useMoney(), { toast } = useToast()
  const [draft, update] = useState(blank), [posted, finish] = useState(false), date = useDate(inDays(0))
  const [dir, direction] = useState<'in' | 'out'>('out'), [where, fund] = useState<Where>('cash'), [heap, category] = useState<string | null>(null)
  const { id, amount, words, receipt } = draft, cents = typedCents(amount, currency) ?? 0
  const entry = { id, dir, where, words, cents, day: date.day, heap: heap ?? '' }, error = cantWrite(entry)
  const fail = (title: string) => toast({ type: 'error', title })
  async function attach(file: File, photo: boolean) {
    if (file.size > MOST) return fail(proof.big)
    update({ ...draft, receipt: { file, photo } })
    const scan = await readPaper(file, currency)
    if (amount || !scan.cents || (scan.currency && scan.currency !== currency)) return
    const found = typedOf(scan.cents, currency)
    update(current => current.receipt?.file === file && !current.amount ? { ...current, amount: found } : current)
    if (scan.day && scan.day <= inDays(0)) date.field.onChange(toDay(scan.day))
    toast({ title: proof.filled, type: 'info' })
  }
  function save() {
    if (error) return
    const result = writeDown(box, entry)
    if (typeof result === 'string') return fail(cantSays(t, result))
    finish(true)
    if (receipt) void isKept(box).then(kept => kept ? keepPaper(box, { of: 'bill', id: result.id }, receipt.file, receipt.photo) : undefined).catch(() => fail(proof.off))
  }
  const options = (values: ('cash' | 'bank' | 'in' | 'out')[]) => values.map(value => ({ value, label: t[value] }))
  const submit = fill(dir === 'in' ? t.writeIn : t.writeOut, { v: cents ? money(cents) : '' }).replace(/ {2,}/g, ' ')
  if (posted) return <div className="ws-cash-form">
    <NextStep title={t.written} note={[t[dir], heap, words].filter(Boolean).join(' · ')} value={money(cents)}>
      <Button onClick={() => { update(blank()); finish(false) }} type="button">{t.writeAnother}</Button>
      <Button onClick={onClose} variant="outline" type="button">{t.close}</Button>
    </NextStep>
  </div>
  return <form className="ws-cash-form" onSubmit={e => { e.preventDefault(); save() }}>
    <SegmentedControl options={options(['out', 'in'])} label={t.way} value={dir} onValueChange={v => { direction(v as typeof dir); category(null) }} />
    <MoneyBox currency={currency} value={amount} label={t.much} onValueChange={amount => update({ ...draft, amount })} />
    <SearchSelect value={heap} onValueChange={category} label={t.heap} emptyMessage={t.noHeap} placeholder={t.pickHeap} options={heapsOf(box, dir).map(label => ({ label, value: label }))} />
    <Field label={t.note}>{props => <Input {...props} onChange={e => update({ ...draft, words: e.target.value })} value={words} />}</Field>
    <div className="ws-cash-pair">
      <div className="ws-cash-of"><span>{t.wasIn}</span><SegmentedControl options={options(['cash', 'bank'])} value={where} label={t.wasIn} onValueChange={v => fund(v as Where)} /></div>
      <DateField {...date.field} label={t.date} />
    </div>
    <div className="ws-proof">
      {receipt && <p className="ws-cash-note">{receipt.file.name || proof.photo}</p>}
      {box.source.keepFile && <Pick quiet={!!receipt} onFile={(file, photo) => void attach(file, photo)} />}
    </div>
    <ActionFoot stick note={!error ? undefined : cents ? cantSays(t, error) : t.needs}><Button disabled={!!error} type="submit">{submit}</Button></ActionFoot>
  </form>
}
