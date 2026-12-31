import { useAll, useBox, useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { heardWords } from '../till/heard.ts'
import { sources } from './intake.ts'
import { Select } from '@siso-blocks/bos/ui'

const useT = words({ pick: 'Pick how the customer found us' }, { pick: 'Chọn nguồn khách hàng' })
export function SourcePick({ value, change }: { value: string; change: (value: string) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse()
  useAll('route')
  return <Select className="ws-customer-source" required aria-label={t.pick} value={value} onChange={e => change(e.target.value)}>
    <option value="">{t.pick}</option>
    {sources(box).map(source => <option key={source} value={source}>{heardWords(source, lang)}</option>)}
  </Select>
}
