// origin: siso build. Our short links: how often each was pressed and what it brought, its code to print, and a new one in a few words.
import { useState } from 'react'
import { Copy, Printer } from 'lucide-react'
import { TrendPlot } from '@siso-blocks/bos'
import { Button, Field, Input, StatusBadge, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { DataTable, Drawer, EmptyLine, MoreMenu, PickOne } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { newId, type Net, type Route, type RouteFor } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { NAMED } from '../marketing/adverts/said.ts'
import { addDays } from '../marketing/adverts/stats.ts'
import { short } from '../marketing/adverts/use-work.ts'
import { dayShort } from '../marketing/dates.ts'
import { NETS } from '../marketing/post.ts'
import { useToday } from '../marketing/use.ts'
import { sumOf } from '../order-rules/order.ts'
import { Code, printCode } from '../outside/ways.tsx'
import { useCopied } from '../doors/use-window.ts'
import { chatAt } from './chat.ts'
import { FORS, newCode, pathOf, routeHref, tapsIn, wrongRoute } from './route.ts'
import { useByRoute } from './use.ts'
import { fill, useCameWords, type CameWords } from './words.ts'
import './came.css'

const whole = (code: string) => new URL(routeHref(code), location.origin).href
const leadsTo = (t: CameWords, one: Pick<Route, 'to'>) => (one.to === 'chat' ? t.toChat : /^\/s\/?$/.test(one.to) ? t.toShop : decodeURI(one.to.split('?')[0]!))

export function Links({ id, may }: { id: string | undefined; may: boolean }) {
  const t = useCameWords(), routes = useAll('route'), house = useHouse(), today = useToday(), by = useByRoute(), from = addDays(today, -27), one = routes.find((each) => each.id === id), shut = () => go('posts', 'links'), sold = (which: string) => (by.get(which) ?? []).reduce((n, each) => n + (each.currency === house.currency ? sumOf(each).all : 0), 0)
  const list = [...routes].sort((a, z) => Number(!!a.off) - Number(!!z.off) || tapsIn(z, from) - tapsIn(a, from) || z.at - a.at)
  return <>
    {list.length ? <DataTable label={t.links} maxHeight="none" memoryKey="came-links" rows={list} rowKey={(each) => each.id} columnFilters={false} onOpen={(each) => go('posts', 'links', each.id)} empty={{ title: t.noLinks }} columns={[
      { id: 'name', header: t.link, value: (each) => each.name, cell: (each) => <Two top={each.name} under={[each.off ? t.off : '', t[`f_${each.for}`], leadsTo(t, each)].filter(Boolean).join(' · ')} /> },
      { id: 'taps', header: t.taps28, numeric: true, value: (each) => tapsIn(each, from), cell: (each) => formatNumber(tapsIn(each, from)) },
      { id: 'orders', header: t.orders, numeric: true, phone: 'end', value: (each) => by.get(each.id)?.length ?? 0, cell: (each) => <b>{formatNumber(by.get(each.id)?.length ?? 0)}</b> },
      { id: 'sold', header: t.sold, numeric: true, priority: 2, value: (each) => sold(each.id), cell: (each) => (sold(each.id) ? short(sold(each.id), house.currency) : '–') },
    ]} /> : <Nothing scene="sorting-letters" under title={t.noLinks} line={t.noLinksWhy}>{may ? <Button variant="outline" onClick={() => go('posts', 'links', 'new')}>{t.newLink}</Button> : null}</Nothing>}
    <Drawer open={id !== undefined} onClose={shut} title={id === 'new' ? t.newLink : one?.name ?? t.link} closeLabel={t.close}>{id === 'new' ? (may ? <Make routes={routes} onDone={(made) => go('posts', 'links', made)} /> : null) : one ? <One key={one.id} one={one} may={may} today={today} orders={by.get(one.id)?.length ?? 0} sold={sold(one.id)} onGone={shut} /> : id ? <EmptyLine>{t.linkGone}</EmptyLine> : null}</Drawer>
  </>
}

function One({ one, may, today, orders, sold, onGone }: { one: Route; may: boolean; today: string; orders: number; sold: number; onGone: () => void }) {
  const t = useCameWords(), box = useBox(), house = useHouse(), { toast } = useToast(), href = whole(one.code), [did, copy] = useCopied(href), from = addDays(today, -27), days = Array.from({ length: 28 }, (_, n) => { const day = addDays(from, n); return { day, taps: one.taps?.[day] ?? 0 } }), some = days.some((each) => each.taps), all = tapsIn(one), advert = box.one('advert', one.advert)
  const drop = () => { box.drop('route', one.id); onGone(); toast({ type: 'success', title: fill(t.dropped, { name: one.name }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return <div className="ws-came-one">
    <div className="ws-came-line"><span>{[t[`f_${one.for}`], advert?.name, one.net ? NAMED[one.net] : ''].filter(Boolean).join(' · ')}</span><span>{one.off ? <StatusBadge tone="quiet">{t.off}</StatusBadge> : null}{may ? <MoreMenu items={[{ id: 'off', label: one.off ? t.open : t.shut, onSelect: () => { box.patch('route', one.id, { off: one.off ? undefined : true }) } }, ...(all ? [] : [{ id: 'drop', label: t.drop, onSelect: drop }])]} /> : null}</span></div>
    {all ? <Top figure={formatNumber(tapsIn(one, from))} says={t.taps28} line={[fill(t.allTime, { taps: formatNumber(all), orders: formatNumber(orders) }), sold ? `${t.sold} ${short(sold, house.currency)}.` : ''].filter(Boolean).join(' ')} /> : null}
    {some ? <TrendPlot label={`${one.name}: ${t.taps}`} as="line" rows={days} x="day" sayX={dayShort} height={140} format={(n) => formatNumber(Number(n))} series={[{ key: 'taps', label: t.taps }]} /> : null}
    <div className="ws-came-code"><Code text={href} /><span><b>{href.replace(/^https?:\/\//, '')}</b><small>{t.leads}: {leadsTo(t, one)}</small></span></div>
    <div className="ws-came-acts"><Button onClick={copy}><Copy aria-hidden="true" />{did ? t.copied : t.copy}</Button><Button variant="outline" onClick={(event) => { const svg = (event.currentTarget.closest('.ws-came-one')?.querySelector('.ws-came-code svg') as SVGElement | null)?.outerHTML; if (svg) printCode(house.name, t.scan, svg, house.lang) }}><Printer aria-hidden="true" />{t.print}</Button></div>
    <p className="ws-came-small">{one.off ? t.offWhy : one.to === 'chat' && !chatAt(box, one.code) ? t.noChat : t.counted}</p>
  </div>
}

function Make({ routes, onDone }: { routes: Route[]; onDone: (id: string) => void }) {
  const t = useCameWords(), box = useBox(), adverts = useAll('advert').filter((one) => !one.off), [name, setName] = useState(''), [what, setWhat] = useState<RouteFor>('post'), [where, setWhere] = useState<'shop' | 'chat' | 'page'>('shop'), [page, setPage] = useState(''), [advert, setAdvert] = useState(''), [net, setNet] = useState(''), [tried, setTried] = useState(false)
  const to = where === 'shop' ? '/s/' : where === 'chat' ? 'chat' : pathOf(page, [location.host]) ?? '', made: Route = { id: newId(), code: newCode(), name: name.trim(), to, for: what, ...(what === 'advert' && advert ? { advert } : {}), ...(what === 'post' && net ? { net: net as Net } : {}), by: box.me, at: Date.now() }, wrong = wrongRoute(made, routes)
  return <form className="ws-came-make" onSubmit={(event) => { event.preventDefault(); setTried(true); if (wrong) return; box.put('route', made); onDone(made.id) }}>
    <Field label={t.name} {...(tried && wrong === 'name' ? { error: t.name } : {})}>{(p) => <Input {...p} value={name} maxLength={100} autoFocus placeholder={t.nameLike} onChange={(event) => setName(event.target.value)} />}</Field>
    <PickOne plain showLabel label={t.forWhat} value={what} onChange={(value) => setWhat(value as RouteFor)} options={FORS.map((each) => ({ value: each, label: t[`f_${each}`] }))} />
    {what === 'advert' && adverts.length ? <PickOne plain showLabel label={t.whichAdvert} value={advert} onChange={setAdvert} options={[{ value: '', label: t.noOne }, ...adverts.map((one) => ({ value: one.id, label: one.name }))]} /> : null}
    {what === 'post' ? <PickOne plain showLabel label={t.whichNet} value={net} onChange={setNet} options={[{ value: '', label: t.noOne }, ...NETS.map((one) => ({ value: one, label: NAMED[one] }))]} /> : null}
    <PickOne plain showLabel label={t.where} value={where} onChange={(value) => setWhere(value as typeof where)} options={[{ value: 'shop', label: t.toShop }, { value: 'chat', label: t.toChat }, { value: 'page', label: t.toPage }]} />
    {where === 'page' ? <Field label={t.paste} help={t.pasteWhy} {...(tried && (wrong === 'to' || wrong === 'far') ? { error: t.badPage } : {})}>{(p) => <Input {...p} value={page} placeholder={`${location.origin}/s/…`} onChange={(event) => setPage(event.target.value)} />}</Field> : null}
    <div className="ws-came-acts"><Button type="submit">{t.make}</Button></div>
  </form>
}
