// origin: a partner's screen, drawn in our own hand. The files that were read in: whose, what came of each, and how many lines still wait for somebody.
import { FileSpreadsheet, Store, Truck } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { Report } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { MARKET_NAMES, type Market } from './market-words.ts'
import { carrierOf, ownName } from './parcel.ts'
import { openIn, tally } from './report.ts'
import { day, fill, useReview, useT } from './say.ts'
import { useMoney } from './use.ts'

export function useWhose() { const house = useHouse(); return ({ of, from }: Pick<Report, 'of' | 'from'>) => (of === 'carrier' ? (from === 'own' ? ownName(house.lang, carrierOf(house, from).name) : carrierOf(house, from).name) : MARKET_NAMES[from as Market] ?? from) }
export function Files() {
  const r = useReview(), t = useT(), all = useAll('report'), whose = useWhose(), money = useMoney(), list = [...all].sort((a, z) => z.at - a.at)
  if (!list.length) return <Nothing under scene="reading-room" title={t.noFiles} line={t.noFilesLine}><Button onClick={() => go('deliver', 'read')}>{t.read}</Button></Nothing>
  return (
    <ul className="ws-dlv-files">{list.map((one) => { const ready = one.lines.some(line => line.is === 'ready'), open = openIn(one).length, { came, right, moved } = tally(one.lines), Mark = one.of === 'carrier' ? Truck : one.of === 'orders' ? FileSpreadsheet : Store
      return <li key={one.id}><a href={to('deliver', 'files', one.id)}><Two mark={<Mark />} top={`${whose(one)}, ${{ carrier: t.carrierPays, orders: t.orderFile.toLowerCase(), payout: t.payoutShort }[one.of]}`} under={`${one.file} · ${day(one.on)}`} /><span className="ws-dlv-end"><b>{one.of === 'orders' ? fill(t.ordersMany, { n: right + moved }) : came ? money(came, one.currency) : fill(t.movedMany, { n: moved })}</b><small className={open ? 'text-warn' : undefined}>{open ? fill(t.openOne, { n: open }) : ready ? r.ready : t.done}</small></span></a></li> })}</ul>
  )
}
