// origin: a partner's screen, taken over as code and set on the box. Something comes back: how many of each, the usual reasons as buttons, how the money
// goes back, and at the foot how much. A faulty thing does not go back on the shelf by itself.
import { lineColour, leftOf, shelved, wayWords } from '../order-rules/api.ts'
import { moneyBack, takeBack, type Sale, stopSays } from '../order-rules/door.ts'
import { useState } from 'react'
import { ActionFoot, Chips } from '@siso-blocks/bos/desk'
import { Button, Input, QuantityStepper, SegmentedControl, StateNotice, Switch, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { PayWay } from '../base/model.ts'
import { usePhone } from '../base/turn.ts'
import { Two } from '../base/list.tsx'
import { go } from '../base/words.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { useDrawer } from '../till/use.ts'
import { cameThrough, useDesk } from './desk-words.ts'
import { usePictures } from './things.tsx'

const WAYS = ['cash', 'transfer', 'card'] as const
export function SlipOpen({ sale, onDone }: { sale: Sale; /** Where to go once it is written: the bill, where nothing else is said. */ onDone?: () => void }) {
  const box = useBox(), phone = usePhone(), pictures = usePictures(), t = useDesk(), { lang } = useHouse(), { toast } = useToast(), drawer = useDrawer(), order = sale.pot.order!, names = { ...wayWords(lang), credit: t.keepIt }, [counts, setCounts] = useState<Record<string, number>>({}), [why, setWhy] = useState(''), [way, setWay] = useState<PayWay | 'credit'>(() => { const paid = sale.pot.entries.findLast((one) => one.dir === 'in')?.way; return WAYS.find((one) => one === paid) ?? 'cash' }), [shelf, setShelf] = useState<boolean>()
  const lines = order.lines.filter((one) => leftOf(order, one) > 0), some = lines.flatMap((one) => (counts[one.id] ? [{ line: one.id, count: counts[one.id]! }] : [])), sum = moneyBack(box, order.id, some), stocked = lines.some((one) => counts[one.id] && shelved(box, one)), onShelf = shelf ?? why !== t.broken
  if (order.state !== 'over') return <StateNotice kind="empty" title={t.slipEarly} />
  if (!lines.length) return <StateNotice kind="empty" title={t.slipNone} />
  const make = () => { const stop = takeBack(box, order.id, some, { why, way, shelf: stocked && onShelf, ...(drawer?.currency === order.currency ? { drawer: drawer.id } : {}) }); if (stop) toast({ type: 'error', title: stopSays(stop, lang) }); else { toast({ type: 'success', title: fill(way === 'credit' ? t.keptDone : t.slipDone, { sum: exact(sum, order.currency) }) }); if (onDone) onDone(); else go('orders', 'bills', order.id) } }
  return (
    <div className="ws-sale-one">
      <p className="ws-sale-soft">{fill(t.cameBy, { channel: cameThrough(box, order, sale.channel, lang) })}</p>
      <ul className="ws-sale-back">{lines.map((one) => { const most = leftOf(order, one); return <li key={one.id}><Two {...(pictures(one.stock) === undefined ? {} : { picture: pictures(one.stock)! })} top={[one.words, lineColour(order, one)].filter(Boolean).join(' · ')} under={fill(t.sold, { n: numbered(most) })} /><QuantityStepper size={phone ? 'lg' : 'sm'} hideLabel label={one.words} value={counts[one.id] ?? 0} min={0} max={most} onValueChange={(n) => setCounts((was) => ({ ...was, [one.id]: Math.max(0, Math.min(most, n)) }))} /></li> })}</ul>
      <div className="ws-sale-why"><label htmlFor="ws-sale-why"><b>{t.why}</b> {t.needed}</label><Input id="ws-sale-why" autoComplete="off" placeholder={t.whyHint} value={why} onChange={(event) => setWhy(event.target.value)} /><Chips label={t.why} value={why} onValueChange={setWhy} options={[t.minded, t.broken, t.wrong].map((value) => ({ value, label: value }))} /></div>
      <SegmentedControl label={t.paying} value={way} onValueChange={(next) => setWay(next as PayWay | 'credit')} options={[...WAYS, ...(order.row ? ['credit' as const] : [])].map((value) => ({ value, label: names[value] }))} />
      {stocked ? <Switch label={t.shelf} checked={onShelf} onCheckedChange={(on: boolean) => setShelf(on)} /> : null}
      <ActionFoot stick label={way === 'credit' ? t.keptSum : fill(t.backSum, { way: names[way].toLowerCase() })} value={exact(sum, order.currency)}><Button disabled={!some.length || !why.trim()} onClick={make}>{t.makeSlip}</Button></ActionFoot>
    </div>
  )
}
