// origin: siso build. A card of the first page: the thing itself in its upper half (a line, pictures, faces, a drawn mark), one figure, and a line on it.
// Each module brings its own in `<module>/card.tsx` and names it in `Module.cards`; a card with nothing to say gives nothing.
import { useId, type CSSProperties, type ReactNode } from 'react'
import { Face } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { Glyph } from '../base/glyph.tsx'
import { Marked } from '../base/marked.tsx'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { Unread } from '../base/reading.tsx'
import type { Kind, Person } from '../base/model.ts'
import { useClosed } from '../roles/sees.ts'
import { Picture } from '../base/picture.tsx'
import type { Point } from '../today/board.ts'
import { way } from '../today/course.tsx'
import './card.css'

/** So many stand side by side in one. */
const FOUR = 4
export const put = (words: string, n: number) => words.replace('{n}', String(n))
/** What stands in a card that has no pictures and no people to show. */
export const Bare = ({ id }: { id: string }) => <span className="ws-sc-bare"><Marked id={id} icon={null} size={64} /></span>
/** Everybody once: who wrote twice, or owes on two bills, is still one face. */
export function CardFaces({ who }: { who: { name: string; photo?: string }[] }) { const once = [...new Map(who.map((one) => [`${one.name} ${one.photo ?? ''}`, one]))]; return <span className="ws-sc-faces">{once.slice(0, FOUR).map(([id, one]) => <Face key={id} name={one.name} src={one.photo} size={52} />)}</span> }
/** People of ours, an agent as the character it is. */
export const CardPeople = ({ who }: { who: Person[] }) => <span className="ws-sc-faces">{who.slice(0, FOUR).map((one) => <Who key={one.id} person={one} size={52} />)}</span>
/** The pictures there are, each once; nothing where there is none. */
export function shots(all: (string | undefined)[]): ReactNode { const some = [...new Set(all.filter((one): one is string => !!one))].slice(0, FOUR); return some.length ? <span className="ws-sc-things">{some.map((one) => <Picture key={one} src={one} soon />)}</span> : undefined }
/** What the shop takes, for whoever reads that on the page of numbers. */
export const useSeesTakings = () => !useClosed(['order'], 'money')
/** A day as a line: what came so far, and quietly the day before it. */
export function CardLine({ points }: { points: Point[] }) {
  const id = useId(), top = Math.max(1, ...points.map((one) => Math.max(one.now ?? 0, one.before))) * 1.12, last = Math.max(1, points.length - 1), at = (n: number, cents: number): [number, number] => [(n / last) * 100, 100 - (cents / top) * 100]
  const gone = points.filter((one) => one.now !== undefined), here = Math.max(0, gone.length - 1), line = way(gone.map((one, n) => at(n, one.now!))), [x, y] = at(here, gone.at(-1)?.now ?? 0)
  return (
    <span className="ws-sc-line">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopOpacity=".22" /><stop offset="1" stopOpacity="0" /></linearGradient></defs>
        {points.some((one) => one.before) ? <path data-before="" d={way(points.map((one, n) => at(n, one.before)))} /> : null}
        {gone.length > 1 ? <><path data-under="" style={{ fill: `url(#${id})` }} d={`${line}L${x},100L0,100Z`} /><path d={line} /></> : null}
      </svg>
      {gone.length ? <i style={{ insetInlineStart: `${x}%`, insetBlockStart: `${y}%` }} /> : null}
    </span>
  )
}
/** `whole`: the figure written out, where the card has it short. `of`: what the figure is made of; whoever sees none of it has no card, for a nought would be a lie. `sum`: of the whole business, so seen in part it is not shown either. */
export function HomeCard({ href, icon, art, hue, figure, says, line, whole, of = [], sum }: { href: string; icon: string; art: ReactNode; hue: number; figure: string; says: string; line: string; whole?: string; of?: Kind[]; sum?: boolean }) {
  const read = heldBack(figure, useQuietSince())
  if (useClosed(of, sum)) return null
  return <a className="ws-card ws-sc" href={href} title={read.is === 'read' ? whole : undefined} style={{ '--h': hue } as CSSProperties}><span className="ws-sc-art" aria-hidden="true">{read.is === 'read' ? art : null}</span><Glyph icon={icon} size={18} tile /><b>{read.is === 'read' ? figure : '—'} <span>{says}</span></b><small>{read.is === 'unread' ? <Unread since={read.since} /> : line}</small></a>
}
