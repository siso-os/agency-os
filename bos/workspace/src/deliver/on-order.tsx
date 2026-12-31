// origin: siso build. On the page of an order: its parcel and how far that is, and of an order from a marketplace what the marketplace keeps and what comes to us.
import { Package } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useHouse } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { placeOf } from './day.ts'
import { MARKET_NAMES, type Market } from './market-words.ts'
import { moneyOf, payoutOf } from './market.ts'
import { carrierOf, isAlive, ownName } from './parcel.ts'
import { State } from './parts.tsx'
import { fill, moneySays, useT } from './say.ts'
import { useMoney } from './use.ts'
import './on-order.css'

export function OnOrder({ order }: { order: Order }) {
  const t = useT(), house = useHouse(), money = useMoney(), parcels = useAll('parcel').filter((one) => one.order === order.id).sort((a, z) => z.at - a.at), open = order.state === 'confirmed' || order.state === 'ready', makes = open && !order.market && !!placeOf(order) && !parcels.some(isAlive), { market } = order, name = market ? (MARKET_NAMES[market.at as Market] ?? market.at) : ''
  const who = (id: string) => (id === 'own' ? ownName(house.lang, carrierOf(house, id).name) : carrierOf(house, id).name)
  return (
    <>
      {parcels.length || makes ? <section className="ws-dlv-with"><h2>{t.ship}</h2>
        {parcels.length ? <ul>{parcels.map((one) => <li key={one.id}><a href={to('deliver', 'at', one.id)}><State one={one} /><small>{[who(one.carrier), one.code ?? one.number].join(' · ')}</small></a></li>)}</ul> : null}
        {makes ? <Button size="sm" variant="outline" onClick={() => go('deliver', 'make', order.id)}><Package aria-hidden="true" />{t.make}</Button> : null}
      </section> : null}
      {market ? <section className="ws-dlv-with"><h2>{name}</h2>
        <p>{market.id} · {fill(t.marketSays, { who: name, what: market.said })}</p>
        <dl>{moneyOf(order).map((one) => <div key={one.what}><dt>{moneySays(house.lang, one.what)}</dt><dd>{money(one.cents, order.currency)}</dd></div>)}<div data-all=""><dt>{t.payout}</dt><dd>{money(payoutOf(order), order.currency)}</dd></div></dl>
      </section> : null}
    </>
  )
}
