// origin: three shops we built. The small things every section is made of: a picture, a title with one word lit, a price, stars, the way into the basket.
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { Star } from 'lucide-react'
import { Glyph } from '../../base/glyph.tsx'
import { type Link, type Say } from '../front.ts'
import { only, type Good, type Shot } from '../good.ts'
import { useMoment } from '../move.ts'
import { useShop } from '../shop.ts'
import { fill } from '../words.ts'
import { Shape } from '../../shop/shape.tsx'

const set = (one: Shot) => one.set?.map(([src, wide]) => `${src} ${wide}w`).join(', ')
/** One picture in the size the page needs. `first`: the one the page is judged by, so it is not waited for. */
export function Pic({ of, sizes = '100vw', first, alt = of.alt ?? '', className, fills }: { of: Shot; sizes?: string; first?: boolean; alt?: string; className?: string; /** It fills the screen: a phone gets its own. */ fills?: boolean }) {
  const img = <img className={className} src={of.src} srcSet={set(of)} sizes={of.set ? sizes : undefined} width={of.w} height={of.h} alt={alt} style={ground(of)} data-ground={of.ground ? '' : undefined} {...(first ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const, decoding: 'async' as const })} />
  return fills && of.tall ? <picture><source media="(max-aspect-ratio: 4/5)" srcSet={set(of.tall) ?? of.tall.src} sizes="100vw" />{img}</picture> : img
}
/** What it is, drawn, where it has no picture. */
export const Drawn = ({ of }: { of: Pick<Good, 'id' | 'name' | 'group'> }) => <Shape className="br-shape" id={of.id} name={of.name} group={of.group} />
export const ground = (of: Shot | undefined): CSSProperties | undefined => (of?.ground ? { '--br-ground': of.ground } as CSSProperties : undefined)

/** A line with what stands between two stars lit up, and its breaks. */
export function Lit({ say }: { say: Say | undefined }) {
  const on = useShop(), out: ReactNode[] = []
  on.say(say).split('\n').forEach((line, n) => { if (n) out.push(<br key={`b${n}`} />); line.split(/\*([^*]+)\*/).forEach((part, k) => { if (part) out.push(k % 2 ? <em key={`${n} ${k}`}>{part}</em> : part) }) })
  return <>{out}</>
}
export function Head({ over, title, say, middle, more }: { over?: Say | undefined; title?: Say | undefined; say?: Say | undefined; middle?: boolean; more?: ReactNode }) {
  const on = useShop()
  return over || title || say ? <div className="br-head" data-middle={middle || undefined} data-in><div>{over ? <p className="br-over">{on.say(over)}</p> : null}{title ? <h2><Lit say={title} /></h2> : null}{say ? <p className="br-lede">{on.say(say)}</p> : null}</div>{more}</div> : null
}
/** The ways on from a section: the first is filled, the others are lines. */
export function Links({ of, className = 'br-links', first = 'main' }: { of: Link[] | undefined; className?: string; first?: 'main' | 'light' | 'accent' }) {
  const on = useShop()
  return of?.length ? <div className={className}>{of.map((one, n) => <a key={`${one.to} ${n}`} className="br-btn" data-as={n ? 'line' : first} href={on.go(one.to)}>{on.say(one.say)}</a>)}</div> : null
}
export const Mark = ({ icon }: { icon: string | undefined }) => <Glyph icon={icon} or="BadgeCheck" size={22} />

export function Stars({ of }: { of: number }) {
  const on = useShop(), many = Math.round(Math.min(5, Math.max(0, of)))
  return <span className="br-stars" role="img" aria-label={fill(on.t.of, { n: many })}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden="true" data-on={n <= many || undefined} />)}</span>
}
/** What it costs, or why there is no price. */
export function Price({ of, was = true }: { of: Pick<Good, 'price' | 'was' | 'choices'>; was?: boolean }) {
  const on = useShop(), more = of.choices.some((one) => one.price !== undefined && one.price !== of.price)
  if (of.price === undefined) return <span className="br-price">{on.t.ask}</span>
  return <span className="br-price">{more ? <small>{on.t.from} </small> : null}{on.cost(of.price)}{was && of.was ? <s><span className="br-hide">{on.t.was} </span>{on.cost(of.was)}</s> : null}</span>
}
/** Into the basket. A form with the row in it: without a script it is sent, with one the page stays. */
export function Add({ row, many = 1, weeks, off, className, children }: { row: string; many?: number; weeks?: number; off?: boolean; className?: string; children?: ReactNode }) {
  const on = useShop(), [added, say] = useMoment()
  const put = (e: FormEvent) => { if (!on.add) return; e.preventDefault(); void Promise.resolve(on.add([{ row, many }], weeks ? { weeks } : undefined)).then(say, () => undefined) }
  return <form className={className ?? 'br-add'} method="post" action={on.post.basket} data-add onSubmit={put}><input type="hidden" name="add" value={row} /><input type="hidden" name="qty" value={many} />{weeks ? <input type="hidden" name="weeks" value={weeks} /> : null}
    <button className="br-btn" data-as="accent" data-done={added || undefined} type="submit" disabled={off}><span aria-live="polite">{off ? children ? <><s>{children}</s><span className="br-hide">, {on.t.gone}</span></> : on.t.gone : added ? on.t.added : children ?? on.t.add}</span></button></form>
}
/** The one press on a card: into the basket when nothing has to be chosen, else to the thing. */
export function Quick({ of, full }: { of: Good; /** There is room for the whole word. */ full?: boolean }) {
  const on = useShop(), one = only(of)
  if (of.soon || of.gone) return <span className="br-btn" data-as="line" data-off>{of.soon ? on.t.soon : on.t.gone}</span>
  return one ? <Add row={one.id}>{full ? on.t.add : on.t.short}</Add> : <a className="br-btn" data-as="accent" href={on.to.good(of)}>{of.price === undefined ? on.t.ask : on.t.choose}<span className="br-hide">: {of.name}</span></a>
}
