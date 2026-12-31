// origin: siso build. The place behind the greeting, at the hour of the business and in its colour. Under it lies the plain painting of the
// hour, so there is a picture on a browser that cannot draw the rest.
import { useMemo, useRef, type CSSProperties } from 'react'
import { colourOf, useMedia, useNow } from '@siso-blocks/bos'
import { useHouse } from '../box.ts'
import { usePhone, usePictured } from '../turn.ts'
import { skyOf } from './hour.ts'
import { mixOf, sheetsOf } from './plates.ts'
import { useLake } from './use-lake.ts'
import { Beam } from './beam.tsx'
import { lampsAt } from './paint.ts'
import type { World } from './worlds.ts'
import { lightIn, lightVars } from './by-clock.ts'
import './sky.css'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** The two paintings a place needs now, and how much of the second. */
export function useHour() { const { zone } = useHouse(), now = useNow(60_000); const sky = useMemo(() => skyOf(now, zone), [now, zone])
  return { now, zone, sky, mix: useMemo(() => mixOf(sky, now), [sky, now]) } }

/** The place as one still painting, at the hour it is: in a list of places, and on a page that has no greeting. */
export function StillWorld({ className, world }: { className: string; world: World }) {
  const { mix } = useHour()
  return <span className={className} data-shore={world.shore} data-photo="light" aria-hidden="true"><img src={world.links[mix.near]} alt="" draggable={false} /></span>
}

export function LivingWorld({ className, world }: { className: string; world: World }) {
  const house = useHouse(), system = useMedia('(prefers-color-scheme: dark)'), still = useMedia('(prefers-reduced-motion: reduce)'), middling = useMedia('(max-width: 880px)'), phone = usePhone(), { now, zone, sky, mix } = useHour()
  const dark = house.mode === 'dark' || (house.mode === 'system' && system), { look } = house
  const host = useRef<HTMLSpanElement>(null)
  const { needs: [near, far, land] } = sheetsOf(world, mix, false); usePictured(near); usePictured(far); usePictured(land)
  const spot = [phone ? world.eye?.along ?? .88 : middling ? .69 : .5, phone ? .5 : world.eye?.down ?? .5] as const, lit = lampsAt(sky.sun.height)
  const drawn = useLake(host, mix, { at: now, world, zone, dark, brand: look === 'harbour' ? undefined : rgb(colourOf(look)), spot }, still)
  return <span ref={host} className={`${className} ws-lake`} data-shore={world.shore} data-photo="light" data-hour={mix.near} data-drawn={drawn} style={{ ...lightVars(lightIn(mix)), '--spot': spot.map((one) => `${one * 100}%`).join(' ') } as CSSProperties} aria-hidden="true"><img src={near} alt="" draggable={false} />{world.beam && lit && drawn === 'here' ? <Beam at={world.beam} spot={spot} lit={lit} /> : null}</span>
}
