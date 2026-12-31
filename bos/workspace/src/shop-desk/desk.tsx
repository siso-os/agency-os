// origin: siso build. The page "Shop": the shop on the web, changed while looking at it. On the left what can be changed, beside it the shop
// itself as it stands this moment. The address says where one is: shop/front, shop/rooms/<room>/<place>.
import { useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Eye, Pencil } from 'lucide-react'
import { Button, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { TabPanel, Tabs, useMedia } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { DoLink } from '../base/do.tsx'
import type { House, Lang, Site } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { change } from '../outside/sites.ts'
import { useCopied } from '../doors/use-window.ts'
import { OnOff } from '../outside/ways.tsx'
import type { Goods } from '../shop/goods.ts'
import { WORN, type Shopfront } from '../shop/settings.ts'
import { faceOf, shopsOf, webOf } from '../shop/shops.ts'
import { Draft } from './draft.tsx'
import { setShop } from './edit.ts'
import { Firm } from './firm.tsx'
import { FirstPage } from './front.tsx'
import { Glass, oneOf, Sizes } from './glass.tsx'
import { ShopHome } from './home.tsx'
import { Look } from './look.tsx'
import { OwnFront, ownOf } from './own.tsx'
import { Rooms } from './rooms.tsx'
import { Selling } from './selling.tsx'
import { useSay } from './say.ts'
import { useGoods } from './use-view.ts'
import { calledOf, goShop, readPath, siteAt } from './which.ts'
import { useT, type T } from './words.ts'
import { dressed, work, wornNow, wornPart } from './worn.ts'
import '../outside/outside.css'
import './desk.css'

export interface Tab { site: Site; house: House; goods: Goods; lang: Lang; t: T; path: string[]; set: (part: Partial<Shopfront>) => void; setSite: (part: Partial<Site>) => void; /** Shows this page of the shop beside it. */ onSee: (to: string) => void; /** Brings this section of the page into sight. */ onSpot: (id: string) => void }
const TABS = ['look', 'front', 'rooms', 'sell', 'firm'] as const
type TabId = (typeof TABS)[number]
const PARTS: Record<TabId, (tab: Tab) => React.ReactNode> = { look: Look, front: FirstPage, rooms: Rooms, sell: Selling, firm: Firm }

export default function ShopDesk({ path }: { path: string[] }) { const { slug, rest } = readPath(path); return TABS.some((one) => one === rest[0]) ? <Desk key={slug ?? ''} slug={slug} path={rest} /> : <ShopHome key={slug ?? ''} slug={slug} /> }
function Desk({ slug, path: [first, ...path] }: { slug: string | undefined; path: string[] }) {
  const s = useSay()
  const t = useT(), box = useBox(), house = useHouse(), phone = useMedia('(max-width: 900px)'), held = useRef(new Map<string, Site>()), { toast } = useToast(), [narrow, setNarrow] = useState(false), [seeing, setSeeing] = useState(false)
  useAll('site')
  // What is worn is changed on a draft while the shop is open; whatever else is set holds at once.
  const real = siteAt(box, slug, held.current), drafts = real.on || !!real.next, site = drafts ? dressed(real, wornNow(real)) : real, own_ = !!ownOf(site.shop), shop = site.shop ?? {}, langs: Lang[] = shop.langs?.length ? shop.langs : [house.lang], goods = useGoods(shop), tab = TABS.find((one) => one === first && !(own_ && one === 'rooms')) ?? 'look', key = [tab, ...path].join('/')
  const [spoken, setSpoken] = useState<Lang>(langs[0]!), lang = langs.includes(spoken) ? spoken : langs[0]!, [went, setWent] = useState<{ for: string; to: string } | null>(null), to = went?.for === key ? went.to : startOf(tab, path, goods), show = (next: string) => setWent({ for: key, to: next })
  const server = !!box.source.rules, address = `${webOf(real, location.origin)!}/`, [did, copy] = useCopied(address), Now = tab === 'front' && own_ ? OwnFront : PARTS[tab], [spot, setSpot] = useState<{ id: string } | null>(null)
  const wear = (part: Partial<Shopfront>, more: Partial<Pick<Site, 'look' | 'mode'>> = {}) => { box.together(() => { if (!box.one('site', real.id)) box.put('site', real); work(box, real.id, (now) => ({ ...now, ...more, shop: wornPart(now.shop, part) })) }) }
  const own = { site, house: faceOf(house, shop), goods, lang, t, path, onSpot: (id: string) => setSpot({ id }),
    set: (part: Partial<Shopfront>) => { if (!drafts) { setShop(box, real, part); return } const [worn, rest] = apart(part); if (Object.keys(rest).length) setShop(box, real, rest); if (Object.keys(worn).length) wear(worn) },
    setSite: (part: Partial<Site>) => { if (drafts && ('look' in part || 'mode' in part)) wear({}, part); else change(box, real, part) }, onSee: show }
  return (
    <div className="ws-shopd" data-see={(phone && seeing) || undefined}>
      <Head title={shopsOf(box).length > 1 ? calledOf(real, house) : t.title}>{server && site.on ? <DoLink icon={<ExternalLink aria-hidden="true" />} label={t.open} href={address} target="_blank" rel="noopener" /> : null}<Button variant="outline" onClick={() => goShop(real)}>{s.done}</Button></Head>
      <div className="ws-shopd-bar">
        <OnOff name={t.title} on={site.on} onChange={(on) => change(box, real, { on })} />
        <p>{!server ? t.here : site.on ? <button type="button" className="ws-quiet" onClick={copy}>{did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{did ? t.copied : t.copy}</button> : t.shut}</p>
        {langs.length > 1 ? <div className="ws-layers" role="group" aria-label={t.tongue}>{langs.map((one) => <button key={one} type="button" aria-pressed={one === lang} onClick={() => setSpoken(one)}>{one === 'vi' ? 'Tiếng Việt' : 'English'}</button>)}</div> : null}
        <span className="ws-shopd-tools">
          {phone ? <button type="button" className="ws-quiet" aria-pressed={seeing} onClick={() => setSeeing(!seeing)}>{seeing ? <Pencil aria-hidden="true" /> : <Eye aria-hidden="true" />}{seeing ? t.change : t.see}</button>
            : null}
        </span>
      </div>
      <Draft site={real} />
      <div className="ws-shopd-two">
        <div className="ws-shopd-side"><Tabs label={t.parts} value={tab} onValueChange={(next) => goShop(real, next)} items={TABS.filter((id) => !(own_ && id === 'rooms')).map((id) => ({ value: id, label: t[id] }))}><TabPanel value={tab}><div className="ws-shopd-panel" key={key}><Now {...own} /></div></TabPanel></Tabs></div>
        <div className="ws-shopd-see"><Sizes narrow={narrow} onNarrow={setNarrow} hide={phone} to={to} goods={goods} onTo={show} /><div className="ws-shopd-glass" data-narrow={(narrow && !phone) || undefined} data-wide={(!narrow && !phone) || undefined}>{goods.products.length || tab !== 'sell' ? <Glass title={t.see} site={site} goods={goods} lang={lang} to={to} spot={spot} onTo={(next, tongue) => { show(next); setSpoken(tongue) }} onBuy={() => toast({ type: 'info', title: t.buying, ...(server ? { description: t.buyingWhy } : {}) })} /> : <StateNotice kind="empty" title={t.noGoods} why={t.noGoodsWhy} />}</div></div>
      </div>
    </div>
  )
}
/** Which page of the shop stands beside what somebody changes. */
function startOf(tab: TabId, [room, spot]: string[], goods: Goods): string {
  if (tab === 'rooms' && room) return `?${new URLSearchParams({ room, ...(spot ? { at: spot } : {}) })}`
  return tab === 'sell' ? oneOf(goods) ?? '' : ''
}
/** What is worn, and what is not. */
const apart = (part: Partial<Shopfront>) => { const is = (key: string) => (WORN as readonly string[]).includes(key), all = Object.entries(part); return [Object.fromEntries(all.filter(([key]) => is(key))), Object.fromEntries(all.filter(([key]) => !is(key)))] as [Partial<Shopfront>, Partial<Shopfront>] }
