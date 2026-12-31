// origin: siso build. Home's head while its page is on the way: the light of this hour, so a dark picture never lands on pale grey.
import { useRef, type ReactNode } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useHouse } from '../box.ts'
import { brandOf, clockLight, lightVars } from './by-clock.ts'
import { useFirstLight } from './use-first-light.ts'
import './light.css'

export function HourHead({ className, children }: { className: string; children?: ReactNode }) {
  const { zone, look } = useHouse(), now = useNow(60_000), at = useRef<HTMLDivElement>(null)
  const light = lightVars(clockLight(now, zone), brandOf(look))
  useFirstLight(at, light, now, zone)
  return <div ref={at} className={`${className} ws-first-light`} style={light}>{children}</div>
}
