// origin: a partner's screen, taken over as code and set on the box. Paying one purchase, or a part of it: how much this time, and what stays owed. It
// asks for the money; whoever may agree to a bill says yes.
import { useState } from 'react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import { askFor } from './acts.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { partWrong, type Owed } from './owed.ts'
import { fill, sum, typedCents, useT } from './say.ts'
import { unevenBuys } from './uneven.ts'

export function PayIt({ buy, owed, onClose }: { buy: Buy; owed: Owed; onClose: () => void }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), [typed, setTyped] = useState(typedOf(owed.owes, buy.currency)), [asked, setAsked] = useState(false)
  const say = (n: number) => sum(n, buy.currency, buy.currency === house.currency), amount = typedCents(typed, buy.currency) ?? null, wrong = partWrong(amount, owed.owes)
  const send = () => { setAsked(true); if (wrong || amount === null) return; const done = askFor(box, [{ id: buy.id, amount }]); toast(done.length ? { type: 'success', title: fill(done[0]!.yes ? t.let : t.sent, { sum: say(amount) }) } : { type: 'error', title: unevenBuys(box, [buy]).size ? t.wrongUneven : t.moved }); onClose() }
  return (
    <section aria-label={fill(t.payTo, { n: buy.who })} className="ws-buy-form">
      <h3 className="ws-buy-h">{fill(t.payTo, { n: buy.who })}</h3>
      <MoneyBox label={t.amount} value={typed} currency={buy.currency} onValueChange={(next) => { setTyped(next); setAsked(false) }} />
      <ActionFoot stick note={wrong === 'over' ? <span className="text-crit" role="alert">{fill(t.payOver, { v: say(owed.owes) })}</span> : wrong && asked ? <span className="text-crit" role="alert">{t.payEmpty}</span> : amount !== null && amount < owed.owes ? fill(t.left, { v: say(owed.owes - amount) }) : undefined}>
        <Button variant="ghost" onClick={onClose}>{t.stop}</Button><Button onClick={send}>{t.propose}</Button>
      </ActionFoot>
    </section>
  )
}
