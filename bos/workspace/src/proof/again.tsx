// origin: siso build. The same money was written down a moment ago. Nothing has happened yet: most likely it is that one, and whoever knows better says so.
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, buttonVariants } from '@siso-blocks/bos/ui'
import { useBox, type Saving } from '../base/box.ts'
import type { Alike } from '../base/model.ts'
import { to } from '../base/words.ts'
import { useT } from './say.ts'
import { oneMore } from './twice.ts'
import './proof.css'

export type Asks = Extract<Saving, { state: 'refused' }>
export default function Again({ asks, onDone }: { asks: Asks; onDone: () => void }) {
  const box = useBox(), t = useT(), { why, again } = asks, at = again && whereOf(box, again.first)
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onDone() }}>
      <DialogContent className="ws-proof-again" showCloseButton={false}>
        <DialogTitle>{t.again}</DialogTitle><DialogDescription>{why.replace(/^[^?]*\? /, '')}</DialogDescription>
        <footer>
          <Button autoFocus onClick={onDone}>{t.same}</Button>
          <Button variant="outline" onClick={() => { box.take(oneMore(box, again!.step)); onDone() }}>{t.another}</Button>
          {at ? <a className={buttonVariants({ variant: 'ghost' })} href={at} onClick={onDone}>{t.see}</a> : null}
        </footer>
      </DialogContent>
    </Dialog>
  )
}
function whereOf(box: ReturnType<typeof useBox>, { of, id }: Alike): string | undefined {
  const paid = of === 'payment' ? box.one('payment', id) : undefined
  return paid?.order ? to('orders', paid.order) : paid?.bill ? to('money', paid.bill) : of === 'bill' && box.one('bill', id) ? to('money', id) : of === 'buy' && box.one('buy', id) ? to('buying', id) : undefined
}
