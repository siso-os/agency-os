// origin: a partner's screen, taken over as code and set on the box. The rarer money of a purchase, folded under its lines: off all of it, other costs,
// what was paid already and how. The folded line says what is set. The form and the pricing of a draft share it.
import type { ReactNode } from 'react'
import { SegmentedControl } from '@siso-blocks/bos/ui'
import { Fold } from '@siso-blocks/bos/desk'
import type { PayWay } from '../base/model.ts'
import { readExtras, type Extras, type Know } from './extras.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { fill, sum, useT } from './say.ts'
import { Costs, type Weighed } from './tops-box.tsx'

export function MoreMoney({ value, onChange, currency, own, know, lines, children }: { value: Extras; onChange: (part: Partial<Extras>) => void; currency: string; own: boolean; know: Know; lines: readonly Weighed[]; children?: ReactNode }) {
  const t = useT(), { off, extra, vat, paid } = readExtras(value, currency, know), says = [off ? fill(t.less, { v: sum(off, currency, own) }) : '', extra ? fill(t.saysCost, { v: sum(extra, currency, own) }) : '', vat ? fill(t.saysTax, { v: sum(vat, currency, own) }) : '', paid ? fill(t.saysPaid, { v: sum(paid.cents, currency, own) }) : ''].filter(Boolean).join(' · ')
  return (
    <Fold title={t.moreMoney} says={says || undefined}>
      <div className="ws-buy-more">
        <MoneyBox label={t.allOff} value={value.off} currency={currency} onValueChange={(next) => onChange({ off: next })} />
        <Costs value={value} onChange={onChange} currency={currency} know={know} lines={lines} />
        <MoneyBox label={t.vat} value={value.vat} currency={currency} onValueChange={(next) => onChange({ vat: next })} />
        <MoneyBox label={t.paidNow} value={value.paid} currency={currency} onValueChange={(next) => onChange({ paid: next })} />
        {paid ? <span className="ws-buy-field"><span aria-hidden="true">{t.method}</span><SegmentedControl label={t.method} value={value.way} onValueChange={(way) => onChange({ way: way as PayWay })} options={[{ value: 'transfer', label: t.transfer }, { value: 'cash', label: t.cash }, { value: 'card', label: t.card }]} /></span> : null}
        {children}
      </div>
    </Fold>
  )
}
