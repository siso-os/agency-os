// origin: siso build. The parts of an answer, drawn like the rest of the app: a sum with what it is made of, and rows that open the real thing.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { ContactFace } from '../base/bust.tsx'
import type { BarsPart, FigurePart, Part, RowsPart } from './answer.ts'

/** The lengths are the amounts; the words beside each say it too, so the colour is never the only sign. */
function Figure({ label, value, note, split }: FigurePart) {
  return <figure className="ask-figure">
    <figcaption>{label}</figcaption><strong>{value}</strong>{note ? <small>{note}</small> : null}
    {split && split.length > 1 ? <div className="ask-split" aria-hidden="true">{split.map((one) => <i key={one.label} data-tone={one.tone} style={{ '--size': one.size } as CSSProperties} />)}</div> : null}
    {split?.length ? <dl>{split.map((one) => <div key={one.label} data-tone={one.tone}><dt>{one.label}</dt><dd>{one.value}</dd></div>)}</dl> : null}
  </figure>
}
const faceOf = (face: RowsPart['rows'][number]['face']) => (!face ? null : face.is === 'contact' ? <ContactFace name={face.name} src={face.photo} size={32} /> : <Face name={face.name} src={face.photo} size={32} />)
function AnswerRows({ label, rows, more, rest, act }: RowsPart & { act: (need: string) => ReactNode }) {
  const [open, setOpen] = useState<string | null>(null)
  return <div className="ask-rows">{label ? <h4>{label}</h4> : null}
    <ul>{rows.map((one) => {
      const inside = <>{faceOf(one.face)}<span><b>{one.title}</b>{one.line ? <small data-tone={one.tone}>{one.line}</small> : null}</span>{one.value ? <em>{one.value}</em> : null}</>
      return <li key={one.id}>{one.need ? <button type="button" aria-expanded={open === one.id} onClick={() => setOpen(open === one.id ? null : one.id)}>{inside}<ChevronDown aria-hidden="true" /></button> : <a href={one.href}>{inside}</a>}{one.need && open === one.id ? act(one.need) : null}</li>
    })}{rest ? <li><a href={rest.href} data-rest>{rows.some((one) => one.face) ? <i aria-hidden="true" /> : null}<span>{rest.label}</span>{rest.value ? <em>{rest.value}</em> : <ArrowRight aria-hidden="true" />}</a></li> : null}</ul>
    {more ? <a className="ask-more" href={more.href}>{more.label}<ArrowRight aria-hidden="true" /></a> : null}
  </div>
}
/** This week in full colour, the one before behind it. Each day says both sums, to a pointer and to a reader. */
function Bars({ label, names, bars }: BarsPart) {
  const top = Math.max(1, ...bars.flatMap((one) => [one.now, one.was]))
  return <figure className="ask-bars"><figcaption>{label}</figcaption>
    <ol>{bars.map((one, n) => <li key={one.id} data-last={n === bars.length - 1 || undefined} title={`${one.name}: ${one.nowSays} (${one.wasSays})`}><span aria-hidden="true"><i style={{ '--of': Math.max(0, one.was) / top } as CSSProperties} /><b style={{ '--of': Math.max(0, one.now) / top } as CSSProperties} /></span><small aria-hidden="true">{one.label}</small><span className="sr-only">{`${one.name}: ${one.nowSays}, ${names.was}: ${one.wasSays}`}</span></li>)}</ol>
    <p aria-hidden="true"><span data-now="">{names.now}</span><span>{names.was}</span></p>
  </figure>
}
/** `act`: draws what waits for a yes. A row that waits opens in its place, so nobody has to leave the conversation to answer it. */
export function Parts({ all, act }: { all: readonly Part[]; act: (need: string) => ReactNode }) {
  return <>{all.map((one, n) => (one.is === 'figure' ? <Figure key={n} {...one} /> : one.is === 'bars' ? <Bars key={n} {...one} /> : one.is === 'act' ? <div key={n} className="ask-first">{act(one.need)}</div> : <AnswerRows key={n} {...one} act={act} />))}</>
}
