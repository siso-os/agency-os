// origin: siso build. The first page of the shop: its words, its photo, and which parts stand on it in which order.
import type { Tab } from './desk.tsx'
import { useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { roomOf } from '../shop/room.ts'
import { homeOf, moved, patched } from './edit.ts'
import { Flip, Part, Picture, Say, Typed, UpDown } from './parts.tsx'

export function FirstPage({ site, set, house, lang, t, goods }: Tab) {
  const shop = site.shop ?? {}, parts = homeOf(shop), room = (shop.scenes ?? []).some((one) => !one.off && roomOf(goods, one)), nameOf = (id: (typeof parts)[number]['id']) => t[id === 'top' && room ? 'topRoom' : id]
  const owner = isOwner(useMe())
  const update = (part: { synonyms?: string; ignore?: string }) => set({ searchWords: { ...shop.searchWords, [lang]: { ...shop.searchWords?.[lang], ...part } } })
  return <>
    <Part title={t.top} line={room ? t.topWhy : undefined}>
      <Say label={t.bigWords} words={shop.title} lang={lang} onKeep={(title) => set({ title })} />
      <Say label={t.line} words={shop.line} lang={lang} long onKeep={(line) => set({ line })} />
      <Picture label={t.cover} value={shop.cover} t={t} onKeep={(cover) => set({ cover })} />
      <Say label={t.tagline} words={shop.tagline} lang={lang} or={house.line} onKeep={(tagline) => set({ tagline })} />
    </Part>
    <Part title={t.order}>
      <ol className="ws-shopd-list">{parts.map((one, n) => <li key={one.id} data-off={one.off || undefined}><Flip hide label={`${t.shown}: ${nameOf(one.id)}`} on={!one.off} onChange={(on) => set({ home: patched(parts, one.id, { off: on ? undefined : true }) })} /><b>{nameOf(one.id)}</b><UpDown name={nameOf(one.id)} first={!n} last={n === parts.length - 1} t={t} onMove={(by) => set({ home: moved(parts, one.id, by) })} /></li>)}</ol>
    </Part>
    <Part title={t.popular} line={t.popularWhy}>
      <Typed label={t.popular} hide long value={shop.popular?.join('\n')} onKeep={(text) => { const all = [...new Set((text ?? '').split('\n').map((one) => one.trim()).filter(Boolean))].slice(0, 8); set({ popular: all.length ? all : undefined }) }} />
      {owner && <><Typed label={t.synonyms} long value={shop.searchWords?.[lang]?.synonyms} onKeep={(synonyms) => update({ synonyms })} />
      <Typed label={t.ignore} value={shop.searchWords?.[lang]?.ignore} onKeep={(ignore) => update({ ignore })} /></>}
    </Part>
  </>
}
