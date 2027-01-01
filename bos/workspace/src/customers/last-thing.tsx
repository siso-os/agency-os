// origin: siso build. What somebody bought last, as it looks, and how long ago: the middle of their row.
import type { ReactNode } from 'react'
import { ThingPicture } from '../base/thing-picture.tsx'
import { linesOf } from '../order-rules/sales.ts'
import { usePictures } from '../orders/api.ts'
import type { Customer } from './use.ts'
import './needs.css'

export interface Thing { name: string; src: string }
/** What was in their newest sales, the newest first, each with its picture if it has one. */
export function useBought(): (one: Pick<Customer, 'known'> | undefined, sales?: number) => Thing[] {
  const photos = usePictures()
  return (one, sales = 1) => (one?.known.deals.slice(0, sales) ?? []).flatMap(linesOf).map((line) => ({ name: line.words, src: ('stock' in line && photos(line.stock)) || '' }))
}
/** The first of them with a picture, or the first. */
export const shownOf = (things: Thing[]): Thing | undefined => things.find((one) => one.src) ?? things[0]
export const LastThing = ({ thing, under, none }: { thing: Thing | undefined; under: ReactNode; none: string }) => (
  <span className="ws-cust-last">{thing?.src ? <ThingPicture first={false} src={thing.src} name="" /> : null}<span><b>{thing?.name ?? none}</b>{under ? <small>{under}</small> : null}</span></span>
)
