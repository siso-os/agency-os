// origin: a partner's rule, taken over as code and set on the box. How much one customer may owe: one sum, nothing for no limit, nought for "pays at once".
import { useState, type FormEvent } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { limitField } from '../base/credit.ts'
import { Two } from '../base/list.tsx'
import { newId } from '../base/model.ts'
import { minorDigits } from '@siso-blocks/bos'
import { creditOf, owedBy } from '../debts/limit.ts'
import { askSays } from '../debts/limit-say.ts'
import { cents } from '../money/sums.ts'
import { setValues } from '../fields/values.ts'
import { exact, typedSum } from '../till/said.ts'
import { accordFor } from '../trade/terms.ts'
import { fill, useT as useTrade } from '../trade/say.ts'
import { useT } from './said.ts'
import type { Customer } from './use.ts'

export function Limit({ one, onDone }: { one: Customer; onDone: () => void }) {
  const box = useBox(), t = useT(), trade = useTrade(), { currency, lang } = useHouse(), { toast } = useToast(), deal = accordFor(box, one.id), field_ = limitField(one.table), was = field_ && one.row.values[field_.id], had = deal?.limit === undefined ? creditOf(box, one.id, currency)?.limit : typeof was === 'number' ? Math.round(was * 10 ** minorDigits(currency)) : undefined, [typed, setTyped] = useState(had === undefined ? '' : typedSum(had, currency)), [wrong, setWrong] = useState(false)
  const next = typed.trim() ? cents(typed, currency) : undefined, looser = had !== undefined && (next === undefined || next > had), asks = looser ? askSays(box, lang) : undefined
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (typed.trim() && (!/\d/.test(typed) || next === undefined || next < 0)) return setWrong(true)
    if (next === had) return onDone()
    box.together(() => {
      const field = limitField(box.one('table', one.table.id)) ?? { id: newId(), name: t.credit, type: 'money' as const }
      if (!one.table.fields.some((each) => each.id === field.id)) box.patch('table', one.table.id, { fields: [...one.table.fields, field] })
      setValues(box, one.row, { ...one.row.values, [field.id]: next === undefined ? undefined : next / 10 ** minorDigits(currency) })
    })
    if (!asks) toast({ type: 'success', title: t.saved })
    onDone()
  }
  return (
    <form className="ws-cust-form" onSubmit={save} aria-label={t.credit}>
      <Two who={one.name} top={exact(owedBy(box, one.id, currency), currency)} under={t.onLimit} />
      <Field label={t.creditMost} help={t.creditWhy} {...(wrong ? { error: t.need } : {})}>{(part) => <Input {...part} autoFocus inputMode="decimal" autoComplete="off" value={typed} onChange={(event) => { setTyped(event.target.value); setWrong(false) }} />}</Field>
      {deal?.limit === undefined ? null : <p className="ws-cust-soft" role="status">{fill(trade.limitDeal, { sum: exact(deal.limit, deal.currency) })}</p>}
      {asks ? <p className="ws-cust-soft" role="status">{asks}</p> : null}
      <ActionFoot stick><Button type="submit">{asks ? t.askYes : t.save}</Button></ActionFoot>
    </form>
  )
}
export const mayLimit = (one: Customer, owner: boolean) => owner || !!limitField(one.table)
