// origin: siso build. One kind of money out of all there are, those already in use first.
import { useMemo } from 'react'
import { SearchSelect } from '@siso-blocks/bos/ui'
import { getLocale } from '@siso-blocks/bos/ui'
import { useAll, useHouse } from '../base/box.ts'

export function MoneyPick({ label, value, onPick }: { label: string; value: string; onPick: (currency: string) => void }) {
  const { currency } = useHouse(), sales = useAll('sharesale'), rates = useAll('fxrate')
  const all = useMemo(() => { const says = new Intl.DisplayNames(getLocale(), { type: 'currency' }), used = [currency, ...sales.map((one) => one.currency), ...rates.flatMap((one) => [one.from, one.into]), 'USD', 'EUR', 'GBP', 'VND']; return [...new Set([...used, ...Intl.supportedValuesOf('currency')])].map((one) => ({ value: one, label: one, hint: says.of(one) ?? '' })) }, [currency, sales, rates])
  return <SearchSelect label={label} options={all} value={value} onValueChange={(next) => { if (next) onPick(next) }} />
}
