// origin: siso build. Rooms whose things can be bought: which room, which places in it, and which products can stand on each. A product is
// measured as it is added, so it stands in the room without the white around it.
import { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Star, Trash2 } from 'lucide-react'
import { Button, StateNotice } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { goShop, toShop } from './which.ts'
import { ctxFor } from '../doors/use-window.ts'
import { said, type Scene, type Spot } from '../shop/settings.ts'
import type { Tab } from './desk.tsx'
import { firstOn, linesOf, moved, newScene, newSpot, patched, spotGone, spotWith, thingFirst, thingGone, thingIn, thingWith, without } from './edit.ts'
import { Away, Flip, Part, Photo, Picture, Say, UpDown, Whole } from './parts.tsx'
import { measure } from './use-view.ts'

export function Rooms(tab: Tab) {
  const { site, set, lang, t, path: [id, at] } = tab, scenes = site.shop?.scenes ?? [], scene = scenes.find((one) => one.id === id), spot = scene?.spots.find((one) => one.id === at)
  const make = () => { const next = newScene({ [lang]: t.newRoomName }); set({ scenes: [...scenes, next] }); goShop(site, 'rooms', next.id) }
  if (scene) {
    const put = (next: Scene) => set({ scenes: scenes.map((one) => (one.id === scene.id ? next : one)) })
    return spot ? <OnSpot key={spot.id} {...tab} scene={scene} spot={spot} put={put} /> : <OneRoom {...tab} scene={scene} put={put} scenes={scenes} />
  }
  return <Part title={t.rooms} line={t.roomsWhy} act={<button type="button" className="ws-quiet" onClick={make}><Plus aria-hidden="true" />{t.newRoom}</button>}>
    {scenes.length ? <ol className="ws-shopd-list">{scenes.map((one, n) => <li key={one.id} data-off={one.off || undefined}><Flip hide label={`${t.shown}: ${said(one.title, lang)}`} on={!one.off} onChange={(on) => set({ scenes: patched(scenes, one.id, { off: on ? undefined : true }) })} /><button type="button" className="ws-shopd-in" onClick={() => goShop(site, 'rooms', one.id)}><b>{said(one.title, lang) || t.nameless}</b><ChevronRight aria-hidden="true" /></button><UpDown name={said(one.title, lang)} first={!n} last={n === scenes.length - 1} t={t} onMove={(by) => set({ scenes: moved(scenes, one.id, by) })} /></li>)}</ol>
      : <StateNotice kind="empty" title={t.noRooms} why={t.noRoomsWhy} action={<Button size="sm" onClick={make}>{t.newRoom}</Button>} />}
  </Part>
}
function OneRoom({ site, scene, put, set, scenes, lang, t, goods }: Tab & { scene: Scene; put: (scene: Scene) => void; scenes: Scene[] }) {
  const lines = useMemo(() => new Map(linesOf(goods).map((one) => [one.id, one])), [goods])
  const add = () => { const next = newSpot({ [lang]: t.newPlace }); put({ ...scene, spots: [...scene.spots, next] }); goShop(site, 'rooms', scene.id, next.id) }
  return <>
    <a className="ws-quiet ws-shopd-back" href={toShop(site, 'rooms')}><ChevronLeft aria-hidden="true" />{t.back}</a>
    <Part title={said(scene.title, lang) || t.nameless} act={<button type="button" className="ws-quiet" aria-label={t.dropRoom} title={t.dropRoom} onClick={() => { const left = without(scenes, scene.id); set({ scenes: left.length ? left : undefined }); goShop(site, 'rooms') }}><Trash2 aria-hidden="true" /></button>}>
      <Say label={t.roomName} words={scene.title} lang={lang} onKeep={(title) => put({ ...scene, title: title ?? {} })} />
      <Picture label={t.roomPhoto} value={scene.picture} t={t} onKeep={(picture) => { const { picture: _was, ...rest } = scene; put(picture ? { ...rest, picture } : rest) }} />
      <Whole label={t.across_} value={scene.across} least={150} most={1500} onKeep={(across) => put({ ...scene, across: across ?? 430 })} />
    </Part>
    <Part title={t.places} act={<button type="button" className="ws-quiet" onClick={add}><Plus aria-hidden="true" />{t.newPlace}</button>}>
      <ul className="ws-shopd-list">{scene.spots.map((spot) => { const on = lines.get(firstOn(scene, spot) ?? ''); return <li key={spot.id}><button type="button" className="ws-shopd-in" onClick={() => goShop(site, 'rooms', scene.id, spot.id)}><span className="ws-shopd-shot"><Photo of={on?.product.photos[Math.max(0, on.variant.photoAt)]} /></span><b>{said(spot.name, lang) || t.nameless}<small>{on?.label ?? t.none}</small></b><ChevronRight aria-hidden="true" /></button></li> })}</ul>
    </Part>
  </>
}
function OnSpot({ site, scene, spot, put, lang, t, goods }: Tab & { scene: Scene; spot: Spot; put: (scene: Scene) => void }) {
  const box = useBox(), all = useMemo(() => linesOf(goods), [goods]), lines = useMemo(() => new Map(all.map((one) => [one.id, one])), [all]), first = firstOn(scene, spot), latest = useRef(scene); latest.current = scene
  const change = (part: Partial<Spot>) => put(spotWith(scene, spot.id, part)), usual = spot.things[0]?.wide ?? (spot.hangs ? 50 : 100)
  const add = async (row: string) => {
    const one = lines.get(row), photo = one?.product.photos[Math.max(0, one.variant.photoAt)], src = photo ? ctxFor(box, '', { still: true }).pic(photo) : undefined, seen = src ? await measure(src) : null
    put(thingIn(latest.current, spot.id, { row, wide: usual, ...(seen ? { cut: seen.cut, ...(seen.shape === 1 ? {} : { shape: seen.shape }) } : {}) }))
  }
  return <>
    <a className="ws-quiet ws-shopd-back" href={toShop(site, 'rooms', scene.id)}><ChevronLeft aria-hidden="true" />{said(scene.title, lang) || t.placesBack}</a>
    <Part title={said(spot.name, lang) || t.nameless} act={<button type="button" className="ws-quiet" aria-label={t.dropPlace} title={t.dropPlace} onClick={() => { put(spotGone(scene, spot.id)); goShop(site, 'rooms', scene.id) }}><Trash2 aria-hidden="true" /></button>}>
      <Say label={t.placeName} words={spot.name} lang={lang} onKeep={(name) => change({ name: name ?? {} })} />
      <Slide label={t.side} value={spot.x} onKeep={(x) => change({ x })} />
      {spot.hangs ? null : <Slide label={t.height} value={spot.y ?? 0} most={90} onKeep={(y) => change({ y })} />}
      <Flip label={t.hangs} on={!!spot.hangs} onChange={(on) => change({ hangs: on || undefined })} />
      {spot.hangs ? null : <Flip label={t.wall} on={!!spot.wall} onChange={(on) => change({ wall: on || undefined })} />}
      <Flip label={t.glows} on={!!spot.glows} onChange={(on) => change({ glows: on || undefined })} />
    </Part>
    <Part title={t.stands} act={<Pop label={t.addThing} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{t.addThing}</button>}>{(shut) => <PickList label={t.find} placeholder={t.find} chosen={spot.things.map((one) => one.row)} items={all.map((one) => ({ id: one.id, label: one.label, mark: <span className="ws-shopd-shot"><Photo of={one.product.photos[Math.max(0, one.variant.photoAt)]} /></span> }))} onPick={(row) => { shut(); void add(row) }} />}</Pop>}>
      {spot.things.length ? <ul className="ws-shopd-things">{spot.things.map((one) => { const line = lines.get(one.row), name = line?.label ?? t.none, stands = first === one.row; return <li key={one.row}><span className="ws-shopd-shot"><Photo of={line?.product.photos[Math.max(0, line.variant.photoAt)]} /></span><b>{name}</b>
        <Away label={`${t.out}: ${name}`} onClick={() => put(thingGone(scene, spot.id, one.row))} />
        <Whole label={t.cm} value={one.wide} least={2} most={800} onKeep={(wide) => put(thingWith(scene, spot.id, one.row, { wide: wide ?? usual }))} />
        <button type="button" className="ws-quiet" aria-pressed={stands} disabled={stands} onClick={() => put(thingFirst(scene, spot.id, one.row))}><Star aria-hidden="true" />{stands ? t.first : t.makeFirst}</button></li> })}</ul> : <p className="ws-shopd-none">{t.none}</p>}
    </Part>
  </>
}
/** It moves while it is pulled, and is kept once when it is let go: one step to undo. */
function Slide({ label, value, most = 100, onKeep }: { label: string; value: number; most?: number; onKeep: (n: number) => void }) {
  const [now, setNow] = useState<number | null>(null), keep = () => { if (now !== null && now !== value) onKeep(now); setNow(null) }
  return <label className="ws-shopd-field"><span>{label}</span><input type="range" min={0} max={most} step={1} value={now ?? value} onChange={(event) => setNow(Number(event.target.value))} onPointerUp={keep} onKeyUp={keep} onBlur={keep} /></label>
}
