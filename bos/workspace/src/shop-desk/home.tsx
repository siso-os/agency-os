// origin: siso build. The page "Shop" as it opens: the shop as it stands this moment, as a desk or a phone shows it, and beside it what it did today.
import { useMemo, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Pause, Pencil, Store, Trash2 } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { RowMenu, useMedia } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import type { Lang, Site } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { clock, count, go, when } from '../base/words.ts'
import { sumOf } from '../order-rules/order.ts'
import { Things, usePictures, Whom } from '../orders/things.tsx'
import { change } from '../outside/sites.ts'
import { ownPages, webOf } from '../shop/shops.ts'
import { useCopied } from '../doors/use-window.ts'
import { exact, numbered } from '../till/said.ts'
import { dayOf } from './day.ts'
import { Glass, Sizes, Website } from './glass.tsx'
import { put, useSay } from './say.ts'
import { Another, useShops, Which } from './shops.tsx'
import { useGoods } from './use-view.ts'
import { calledOf, goShop, orderedIn, siteAt } from './which.ts'
import { differs, isDraft, liveOf, wornNow } from './worn.ts'
import '../orders/orders.css'

const MOST = 6
export function ShopHome({ slug }: { slug: string | undefined }) {
  const t = useSay(), box = useBox(), house = useHouse(), minute = useNow(60_000), held = useRef(new Map<string, Site>()), { toast } = useToast(), phone = useMedia('(max-width: 900px)'), all = useAll('order'), pictures = usePictures(), more = useShops(), [adds, setAdds] = useState(false)
  useAll('site')
  const site = siteAt(box, slug, held.current), orders = useMemo(() => { void all; return orderedIn(box, site) }, [box, all, site]), langs: Lang[] = site.shop?.langs?.length ? site.shop.langs : [house.lang], [spoken, speak] = useState(langs[0]!), lang = langs.includes(spoken) ? spoken : langs[0]!, [to, show] = useState(''), [narrow, setNarrow] = useState(false), goods = useGoods(site.shop)
  // An order that comes in between two minutes is there at once.
  const now = useMemo(() => { void orders; return Math.max(minute, Date.now()) }, [minute, orders]), day = dayOf(orders, house.currency, house.zone, now), shown = day.orders.length ? day.orders : day.last, [stood] = useState(() => new Set(shown.map((one) => one.id))), rose = day.was ? Math.round((100 * (day.sum - day.was)) / day.was) : 0, waits = isDraft(site) ? differs(liveOf(site), wornNow(site), house.lang).length : 0, web = ownPages(site.shop, lang), server = !!box.source.rules || !!web, address = web ? new URL(web.first, location.href).href : `${webOf(site, location.origin)!}/`, [did, copy] = useCopied(address)
  const remove = () => { box.drop('site', site.id); goShop(undefined); toast({ type: 'info', title: put(more.away, { name: calledOf(site, house) }), action: { label: more.back, onClick: () => { box.put('site', site); goShop(site) } } }) }
  return (
    <div className="ws-shoph">
      <Head title={t.shop}>
        {phone ? null : <Which site={site} />}
        <RowMenu label={t.more} items={[...(server && site.on ? [{ id: 'open', label: t.shop, icon: <ExternalLink aria-hidden="true" />, onSelect: () => { window.open(address, '_blank', 'noopener') } }, { id: 'copy', label: did ? t.copied : t.copy, icon: did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />, onSelect: copy }, ...(web ? [] : [{ id: 'shut', label: t.closeIt, icon: <Pause aria-hidden="true" />, onSelect: () => change(box, site, { on: false }) }])] : []), { id: 'another', label: more.another, icon: <Store aria-hidden="true" />, onSelect: () => setAdds(true) }, ...(site.shop?.slug && !site.on && !orders.length ? [{ id: 'away', label: more.remove, icon: <Trash2 aria-hidden="true" />, onSelect: remove }] : [])]} />
        <Button onClick={() => goShop(site, 'look')}><Pencil aria-hidden="true" />{t.change}</Button>
      </Head>
      {adds ? <Another onClose={() => setAdds(false)} /> : null}
      <div className="ws-shoph-two">
        <div className="ws-shoph-day">
          {phone ? <Which site={site} /> : null}
          <Top figure={exact(day.sum, house.currency)} says={day.orders.length ? `${count(day.orders.length, t.orders)} ${t.today}` : t.none} line={day.orders.length ? <>{put(t.each, { sum: exact(day.each, house.currency) })}{rose ? <><br />{put(rose > 0 ? t.up : t.down, { n: numbered(Math.abs(rose)) })}</> : null}</> : undefined} />
          {!site.on && !web ? <p className="ws-shoph-note"><span>{t.shut}</span><Button variant="outline" size="sm" onClick={() => change(box, site, { on: true })}>{t.openIt}</Button></p> : null}
          {waits ? <p className="ws-shoph-note"><span>{waits === 1 ? t.still1 : put(t.still, { n: waits })}</span><Button variant="outline" size="sm" onClick={() => goShop(site, 'look')}>{t.look}</Button></p> : null}
          {shown.length ? <section><h2>{day.orders.length ? t.list : t.last}</h2><ul>{shown.slice(0, MOST).map((one) => <li key={one.id} data-fresh={(day.orders.length > 0 && !stood.has(one.id)) || undefined}><button type="button" onClick={() => go('orders', one.id)}><Whom who={one.who} none={one.number} under={`${one.number} · ${day.orders.length ? clock(one.at) : when(one.at)}`} /><Things lines={one.lines} pictures={pictures} /><b>{exact(sumOf(one).all, one.currency)}</b></button></li>)}</ul>{day.orders.length > MOST || !day.orders.length ? <button type="button" className="ws-quiet" onClick={() => go('orders')}>{t.all}</button> : null}</section> : null}
        </div>
        <div className="ws-shoph-shop">
          <Sizes narrow={narrow} onNarrow={setNarrow} hide={phone} to={to} goods={goods} onTo={show} web={web} />
          <div className="ws-shopd-glass" data-narrow={(narrow && !phone) || undefined} data-wide={(!narrow && !phone) || undefined}>{web ? <Website title={t.shop} at={to && Object.values(web).includes(to) ? to : web.first} /> : <Glass title={t.shop} site={site} goods={goods} lang={lang} to={to} onTo={(next, tongue) => { show(next); speak(tongue) }} onBuy={() => toast({ type: 'info', title: t.looking })} />}</div>
        </div>
      </div>
    </div>
  )
}
