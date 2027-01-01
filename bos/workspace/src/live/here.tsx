// origin: siso build. Who is here with you, in the bar beside the news: those on your page wear their colour. One press says where the
// others are, and takes you along with any of them.
import { Suspense, use, useMemo } from 'react'
import { ArrowRight, Eye, X } from 'lucide-react'
import { useListen } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, usePeople } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Spot } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { count, to, usePath, words } from '../base/words.ts'
import { ModulesContext, type Module } from '../modules.tsx'
import { together, thingAt, useHues, useLive, useSpots, useWith } from './live.ts'
import { late } from '../base/late.ts'
import { called } from '../base/called.ts'
import { placeOf } from './where.ts'
import { lampFinish } from './lamp.ts'
import './live.css'

// The full sticker artwork is only needed for a greeting, never for the faces in the bar.
const Greeting = late(() => import('./five.tsx'), 'large')
const lamps = import.meta.glob<string>('./lamp*.webp', { eager: true, import: 'default' })

const useT = words(
  { send: 'High five', walk: 'Walk the office', now: 'Here now', many: 'person is here|people are here', go: 'Go with', in: 'in', stop: 'Stop', with: 'With', here: 'on this page' },
  { send: 'Đập tay', walk: 'Đi một vòng văn phòng', now: 'Đang có mặt', many: 'người đang ở đây', go: 'Đi cùng', in: 'ở', stop: 'Dừng', with: 'Đi cùng', here: 'ở trang này' },
)
export function Walk({ modules, off, close }: { modules: Module[]; off?: boolean; close?: () => void }) {
  const box = useBox(), people = usePeople(), t = useT()
  const me = people.get(box.me)
  return me && !me.agent && !me.left && me.access !== 'guest' && modules.some(m => m.id === 'people')
    ? <a className="ws-lamp-walk" onClick={close} href={to('people', me.id, 'desk')} aria-label={t.walk} title={t.walk}><span aria-hidden style={{ backgroundImage: "url(" + lamps["./lamp" + (off ? "-off" : "") + lampFinish(me.id) + ".webp"] + ")" }} />{close && t.walk}</a>
    : null
}

export const hue = (hues: ReadonlyMap<string, number>, who: string) => ({ '--h': hues.get(who) ?? 230 }) as object

export function Here({ modules, phone }: { modules: Module[]; phone?: boolean }) {
  const box = useBox(), live = useLive(), spots = useSpots(), people = usePeople(), hues = useHues(), t = useT(), path = usePath(), at = path.join('/')
  const mine = useMemo(() => ({ path: at, ...thingAt(box, at.split('/')) }), [box, at]), near = spots.filter((one) => together(one, mine)), all = [...near, ...spots.filter((one) => !near.includes(one))]
  const pair = spots.find(one => one.five)
  // Where others can come in, their faces keep their room in the bar: nobody's coming moves the places beside it.
  if (!all.length && phone) return <Walk modules={modules} off />
  if (!all.length) return people.size > 1 ? <span className="ws-here-room" /> : null
  const line = (one: Spot) => { const place = placeOf(box, modules, one); return near.includes(one) ? t.here : place ? <>{t.in} {place.icon ? <Glyph icon={place.icon} size={14} /> : null}{place.name}</> : null }
  return (
    <span className="ws-here-room"><Pop label={t.now} align="end" className="ws-air" trigger={<button type="button" className="ws-heres" aria-label={count(all.length, t.many)} title={count(all.length, t.many)}>{all.slice(0, phone ? 1 : 3).map((one) => <span key={one.who} data-near={near.includes(one) || undefined} data-does={one.does} style={hue(hues, one.who)}><Who person={people.get(one.who)} size={24} /></span>)}</button>}>
      {(close) => <><h2>{t.now}</h2><ul>{all.map((one) => { const who = people.get(one.who); return (
        <li key={one.who} data-near={near.includes(one) || undefined} style={hue(hues, one.who)}>
          <a href={one.path ? `#/${one.path}` : undefined} onClick={close}><span className="ws-heres"><span data-near="" data-does={one.does}><Who person={who} size={32} /></span></span><b>{who?.name}</b><small>{line(one)}</small></a>
          {live.five && who && !who.agent && !who.left && !pair && !one.call && !live.mine.call && <button type="button" className="ws-quiet" onClick={()=>{live.five?.(one.who);close()}}>{t.send}</button>}
          {one.path ? <button type="button" className="ws-quiet" onClick={() => { live.follow(one.who); close() }}><Eye aria-hidden="true" />{t.go}</button> : null}
        </li>) })}</ul>{phone && <Walk modules={modules} close={close} />}</>}
    </Pop></span>
  )
}

/** On somebody's own page and in the list of them: where they are now, and the way along with them. Nothing when they are not in. */
export function NowAt({ who, go }: { who: string; go?: boolean }) {
  const box = useBox(), live = useLive(), modules = use(ModulesContext), t = useT(), hues = useHues(), spot = useSpots().find((one) => one.who === who), place = spot && placeOf(box, modules, spot)
  if (!spot || !place) return null
  const said = <><i data-does={spot.does} aria-hidden="true" /><span>{t.in} {place.name}</span></>
  return go ? <button type="button" className="ws-at-now" style={hue(hues, who)} onClick={() => live.follow(who)}>{said}<b>{t.go}</b></button> : <span className="ws-at-now" style={hue(hues, who)}>{said}</span>
}
/** While you go along with somebody: whose way it is, where it is now, and the way out of it. Escape and going somewhere yourself do too. */
export function With({ modules }: { modules: Module[] }) {
  const live = useLive(), who = useWith()
  useListen('keydown', (event) => { if (event.key === 'Escape' && live.with && !event.defaultPrevented) live.follow(null) })
  const box = useBox(), people = usePeople(), pair = useSpots().find(one=>one.five)
  return <>
    {pair?.five && <Suspense fallback={null}><Greeting key={pair.five.at} five={pair.five} name={called(people.get(pair.who))} mine={box.me} other={pair.who} answer={()=>live.five?.(pair.who,pair.five?.at)}/></Suspense>}
    {who && <Along who={who} modules={modules}/>}
  </>
}
function Along({ who, modules }: { who: string; modules: Module[] }) {
  const box = useBox(), live = useLive(), t = useT(), hues = useHues(), spot = useSpots().find((one) => one.who === who), person = box.one('person', who), place = spot && placeOf(box, modules, spot)
  return <div className="ws-with" data-along="" style={hue(hues, who)} role="status"><i aria-hidden="true" /><p><span className="ws-heres"><span data-near="" data-does={spot?.does}><Who person={person} size={26} /></span></span><b>{t.with} {called(person, box.one('house', 'house')?.lang)}</b>{place ? <><ArrowRight aria-hidden="true" /><span key={place.name}>{place.name}</span></> : null}<button type="button" onClick={() => live.follow(null)} aria-label={t.stop}><X aria-hidden="true" /></button></p></div>
}
