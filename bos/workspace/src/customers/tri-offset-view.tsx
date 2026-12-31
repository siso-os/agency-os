// origin: siso build. The line on a customer's page that leads to what is set off between three, and the sheet behind it, fetched when it opens.
import { Suspense } from 'react'
import { ChevronRight } from 'lucide-react'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { late } from '../base/late.ts'
import { go, to } from '../base/words.ts'
import { exact } from '../till/said.ts'
import { triSidesOf } from './tri-offset.ts'
import { threeOf, threeWaits } from './tri-offset-read.ts'
import { useThreeT } from './tri-offset-say.ts'

const Three = late(() => import('./tri-offset-sheet.tsx').then((one) => ({ default: one.Three })))
/** The line on a customer's page: there where they owe us or we owe them, and where something between three was ever written about them. */
export function ThreePart({ row }: { row: string }) {
  const box = useBox(), t = useThreeT(), { currency } = useHouse(), all = threeOf(useAll('triOffset'), row); useAll('order'); useAll('payment'); useAll('buy'); useAll('bill')
  const { customerOwes, supplierOwed } = triSidesOf(box, row, row, currency), waits = threeWaits(all)
  if (!customerOwes && !supplierOwed && !all.length) return null
  return <section className="ws-trade-part"><h2>{t.part}</h2><ul><li><a href={to('customers', row, 'three')}><span>{t.title}</span><span><b>{waits ? t.asks : customerOwes ? `${t.theyOwe} ${exact(customerOwes, currency)}` : supplierOwed ? `${t.ours} ${exact(supplierOwed, currency)}` : t.done_}</b>{customerOwes && supplierOwed && !waits ? <small>{t.ours} {exact(supplierOwed, currency)}</small> : null}</span><ChevronRight aria-hidden="true" /></a></li></ul></section>
}
export function ThreeSheet({ row, open, write, closeLabel }: { row: string; open: boolean; write: boolean; closeLabel: string }) {
  const t = useThreeT()
  return <Drawer open={open} onClose={() => go('customers', row)} title={t.title} closeLabel={closeLabel}>{open ? <Suspense fallback={null}><Three key={row} row={row} write={write} /></Suspense> : null}</Drawer>
}
