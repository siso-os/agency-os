// origin: siso build. The answer that was found, on the Ask panel: what is written, and the button that shows where it is pressed. And the ear for a spoken question.
import { Suspense, useState } from 'react'
import { ArrowRight, Mic, MicOff } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { late } from '../base/late.ts'
import { useHas } from '../modules.tsx'
import { readableDocs } from '../docs/readable.ts'
import type { Doc } from '../base/model.ts'
import type { Block } from '../docs/door.ts'
import { useAsk } from './ask-say.ts'
import { showMe } from './pointed.ts'
import { useHear } from './use-hear.ts'
import './asked.css'

const Sheet = late(() => import('../docs/sheet.tsx').then((all) => ({ default: all.Sheet })))
export function Told({ id }: { id: string }) {
  const box = useBox(), doc = useOne('doc', id)
  useAll('role')
  useAll('person')
  useAll('doc')
  if (!doc || !readableDocs(box).includes(doc)) return null
  return <article className="wa-told"><h3><a href={`#/docs/${doc.id}`}>{doc.title}</a></h3><Suspense fallback={null}><Sheet blocks={doc.body as Block[]} /></Suspense><ShowGuide doc={doc} /></article>
}

export function ShowGuide({ doc }: { doc: Doc }) {
  const w = useAsk(), has = useHas()
  if (!doc.shows || !has(doc.shows.at.split('/')[0]!)) return null
  return <Button onClick={() => showMe(doc)}>{doc.shows.press?.length ? w.show : w.open}<ArrowRight aria-hidden="true" /></Button>
}
/** Off until somebody turns it on, and before that it says where the sound goes. Nothing at all where the browser cannot hear. */
export function Ear({ onWords, onDone }: { onWords: (words: string) => void; onDone: (words: string) => void }) {
  const w = useAsk(), lang = useHouse().lang ?? 'en', ear = useHear(lang, { onWords, onDone }), [asks, setAsks] = useState(false)
  if (!ear.can) return null
  const label = ear.hears ? w.stop : w.speak
  return <>
    <button type="button" className="wa-ear" data-on={ear.hears || undefined} aria-label={label} title={label} aria-pressed={ear.hears} onClick={() => (ear.on ? ear.listen() : setAsks(!asks))}>{ear.hears ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}</button>
    {asks && !ear.on ? <div className="wa-turn"><b>{w.turn}</b><p>{w.turnLine}</p><span><Button size="sm" onClick={() => { ear.turn(true); setAsks(false); ear.listen() }}>{w.turnOn}</Button><Button size="sm" variant="ghost" onClick={() => setAsks(false)}>{w.not}</Button></span></div>
      : ear.on && (ear.hears || ear.wrong) ? <p className="wa-hears" role="status">{ear.hears ? `${w.hearing}…` : w[`w_${ear.wrong!}`]}</p> : null}
    {ear.on && !ear.hears ? <button type="button" className="wa-off" onClick={() => ear.turn(false)}>{w.turnOff}</button> : null}
  </>
}
