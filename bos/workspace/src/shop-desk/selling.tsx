// origin: siso build. How the shop sells: what is in it, how it gets there and for how much, and how people pay. The server counts everything
// again when somebody orders, so what stands here is what is charged.
import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, StateNotice } from '@siso-blocks/bos/ui'
import { vnBankBin } from '@siso-blocks/bos'
import { useAll, useBox, useMe } from '../base/box.ts'
import type { Table } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { go, to, words } from '../base/words.ts'
import { sells } from '../till/goods.ts'
import { MOST_DAYS, WAITS_DAYS } from '../order-rules/waits.ts'
import { said, type Pay, type Shopfront, type Way } from '../shop/settings.ts'
import { fill } from '../shop/lib/i18n.ts'
import type { Tab } from './desk.tsx'
import { SupplierStock } from './supplier-stock.tsx'
import { Webhooks } from './webhooks.tsx'
import { newWay, patched, without } from './edit.ts'
import { Away, Choose, Flip, Part, Picture, Price, Say, Typed, Whole } from './parts.tsx'

const useGifts = words({ label: 'Receive company gift quotes and files in Inbox' }, { label: 'Nhận yêu cầu báo giá quà tặng doanh nghiệp và tệp trong Hộp thư' })
const POSES = ['hello', 'think', 'here', 'note'] as const
/** The first picture is there or none is: whoever takes it out takes the shopkeeper away. */
const posed = (was: Shopfront['keeper'], pose: (typeof POSES)[number], picture: string | undefined): Shopfront['keeper'] => {
  if (pose === 'hello') return picture ? { ...was, hello: picture } : undefined
  if (!was) return undefined
  const { [pose]: _out, ...rest } = was; return picture ? { ...was, [pose]: picture } : rest
}
export function Selling(tab: Tab) {
  const owner = isOwner(useMe()), gifts = useGifts()
  const { site, set, house, lang, t, goods } = tab
  const box = useBox(), [cardOn, setCardOn] = useState(false), [badBank, setBadBank] = useState<string | null>(null), tables = useAll('table').filter(sells), shop = site.shop ?? {}, langs = shop.langs?.length ? shop.langs : [house.lang], ways = shop.ways ?? [], pays: Pay[] = shop.pays?.length ? shop.pays : ['delivery', ...(shop.pays ? [] : ['transfer' as const])], areas = shop.areas ?? []
  useEffect(() => { let live = true; void box.source.services?.list().then(({ all }) => { if (live) setCardOn(!!all.find((one) => one.id === 'stripe')?.on) }).catch(() => {}); return () => { live = false } }, [box])
  const way = (one: Way, part: Partial<Way>) => set({ ways: patched(ways, one.id, part) }), pay = (id: Pay, on: boolean) => { const rest = pays.filter((one) => one !== id), next: Pay[] = on ? [...rest, id] : rest; set({ pays: next.length ? next : ['delivery'] }) }, scan = (part: Partial<NonNullable<Shopfront['scan']>>) => { const next = { bin: '', account: '', ...shop.scan, ...part }; set({ scan: next.bin || next.account || next.name ? next : undefined }) }
  const ticked = (table: Table, field: string | undefined) => { const { online: _was, ...rest } = table.sell!; box.patch('table', table.id, { sell: field ? { ...rest, online: field } : rest }) }
  return <>
    <Part title={t.goods} act={tables.length ? <a className="ws-quiet" href={to('till', 'setup')}>{t.columns}</a> : null}>
      {tables.map((table) => { const ticks = table.fields.filter((one) => one.type === 'check'); return <Choose key={table.id} label={table.name} value={table.sell!.online} all={[{ id: undefined, label: t.goodsAll }, ...ticks.map((one) => ({ id: one.id as string | undefined, label: fill(t.goodsTick, { field: one.name }) }))]} onPick={(field) => ticked(table, field)} /> })}
      {tables.length && goods.products.length ? null : <StateNotice kind="empty" title={t.noGoods} why={t.noGoodsWhy} action={<Button size="sm" onClick={() => go('till', 'setup')}>{t.columns}</Button>} />}
      <Flip label={t.ahead} on={!!shop.ahead} onChange={(on) => set({ ahead: on || undefined })} />
      <Flip label={t.whenBack} on={!!shop.back} onChange={(on) => set({ back: on || undefined })} />
      {owner && <Flip label={gifts.label} on={!!shop.giftQuotes} onChange={on => set({ giftQuotes: on || undefined })} />}
      <Flip label={t.canAsk} on={!!shop.ask} onChange={(on) => set({ ask: on || undefined })} /><p className="ws-shopd-none">{t.canAskWhy}</p>
      {shop.ask ? <div className="ws-shopd-keeper" role="group" aria-label={t.keeper}><strong>{t.keeper}</strong><p className="ws-shopd-none">{t.keeperWhy}</p>{POSES.map((pose) => pose !== 'hello' && !shop.keeper ? null : <Picture key={pose} label={t[`keeper_${pose}`]} value={shop.keeper?.[pose]} t={t} onKeep={(picture) => set({ keeper: posed(shop.keeper, pose, picture) })} />)}</div> : null}
      {shop.rings ? null : <><Flip label={t.asks} on={!!shop.asks} onChange={(on) => set({ asks: on ? {} : undefined })} />{shop.asks ? <><Whole label={t.asksDays} value={shop.asks.days} most={MOST_DAYS} or={`${WAITS_DAYS}`} onKeep={(days) => set({ asks: days ? { days } : {} })} /><p className="ws-shopd-none">{t.asksWhy}</p></> : null}</>}
      <Flip label={t.rings} on={!!shop.rings} onChange={(on) => set({ rings: on || undefined })} />
      <Flip label={t.remembers} on={!!shop.remembers} onChange={(on) => set({ remembers: on || undefined })} /><p className="ws-shopd-none">{t.remembersWhy}</p>
      <Choose label={t.langs} value={langs.join()} all={[{ id: 'en', label: 'English' }, { id: 'vi', label: 'Tiếng Việt' }, { id: house.lang === 'vi' ? 'vi,en' : 'en,vi', label: 'English + Tiếng Việt' }]} onPick={(all) => set({ langs: all.split(',') as ('en' | 'vi')[] })} />
    </Part>
    {goods.groups.length ? langs.slice(1).map((other) => { const name = { lang: t[other === 'vi' ? 'inVi' : 'inEn'] }; return <Part key={other} title={fill(t.shelfNames, name)} line={fill(t.shelfNamesWhy, name)}>
      {goods.groups.map((one) => <Say key={one.id} label={one.name} words={shop.shelfNames?.[one.id]} lang={other} onKeep={(words) => { const { [one.id]: _was, ...rest } = shop.shelfNames ?? {}, next = words ? { ...rest, [one.id]: words } : rest; set({ shelfNames: Object.keys(next).length ? next : undefined }) }} />)}
    </Part> }) : null}
    <SupplierStock {...tab} />
    {shop.rings ? null : <>
      <Part title={t.ways} act={<button type="button" className="ws-quiet" onClick={() => set({ ways: [...ways, newWay()] })}><Plus aria-hidden="true" />{t.addWay}</button>}>
        <ul className="ws-shopd-many">{ways.map((one) => { const name = said(one.name, lang) || t.nameless; return <li key={one.id}>
          <Say label={t.wayName} words={one.name} lang={lang} onKeep={(words) => way(one, { name: words ?? {} })} /><Away label={`${t.out}: ${name}`} onClick={() => set({ ways: without(ways, one.id) })} />
          {one.pickup ? null : <div className="ws-shopd-two-up"><Price label={t.price} value={one.price} currency={house.currency} onKeep={(price) => way(one, { price })} /><Price label={t.free} value={one.free} currency={house.currency} onKeep={(free) => way(one, { free })} /></div>}
          <div className="ws-shopd-two-up"><Whole label={`${t.days}, ${t.from}`} value={one.days?.[0]} most={90} onKeep={(from) => way(one, { days: from === undefined ? undefined : [from, Math.max(from, one.days?.[1] ?? from)] })} /><Whole label={t.until} value={one.days?.[1]} most={90} onKeep={(until) => way(one, { days: until === undefined ? undefined : [Math.min(until, one.days?.[0] ?? until), until] })} /></div>
          <Flip label={t.pickup} on={!!one.pickup} onChange={(on) => way(one, { pickup: on || undefined, ...(on ? { price: undefined, free: undefined } : {}) })} />
          {areas.length > 1 && !one.pickup ? <div className="ws-shopd-field"><span>{t.areas}</span><div className="ws-layers" role="group" aria-label={`${name}: ${t.areas}`}>{areas.map((area) => { const only = one.areas ?? areas.map((each) => each.id), on = only.includes(area.id); return <button key={area.id} type="button" aria-pressed={on} onClick={() => { const next = on ? only.filter((each) => each !== area.id) : [...only, area.id]; if (next.length) way(one, { areas: next.length === areas.length ? undefined : next }) }}>{said(area.name, lang) || t.nameless}</button> })}</div></div> : null}
        </li> })}</ul>
        {ways.length ? null : <p className="ws-shopd-none">{t.none}</p>}
        <Whole label={t.closes} value={shop.closes} most={23} or="18" onKeep={(closes) => set({ closes })} />
      </Part>
      <Part title={t.pays}>
        <Flip label={t.delivery} on={pays.includes('delivery')} onChange={(on) => pay('delivery', on)} />
        <Flip label={t.transfer} on={pays.includes('transfer')} onChange={(on) => pay('transfer', on)} />
        <p className="ws-shopd-wire"><b>{t.card_}</b><span>{cardOn ? t.cardOn : t.noCard}</span></p>
        {pays.includes('transfer') ? <>
          <Typed label={t.bank} long value={shop.bank} or={t.bankHint} onKeep={(bank) => set({ bank })} />
          {!shop.bank?.trim() && !(box.pack?.transferQr && shop.scan) ? <p className="ws-shopd-warn" role="status">{t.noBank}</p> : null}
          {box.pack?.transferQr ? <>
            <Typed label={t.bin} value={badBank ?? shop.scan?.bin} onKeep={(raw) => {
              const trimmed = raw?.trim() ?? ''
              if (!trimmed) { setBadBank(null); scan({ bin: '' }); return }
              const bin = vnBankBin(trimmed)
              if (bin) { setBadBank(null); scan({ bin }) }
              else { setBadBank(trimmed); scan({ bin: '' }) }
            }} />
            {badBank !== null || (shop.scan?.bin && !vnBankBin(shop.scan.bin)) ? <p className="ws-shopd-warn" role="status">{t.unknownBank}</p> : null}
            <Typed label={t.account} value={shop.scan?.account} onKeep={(account) => scan({ account: account ?? '' })} />
            <Typed label={t.owner} value={shop.scan?.name} onKeep={(name) => scan({ name })} />
          </> : null}
        </> : null}
      </Part>
    </>}
    {owner && box.source.rules ? <Webhooks site={site} /> : null}
  </>
}
