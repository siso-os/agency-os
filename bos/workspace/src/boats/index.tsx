// uihub: siso:agency-os
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMedia } from '@siso-blocks/bos'
import { useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { useHour } from '../base/sky/living.tsx'
import { seenIn } from '../base/sky/paint.ts'
import { worldOf, type World } from '../base/sky/worlds.ts'
import { usePhone } from '../base/turn.ts'
import { useFleet, type Boat } from './fleet.ts'
import { cast, fly, print, type Paper, type Start } from './paper.ts'
import { pennant } from './water.ts'
import { ripple, Stones } from './stones.tsx'
import './water.css'

const seen = new WeakMap<object, Map<string, number>>()
/** The very same crop and land plate used by the shader. Above the far shore
 * sails stand in front of the hills. Below it they pass behind the near bank. */
function bank(layer: HTMLElement, lake: HTMLElement, world: World, phone: boolean) {
  const image = new Image()
  image.onload = () => {
    const l = lake.getBoundingClientRect(),
      r = layer.getBoundingClientRect()
    if (!l.width || !r.width || !world.shore) return
    const crop = seenIn(l.width, l.height, [phone ? world.eye?.along ?? 0.88 : innerWidth <= 880 ? 0.69 : 0.5, phone ? 0.5 : world.eye?.down ?? 0.5])
    const mask = document.createElement('canvas')
    mask.width = r.width
    mask.height = r.height
    const c = mask.getContext('2d')!
    const w = l.width / crop.w,
      h = l.height / crop.h,
      top = l.top - r.top - crop.y * h
    c.drawImage(image, l.left - r.left - crop.x * w, top, w, h)
    c.clearRect(0, 0, r.width, top + h * world.shore)
    const bits = c.getImageData(0, 0, mask.width, mask.height)
    for (let i = 0; i < bits.data.length; i += 4) {
      const x = (i / 4) % mask.width,
        y = Math.floor(i / 4 / mask.width)
      const edge = Math.min(1, x / 24, (mask.width - x) / 32)
      const bank = Math.min(1, Math.max(0, (y - top - h * world.shore) / 9))
      bits.data[i + 3] = edge * (255 - bank * bits.data[i]!)
    }
    c.putImageData(bits, 0, 0)
    layer.style.maskImage = 'url(' + mask.toDataURL() + ')'
  }
  image.src = world.links.land
  return () => {
    image.onload = null
    layer.style.maskImage = ''
  }
}
interface Arrival {
  from: Start
  to: Start
  sprite: HTMLCanvasElement
  label: string
}
function Vessel({
  boat,
  name,
  x,
  y,
  size,
  sprite,
  air,
  still,
  launch,
  reserve,
  expanded,
  onOpen,
  landed,
}: {
  boat: Boat
  name?: string
  x: number
  y: number
  size: number
  sprite: HTMLCanvasElement
  air: boolean
  still: boolean
  launch: boolean
  reserve: () => number
  expanded: boolean
  onOpen: () => void
  landed: (trip: Arrival) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    button = useRef<HTMLButtonElement>(null)
  const [moving, setMoving] = useState(launch && !still && !!boat.from)
  const entered = useRef(moving)
  const [arriving] = useState(launch && !boat.from && !still)
  const landing = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (!arriving || still) return
    const el = button.current!
    const animation = el.animate(
      [
        { transform: air ? 'translateY(80px)' : 'translateX(' + (-x - 55) + 'px)', opacity: 0 },
        { opacity: 1, offset: 0.22 },
        { transform: 'translateX(0)', opacity: 1 },
      ],
      { duration: 2800, delay: reserve(), easing: 'cubic-bezier(.33,.5,.27,1)', fill: 'backwards' },
    )
    return () => animation.cancel()
  }, [arriving, still])
  useLayoutEffect(() => {
    if (!entered.current || moving || air || still) return
    const c = landing.current!.getContext('2d')!
    c.setTransform(2, 0, 0, 2, 0, 0)
    const start = performance.now()
    let frame = 0
    function draw(now: number) {
      c.clearRect(0, 0, 150, 34)
      if (now - start >= 940) return
      ripple(c, 75, 17, now - start, 110, 1.25)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [moving, air, still])

  useLayoutEffect(() => {
    const c = canvas.current!.getContext('2d')!
    c.resetTransform()
    c.clearRect(0, 0, 240, 240)
    c.setTransform(2, 0, 0, 2, 120, 144)
    cast(c, sprite, 90, !!button.current?.closest('[data-night=true]'), air)
  }, [sprite, air])
  useLayoutEffect(() => {
    if (!moving || still) {
      setMoving(false)
      return
    }
    const el = button.current!,
      r = el.getBoundingClientRect()
    const to = { x: r.left + r.width / 2, y: r.bottom - 6, w: size, h: size * 0.7 }
    const from = boat.from ?? { x: to.x - 36, y: to.y + 70, w: 144, h: 44 }
    if (boat.from) landed({ from, to, sprite, label: boat.title })
    if (to.y < 0 || to.y > innerHeight) {
      setMoving(false)
      return
    }
    return fly(from, to, sprite, boat.title, false, () => setMoving(false))
  }, [moving, still])
  return (
    <button
      type="button"
      className="ws-boat"
      ref={button}
      style={{ translate: x + 'px ' + y + 'px' }}
      aria-label={[name, boat.title].filter(Boolean).join(' · ')}
      data-flying={moving || undefined}
      aria-expanded={expanded}
      onClick={onOpen}
    >
      <span className="ws-keel" style={{ scale: size / 90 }}>
        <canvas aria-hidden="true" ref={canvas} width="240" height="240" style={{ animationDelay: -x / 100 + 's' }} />
      </span>
      {!air && entered.current && !moving && !still ? <canvas className="ws-landing" aria-hidden="true" width="300" height="68" ref={landing} /> : null}
    </button>
  )
}
function Lake({ lake }: { lake: HTMLElement }) {
  const box = useBox(),
    house = useHouse(),
    me = useMe(),
    people = usePeople(),
    phone = usePhone(),
    still = useMedia('(prefers-reduced-motion: reduce)')
  const { now, zone, mix } = useHour(),
    boats = useFleet(now, zone),
    world = worldOf(house.ground),
    air = world.shore === undefined
  const host = useRef<HTMLSpanElement>(null),
    layer = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState(0),
    [open, setOpen] = useState('')
  const trips = useRef(new Map<string, Arrival>()),
    returns = useRef(new Set<() => void>())
  const selected = boats.find((b) => b.key === open)
  const current = useMemo(() => new Map(boats.map((b) => [b.key, b.at])), [boats])
  const previous = useRef(seen.get(box))
  const nextArrival = useRef(0)
  const reserve = () => {
    const now = performance.now(),
      at = Math.max(now, nextArrival.current)
    nextArrival.current = at + 3300
    return at - now
  }
  const callout = useRef<HTMLAnchorElement>(null)
  useLayoutEffect(() => {
    if (selected) callout.current?.focus({ preventScroll: true })
  }, [selected?.key])
  useLayoutEffect(() => {
    const root = host.current!
    const resize = new ResizeObserver(() => setWidth(root.clientWidth))
    resize.observe(root)
    setWidth(root.clientWidth)
    return () => resize.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (width && !air) return bank(layer.current!, lake, world, phone)
  }, [width, lake, world, phone, air])
  useLayoutEffect(() => {
    if (!width) return
    for (const [id, trip] of trips.current)
      if (!current.has(id)) {
        if (!still && trip.from.y < innerHeight) {
          const cancel = fly(trip.from, trip.to, trip.sprite, trip.label, true, () => returns.current.delete(cancel))
          returns.current.add(cancel)
        }
        trips.current.delete(id)
      }
    previous.current = current
    seen.set(box, current)
  }, [current, width, box, still])
  useEffect(
    () => () => {
      for (const cancel of returns.current) cancel()
    },
    [],
  )
  const prints = useMemo(() => new Map<string, HTMLCanvasElement>(), [mix.near, air])
  // The latest piece catches the light in front. Older ones recede toward the far bank.
  const berths = [
    [0.62, 80, 72],
    [0.23, 74, 47],
    [0.88, 66, 36],
    [0.38, 59, 30],
    [0.08, 55, 24],
    [0.77, 54, 18],
    [0.31, 50, 21],
    [0.49, 51, 16],
    [0.95, 56, 15],
    [0.15, 49, 17],
  ] as const
  return (
    <span
      className="ws-water"
      data-air={air || undefined}
      data-night={['night', 'predawn', 'dusk'].includes(mix.near)}
      ref={host}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen('')
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          const index = boats.findIndex((b) => b.key === open)
          layer.current?.querySelectorAll<HTMLButtonElement>('.ws-boat')[index]?.focus({ preventScroll: true })
          setOpen('')
        }
      }}
    >
      <span className="ws-water-in" ref={layer}>
        <Stones owner={house.name + '-' + me.id} still={still} air={air}>
          {width > 0 &&
            boats.map((boat, i) => {
              const flag = pennant(boat.who),
                lookout = i === boats.length - 1,
                stock = flag + lookout,
                paper: Paper = { flag, hour: mix.near, air, lookout }
              if (!prints.has(stock)) prints.set(stock, print(paper))
              const depth = lookout ? 0 : i + 1
              const distant = ((i + 1) * 0.61803399) % 1
              const [fraction, level, beam] = berths[depth] ?? [0.04 + 0.92 * distant, 49 + (i % 4) * 1.6, 6 + (i % 3)]
              const lane = phone ? width * 0.8 : width * 0.62
              const x = (air ? 0 : phone ? 4 : width * 0.15) + 12 + fraction * ((air ? width : lane) - 24),
                y = air ? (lookout ? 83 : 14 + ((i * 37) % 65)) : level - (phone ? 18 : 0)
              const size = (air && lookout ? 100 : beam) * Math.min(1.24, Math.max(0.65, lane / 310))
              const launch = !!previous.current && !previous.current.has(boat.key) && (!!boat.from || boat.at > Date.now() - 86_400_000)
              return (
                <Vessel
                  key={boat.key}
                  boat={boat}
                  name={people.get(boat.who)?.name}
                  x={x}
                  y={y}
                  size={size}
                  sprite={prints.get(stock)!}
                  air={air}
                  still={still}
                  launch={launch}
                  reserve={reserve}
                  landed={(trip) => trips.current.set(boat.key, trip)}
                  expanded={open === boat.key}
                  onOpen={() => setOpen(open === boat.key ? '' : boat.key)}
                />
              )
            })}
        </Stones>
      </span>
      {selected && (
        <a ref={callout} className="ws-cargo" href={selected.href}>
          {selected.title} ↗
        </a>
      )}
    </span>
  )
}
export default function Boats() {
  const phone = usePhone(),
    { ground, frame } = useHouse()
  const [lake, setLake] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setLake(document.querySelector<HTMLElement>('.ws-home :is(.ws-horizon-opening,.ws-hero) > .ws-lake'))
  }, [phone, ground, frame])
  return lake?.parentElement ? createPortal(<Lake lake={lake} />, lake.parentElement) : null
}
