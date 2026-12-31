// origin: siso build. Their own page as they see it, drawn from the same words the server sends them. It is a picture: no script runs in it and nothing is sent.
import { useState } from 'react'
import { SegmentedControl } from '@siso-blocks/bos/ui'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { wornTag } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { dayKey } from '../fields/values.ts'
import { frontOf, isPartner, ordersOf, placesOf, pricesOf, sentOf, statementOf } from './mine.ts'
import css from './page.css?raw'
import { useFirmT } from './firm-say.ts'
import { useT } from './say.ts'
import { frontSheet, ordersSheet, pricesSheet, sentSheet, statementSheet, type On } from './sheet.ts'

const TABS = ['front', 'orders', 'prices', 'statement', 'sent'] as const
/** One of those pages in a window of its own. */
export function Shown({ title, html, className }: { title: string; html: string; className?: string }) {
  const house = useHouse()
  return <iframe className={className} title={title} sandbox="" srcDoc={`<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${house.mode}"`}><head><meta charset="utf-8"><style>${tokens}${looks}${css}body{margin:0}</style></head><body inert>${html}</body></html>`} />
}
export function Look({ row }: { row: string }) {
  const box = useBox(), t = { ...useT(), sent: useFirmT().partner }, house = useHouse(), [tab, setTab] = useState<(typeof TABS)[number]>('front'); useAll('order'); useAll('payment'); useAll('accord'); useAll('buyer'); useAll('bill')
  const on: On = { house, href: (to) => `#${to}`, origin: location.origin, sends: isPartner(box, row) }, day = new Date(); day.setMonth(day.getMonth() - 3)
  const { html } = tab === 'front' ? frontSheet(on, frontOf(box, row)) : tab === 'orders' ? ordersSheet(on, ordersOf(box, row)) : tab === 'prices' ? pricesSheet(on, pricesOf(box, row, ''), '', house.currency, { places: placesOf(box, row) }) : tab === 'sent' && on.sends ? sentSheet(on, sentOf(box, row)!) : statementSheet(on, statementOf(box, row, dayKey(day.getTime())), 3)
  return <div className="ws-trade-look"><SegmentedControl label={t.page} value={tab} onValueChange={(next) => setTab(next as typeof tab)} options={TABS.filter((id) => id !== 'sent' || on.sends).map((id) => ({ value: id, label: t[id] }))} /><Shown title={t.page} html={html} /></div>
}
