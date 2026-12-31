// uihub: siso:bos-my-desk
import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useTea } from '../live/live.ts'
import { useDeskShelf, useDeskWindow } from './use-desk.ts'
import type { Person, Thanks } from '../base/model.ts'
import { StillWorld } from '../base/sky/living.tsx'
import { ClaySpot } from '../base/art.tsx'
import { saysOf, type Trophy } from '../wins/trophies.ts'
import { Art, picture } from './art.tsx'
import { Plant } from './plant.tsx'
import { styleOf, clamp, initial, keys, pieces, place, shadow, type Layout, type Piece, type Point } from './layout.ts'
import { useT } from './words.ts'

type PickTrophy = (item: Trophy, from: HTMLButtonElement) => void
// Recount the shelf on changes to work, never on pointer movement.
const Shelf = memo(function Shelf({ person, open }: { person: Person; open: PickTrophy }) {
  const { lang, awards } = useDeskShelf(person)
  return awards.length ? <div className="ds-shelf">{awards.map(item =>
    <button key={item.id} type="button" aria-label={saysOf(item, lang).name} title={saysOf(item, lang).name} onClick={e => open(item, e.currentTarget)}>
      <ClaySpot name={item.kind.art} tier={item.finish} size={64} style={{ width: '100%', height: '100%' }} />
    </button>)}</div> : null
})

type Drag = { id: Piece; origin: Point; left: number; top: number; width: number; height: number; pointer: number; last: number; moved: boolean }
interface Props {
  layout: Layout; person: Person; mine: boolean; lit: boolean; cards: Thanks[]; note?: string; starts?: string; flipped: boolean
  save: (layout: Layout) => void; press: (key: Piece) => void; pick: (card: Thanks) => void; open: PickTrophy
}
const x = (n: number) => n / 390 * 100 + '%'
const y = (n: number) => n / 510 * 100 + '%'
const arrows: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }

export function Stage({ layout, person, mine, lit, cards, note, starts, flipped, save, press, pick, open }: Props) {
  const t = useT(), { world, scene, dark } = useDeskWindow(person)
  const round = useTea(), away = mine && round?.joined && !round.ready
  const stage = useRef<HTMLDivElement>(null), drag = useRef<Drag | null>(null)
  const [held, hold] = useState<{ id: Piece; point: Point; tilt: number }>()
  const [turn, roll] = useState(false)
  const pictures = starts ? '' : keys.filter(id => layout[id]).join(',')
  useLayoutEffect(() => {
    const node = stage.current!
    let active = true
    const images = Array.from(node.querySelectorAll('img'))
    // The frame is a CSS background, so ask the decoder for it explicitly.
    if (node.querySelector('.ds-frame')) {
      const frame = new Image()
      frame.src = picture('frame', person.id)!
      images.push(frame)
    }
    node.dataset.ready = 'false'
    Promise.all(images.map(async img => {
      img.loading = 'eager'
      try { await img.decode() } catch {
        if (!active) return
        const piece = img.closest<HTMLElement>('.ds-piece')
        if (piece && img.matches('.ds-art > img:first-child')) {
          piece.hidden = true
          const shade = node.querySelector<HTMLElement>('[data-cast="' + piece.dataset.piece + '"]')
          if (shade) shade.hidden = true
        }
      }
    })).then(() => { if (active) node.dataset.ready = 'true' })
    return () => { active = false }
  }, [pictures, person.id, scene])
  const at = (id: Piece): Point => {
    if (id === 'note') return { x: at('lamp').x, y: at('lamp').y + 23 }
    return held?.id === id ? held.point : layout[id] ?? initial(id)
  }
  const lamp = at('lamp'), bulb = { x: lamp.x + 31, y: lamp.y - 131 }
  const position = (id: Piece, base: Point, w: number, h: number) => ({
    left: id === 'note' ? 'calc(' + x(lamp.x) + ' - 12 * var(--u))' : x(base.x),
    top: id === 'note' ? 'calc(' + y(lamp.y) + ' + 23 * var(--u))' : y(base.y),
    width: 'calc(' + w + ' * var(--u))', height: 'calc(' + h + ' * var(--u))',
  })
  const from = lit ? { x: bulb.x, y: lamp.y - 38 } : { x: 242, y: 225 }
  const drop = (id: Piece, point: Point) => {
    if (id !== 'dormouse' && layout.dormouse && Math.hypot(point.x - layout.dormouse.x, point.y - layout.dormouse.y) < 84) roll(value => !value)
    save({ ...layout, [id]: point })
  }
  function move(e: PointerEvent) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    const dx = e.clientX - d.left, dy = e.clientY - d.top
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    const point = place(d.id, { x: d.origin.x + dx * 390 / d.width, y: d.origin.y + dy * 510 / d.height })
    const tilt = clamp((e.clientX - d.last) * .9 + dx * .04, -13, 13)
    hold({ id: d.id, point, tilt })
    d.last = e.clientX
    return point
  }
  return <div className="ds-stage" ref={stage} data-dark={dark} data-lit={lit} data-mine={mine}
    style={{ '--sx': 'calc(' + x(lamp.x) + ' + 31 * var(--u))', '--sy': 'calc(' + y(lamp.y) + ' - 131 * var(--u))', '--pool': 'calc(' + x(lamp.x) + ' + 96 * var(--u))', '--depth': y(lamp.y + 35) } as CSSProperties}>
    <div className="ds-wall" />
    <div className="ds-window">{scene ? <span className="ds-view"><img src={scene} draggable={false} alt="" /></span> : <StillWorld className="ds-view" world={world} />}</div>
    {!starts && <Shelf person={person} open={open} />}
    <div className="ds-wood" />
    <div className="ds-light" />
    <div className="ds-beam" />
    {starts && <p className="ds-start">{person.name} {t.starts} {starts}</p>}
    {!starts && keys.map(id => {
      if (!layout[id] || (away && id === 'mug')) return null
      const [w, h] = pieces[id], base = at(id), raised = held?.id === id, delta = shadow(base, from, raised)
      const url = picture(id, person.id)
      return <div className="ds-shade" key={id} data-cast={id} data-raised={raised} style={{ ...position(id, base, w, h) }}>
        <i style={{ transform: 'translate(' + delta.x / w * (raised ? 70 : 15) + '%, ' + delta.y / h * (raised ? 260 : 48) + '%) scale(' + (raised ? 1.45 : 1) + ')' }} />
        {url && <b style={{ maskImage: 'url(' + url + ')', transform: 'matrix(1,0,' + -delta.x / h + ',' + -delta.y / h + ',0,0)' }} />}
      </div>
    })}
    {!starts && keys.map(id => {
      if (!layout[id] || (away && id === 'mug')) return null
      const [w, h] = pieces[id], base = at(id), raised = held?.id === id
      const daylight = dark ? .57 : .99
      const strength = lit ? clamp(1.28 - Math.hypot(base.x - bulb.x - 36, base.y - lamp.y) / 350, daylight, 1.16) : daylight
      const side = base.x < from.x ? 'to left' : 'to right'
      const style = { '--side': side, ...position(id, base, w, h), zIndex: raised ? 600 : id === 'note' && held?.id === 'lamp' ? 601 : Math.round(base.y), '--brightness': strength, '--tilt': (raised ? held.tilt : 0) + 'deg' } as CSSProperties
      return <div className="ds-piece" data-piece={id} data-returning={id === 'mug' && mine && round?.ready} data-held={raised} key={id} style={style}>
        <button className="ds-pick" data-press="none" type="button" aria-label={t[id]} aria-pressed={id === 'lamp' ? lit : undefined}
          onPointerDown={e => {
            if (!mine || id === 'note' || id === 'takeaway' || e.button !== 0 || !e.isPrimary || drag.current) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { id, origin: base, left: e.clientX, top: e.clientY, width: stage.current!.clientWidth, height: stage.current!.clientHeight, pointer: e.pointerId, last: e.clientX, moved: false }
          }}
          onPointerMove={move}
          onPointerUp={e => {
            const d = drag.current
            if (!d || d.pointer !== e.pointerId) return
            const point = move(e)
            if (point) drop(id, point)
            else press(id)
            drag.current = null
            hold(undefined)
          }}
          onLostPointerCapture={e => { if (drag.current?.pointer === e.pointerId) { drag.current = null; hold(undefined) } }}
          onClick={e => { if (!mine || id === 'note' || id === 'takeaway' || !e.detail) press(id) }}
          onKeyDown={e => {
            const arrow = arrows[e.key]
            if (!mine || !arrow || id === 'note' || id === 'takeaway') return
            e.preventDefault()
            drop(id, place(id, { x: base.x + arrow[0], y: base.y + arrow[1] }))
          }}>
          <span className="ds-art" data-roll={(id === 'dormouse' && turn) || (id === 'books' && styleOf(person.id) >= 2)}>
            <Art id={id} owner={person.id} flipped={flipped} photo={person.photo} cover={person.cover} text={note} />
            {picture(id, person.id) && id !== 'lamp' && <i className="ds-edge" style={{ maskImage: 'url(' + picture(id, person.id) + ')' }} />}
            {id === 'lamp' && <img className="ds-bulb" src={picture('lit', person.id)} alt="" />}
            {id === 'dormouse' && <img className="ds-eye" src={new URL('./props/awake.webp', import.meta.url).href} alt="" />}
            {(lit || (mine && round?.ready && id === 'mug')) && (id === 'mug' || id === 'takeaway') && <span className="ds-steam"><i /><i /></span>}
          </span>
        </button>
        {id === 'pot' && <Plant cards={cards} pick={pick} />}
      </div>
    })}
  </div>
}
