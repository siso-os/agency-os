// origin: siso build. Who is late to pay, on the first page.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { count, to, words } from '../base/words.ts'
import { Bare, CardFaces, HomeCard } from '../home/card.tsx'
import { useHas } from '../modules.tsx'
import { dayKey } from '../fields/values.ts'
import { owedLate, ownMoney } from '../today/board.ts'
import { full, short } from '../today/say.ts'

const useT = words({ late: 'late to come in', paid: 'Nobody is late to pay', who: 'customer|customers' }, { late: 'thu trễ hạn', paid: 'Không ai trả trễ', who: 'khách' })
export function LateCard() {
  const box = useBox(), t = useT(), has = useHas(), today = dayKey(useNow(60_000)), currency = ownMoney(box), orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill'), old = useAll('openingDebt'), ways = useAll('transit')
  const owed = useMemo(() => owedLate(box, currency, today), [box, bills, orders, payments, old, ways, currency, today])
  return <HomeCard of={['bill', 'order', 'payment', 'openingDebt', 'transit']} sum href={has('debts') ? to('debts') : to('money')} icon="Coins:crit" hue={20} art={owed.by.length ? <CardFaces who={owed.by.map((name) => ({ name }))} /> : <Bare id="emptyDone" />} figure={short(owed.cents, currency)} whole={full(owed.cents, currency)} says={t.late} line={owed.who ? count(owed.who, t.who) : t.paid} />
}
