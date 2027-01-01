// origin: siso build. Who the shop is: whom one rings, where it stands, what it promises, and who answers for it.
import { Plus } from 'lucide-react'
import { TimeBox } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { MARKS, said, type Mark, type Place } from '../shop/settings.ts'
import { DRAWN } from '../shop/ui/kit/own-icon.tsx'
import type { Tab } from './desk.tsx'
import { newArea, patched, roomForArea, without } from './edit.ts'
import { Away, Flip, Part, Picture, Say, Typed } from './parts.tsx'
import { Migration } from './migration.tsx'
import { Where } from './shops.tsx'
import type { T } from './words.ts'

const SIGNS: Record<Mark, keyof T> = { shield: 'shield', truck: 'truck', back: 'back_', help: 'help', store: 'store_', pin: 'pin', paper: 'paper', card: 'card__', gift: 'gift', new: 'new_' }
/** When one can go in: the days, and from when until when. Nothing is said in the shop until somebody says it here. */
function Doors({ hours, t, onKeep }: { hours: Place['hours']; t: T; onKeep: (hours: Place['hours']) => void }) {
  const { lang } = useHouse(), day = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' }); if (!hours) return <button type="button" className="ws-quiet" onClick={() => onKeep({ days: [1, 2, 3, 4, 5], from: '09:00', until: '18:00' })}><Plus aria-hidden="true" />{t.doors}</button>
  const set = (part: Partial<typeof hours>) => onKeep({ ...hours, ...part })
  return <div className="ws-shopd-field"><span>{t.doors}</span><div className="ws-shopd-doors">
    <div role="group" aria-label={t.doors}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <button key={n} type="button" className="ws-quiet" aria-pressed={hours.days.includes(n)} onClick={() => set({ days: hours.days.includes(n) ? hours.days.filter((one) => one !== n) : [...hours.days, n].sort() })}>{day.format(Date.UTC(2024, 0, n))}</button>)}</div>
    <TimeBox aria-label={t.doorsFrom} required value={hours.from} onChange={(event) => { if (event.target.value) set({ from: event.target.value }) }} /><TimeBox aria-label={t.doorsUntil} required value={hours.until} onChange={(event) => { if (event.target.value) set({ until: event.target.value }) }} /><Away label={`${t.out}: ${t.doors}`} onClick={() => onKeep(undefined)} /></div></div>
}
export function Firm(tab: Tab) {
  const { site, set, lang, t } = tab
  const shop = site.shop ?? {}, areas = shop.areas ?? [], places = shop.places ?? [], promises = shop.promises ?? [], links = shop.links ?? [], chats = shop.chats ?? []
  const add = (label: string, onClick: () => void) => <button type="button" className="ws-quiet" onClick={onClick}><Plus aria-hidden="true" />{label}</button>, some = <V,>(all: V[]) => (all.length ? all : undefined)
  return <>
    <Where site={site} set={set} />
    <Migration {...tab} />
    <Part title={t.areas} line={t.areasWhy} act={roomForArea(shop) ? add(t.addArea, () => set({ areas: [...areas, newArea()] })) : null}>
      <ul className="ws-shopd-many">{areas.map((one) => <li key={one.id}><Say label={t.areaName} words={one.name} lang={lang} onKeep={(name) => set({ areas: patched(areas, one.id, { name: name ?? {} }) })} /><Away label={`${t.out}: ${said(one.name, lang) || t.nameless}`} onClick={() => set({ areas: some(without(areas, one.id)) })} /><Typed label={t.number} kind="tel" value={one.phone} onKeep={(phone) => set({ areas: patched(areas, one.id, { phone }) })} /></li>)}</ul>
      {areas.length ? null : <p className="ws-shopd-none">{t.none}</p>}
      <Typed label={t.hours} value={shop.hours} or="9:00–18:00" onKeep={(hours) => set({ hours })} />
    </Part>
    <Part title={t.shops} act={add(t.addShop, () => set({ places: [...places, { id: newId(), name: {}, address: '' }] }))}>
      <ul className="ws-shopd-many">{places.map((one) => <li key={one.id}><Say label={t.shopName} words={one.name} lang={lang} onKeep={(name) => set({ places: patched(places, one.id, { name: name ?? {} }) })} /><Away label={`${t.out}: ${said(one.name, lang) || t.nameless}`} onClick={() => set({ places: some(without(places, one.id)) })} /><Typed label={t.address} value={one.address} onKeep={(address) => set({ places: patched(places, one.id, { address: address ?? '' }) })} />{one.store ? null : <><Picture label={t.placePhoto} value={one.picture} t={t} onKeep={(picture) => set({ places: patched(places, one.id, { picture }) })} />{one.picture ? <Picture label={t.placeEvening} value={one.pictureEvening} t={t} onKeep={(pictureEvening) => set({ places: patched(places, one.id, { pictureEvening }) })} /> : null}<Doors hours={one.hours} t={t} onKeep={(hours) => set({ places: patched(places, one.id, { hours }) })} /></>}<Flip label={t.store} on={!!one.store} onChange={(on) => set({ places: patched(places, one.id, { store: on || undefined }) })} /></li>)}</ul>
      {places.length ? null : <p className="ws-shopd-none">{t.none}</p>}
    </Part>
    <Part title={t.promises} act={add(t.addPromise, () => set({ promises: [...promises, { id: newId(), mark: 'shield', title: {} }] }))}>
      <ul className="ws-shopd-many">{promises.map((one) => <li key={one.id}><Say label={t.promise} words={one.title} lang={lang} onKeep={(title) => set({ promises: patched(promises, one.id, { title: title ?? {} }) })} /><Away label={`${t.out}: ${said(one.title, lang) || t.nameless}`} onClick={() => set({ promises: some(without(promises, one.id)) })} />
        <Say label={t.note} words={one.note} lang={lang} onKeep={(note) => set({ promises: patched(promises, one.id, { note }) })} /><Say label={t.text} words={one.text} lang={lang} long onKeep={(text) => set({ promises: patched(promises, one.id, { text }) })} />
        <div className="ws-shopd-signs" role="group" aria-label={t.sign}>{MARKS.map((mark) => { const Sign = DRAWN[mark]; return <button key={mark} type="button" className="ws-quiet" aria-pressed={one.mark === mark} aria-label={t[SIGNS[mark]]} title={t[SIGNS[mark]]} onClick={() => set({ promises: patched(promises, one.id, { mark }) })}><Sign aria-hidden="true" /></button> })}</div></li>)}</ul>
      {promises.length ? null : <p className="ws-shopd-none">{t.none}</p>}
    </Part>
    <Part title={t.links} act={add(t.addLink, () => set({ links: [...links, { id: newId(), label: {}, href: '' }] }))}>
      <ul className="ws-shopd-many">{links.map((one) => <li key={one.id}><Say label={t.label} words={one.label} lang={lang} onKeep={(label) => set({ links: patched(links, one.id, { label: label ?? {} }) })} /><Away label={`${t.out}: ${said(one.label, lang) || t.nameless}`} onClick={() => set({ links: some(without(links, one.id)) })} /><Typed label={t.href} kind="url" value={one.href} or="https://" onKeep={(href) => set({ links: patched(links, one.id, { href: href ?? '' }) })} /><Flip label={t.policy} on={one.group === 'policy'} onChange={(on) => set({ links: patched(links, one.id, { group: on ? 'policy' : undefined }) })} /></li>)}</ul>
    </Part>
    <Part title={t.chats} act={add(t.addChat, () => set({ chats: [...chats, { id: newId(), name: '', href: '' }] }))}>
      <ul className="ws-shopd-many">{chats.map((one) => <li key={one.id}><Typed label={t.chatName} value={one.name} onKeep={(name) => set({ chats: patched(chats, one.id, { name: name ?? '' }) })} /><Away label={`${t.out}: ${one.name || t.nameless}`} onClick={() => set({ chats: some(without(chats, one.id)) })} /><Typed label={t.href} kind="url" value={one.href} or="https://" onKeep={(href) => set({ chats: patched(chats, one.id, { href: href ?? '' }) })} /></li>)}</ul>
    </Part>
    <Part title={t.seller}><Typed label={t.seller} hide long value={shop.seller} or={t.sellerHint} onKeep={(seller) => set({ seller })} /></Part>
  </>
}
