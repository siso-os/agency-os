// origin: siso build. One visit, held in one hand at somebody's door: where, whom to ring, the steps to tick, what was used, a picture,
// their name under it. The one button that comes next stays at the thumb. Without a signal all of it is kept and goes out by itself.
import { useState } from 'react'
import { ArrowLeft, Ban, CalendarClock, Check, Link2, MapPin, Navigation, Phone, Undo2, UserX, WifiOff, Wrench } from 'lucide-react'
import { Button, Field, Input, Textarea, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { SignaturePad, signatureToPng, type InkStroke } from '@siso-blocks/bos'
import { Lines, Line as Row, MoreMenu } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import type { Errand, ErrandState } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { NotHere } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { clock, to, when } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { Line } from '../checks/round.tsx'
import { outHref } from '../doors/keys.ts'
import { keepStep } from '../till/kept.ts'
import { Part } from './claim.tsx'
import { claimNo, kindSays, useT, visitNo, visitSays } from './say.ts'
import { putPart, usePart } from './claim.ts'
import { answerAt, errandGoes, goOn, mayGo, openSteps, signed, stillOn, whenOf } from './errand.ts'
import { Shots } from '../base/shots.tsx'
import { State } from './parts.tsx'
import { Move } from './new-visit.tsx'
import { useSignal } from './use.ts'
import '../checks/checks.css'

/** What is asked opens under the steps: it comes to where the eye is. */
const near = (at: HTMLElement | null) => at?.scrollIntoView({ block: 'center' })
export function VisitPage({ id }: { id: string }) { const one = useOne('errand', id), t = useT(); useAll('day'); return one ? <Whole one={one} /> : <NotHere title={t.gone} back={['after', 'visits']} backLabel={t.visits} /> }
type Asks = 'part' | 'missed' | 'off' | 'unsigned' | 'move' | 'sign'
function Whole({ one }: { one: Errand }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), signal = useSignal(), [asks, setAsks] = useState<Asks>(), [why, setWhy] = useState(''), [no, setNo] = useState('')
  const at = whenOf(box, one), open = stillOn(one), there = one.state === 'there', left = openSteps(one).length, next: ErrandState | undefined = one.state === 'open' ? 'going' : one.state === 'going' ? 'there' : there ? 'done' : undefined
  const ask = (what?: Asks) => { setAsks(what); setWhy(''); setNo('') }, keep = async <T,>(run: (draft: typeof box) => T, done?: (result: T) => void) => {
    try { const result = await keepStep(box, run); done?.(result) }
    catch (error) { setNo(error instanceof Error ? error.message : String(error)) }
  }
  const move = (state: ErrandState) => keep(draft => goOn(draft, one.id, state, why), stop => { if (stop) setNo(visitNo(lang, stop)); else ask() })
  const press = () => { if (!next) return; if (next !== 'done') return move(next); const stop = mayGo(one, 'done'); if (stop === 'sign') ask('sign'); else if (stop) setNo(visitNo(lang, stop)); else move('done') }
  const link = () => { const path = outHref(one.key, !!box.source.rules), full = path.startsWith('/') ? `${location.origin}${path}` : `${location.origin}${location.pathname}${path}`; void navigator.clipboard?.writeText(full).then(() => toast({ type: 'success', title: t.linkCopied })) }
  const tel = one.phone?.replace(/[^\d+]/g, ''), names = { open: '', going: t.leave, there: t.arrive, done: t.finish, missed: t.missed, off: t.off } satisfies Record<ErrandState, string>
  return (
    <div className="ws-sheet"><article className="ws-round ws-aft-visit">
      <header>
        <a data-up="" className="ws-quiet" href={to('after', 'visits')}><ArrowLeft aria-hidden="true" />{t.visits}</a>
        <div><div><h1>{one.about}</h1><p><b>{kindSays(lang, one.what)}</b>{at ? <> · <a href={to('calendar', at.id)}>{when(at.start)}, {clock(at.start)}–{clock(at.end)}</a></> : null}</p></div><State said={visitSays(lang, one.state)} /></div>
        <address><b>{one.row ? <a href={to('customers', one.row)}>{one.who}</a> : one.who}</b><span>{one.place}</span>{one.note ? <span>{one.note}</span> : null}</address>
        <nav aria-label={t.who}>{tel ? <a href={`tel:${tel}`}><Phone aria-hidden="true" />{t.phoneIt}</a> : null}<a href={`geo:0,0?q=${encodeURIComponent(one.place)}`}><MapPin aria-hidden="true" />{t.map}</a>{one.claim ? <a href={to('after', 'claim', one.claim)}><Wrench aria-hidden="true" />{box.one('claim', one.claim)?.number}</a> : null}{at ? <span><Faces ids={at.people} size={26} /></span> : null}</nav>
      </header>
      {!signal ? <p className="ws-aft-off" role="status"><WifiOff aria-hidden="true" />{t.unsent}</p> : null}
      <ol aria-label={t.steps}>{one.steps.map((step) => <Line key={step.id} step={step} answer={one.answers[step.id]} fixed={!open || !!one.sign} onSay={(value, note) => { void keep(draft => answerAt(draft, one.id, step.id, value, note), () => setNo('')) }} />)}</ol>
      <div className="ws-aft-work">
        {one.parts?.length ? <section aria-label={t.parts}><h2 className="ws-dlv-h">{t.parts}</h2><Lines label={t.parts}>{one.parts.map((part) => <Row key={part.id} data-out={part.back ? '' : undefined} name={rowName(box, part.row) || t.gone} hint={part.back ? t.partWas : undefined} value={<span className="ws-aft-end"><b>{formatNumber(part.n)}</b>{open && !one.sign && !part.back ? <Button variant="ghost" size="icon" aria-label={t.partBack} onClick={() => keep(draft => { putPart(draft, 'errand', one.id, part.id) })}><Undo2 aria-hidden="true" /></Button> : null}</span>} />)}</Lines></section> : null}
        {there ? <Shots shots={one.shots?.work} label={t.shots} {...(one.sign ? {} : { onChange: (work) => keep(draft => draft.patch('errand', one.id, { shots: { ...one.shots, work } })) })} /> : <Shots shots={one.shots?.work} label={t.shots} />}
        {there ? <Did key={one.id} one={one} onSay={(did) => keep(draft => draft.patch('errand', one.id, { did: did || undefined }))} /> : one.did ? <section><h2 className="ws-dlv-h">{t.did}</h2><p>{one.did}</p></section> : null}
        {one.sign ? <figure className="ws-aft-sign">{one.sign.ink.startsWith('data:') ? <img src={one.sign.ink} alt="" /> : null}<figcaption>{fill(t.signed, { w: one.sign.name })}, {when(one.sign.at)}</figcaption></figure> : null}
        {asks ? <div key={asks} ref={near}>{asks === 'part' ? <section className="ws-dlv-ask"><Part onTake={(row, n) => { void keep(draft => usePart(draft, 'errand', one.id, row, n), stop => { if (stop) setNo(claimNo(lang, stop)); else ask() }) }} /></section>
          : asks === 'sign' ? <Sign who={one.who} onSign={(name, ink) => { void keep(draft => { const done = signed(draft, one.id, name, ink); if (done) goOn(draft, one.id, 'done'); return done }, done => { if (done) ask(); else setNo(visitNo(lang, 'sign')) }) }} onNo={() => ask('unsigned')} />
          : asks === 'move' ? <Move one={one} onDone={() => ask()} />
          : <Field label={asks === 'unsigned' ? t.noSignWhy : t.why}>{(props) => <Input {...props} value={why} autoFocus onChange={(event) => { setWhy(event.target.value); setNo('') }} />}</Field>}</div> : null}
        {no ? <p ref={near} className="text-crit" role="alert">{no}</p> : null}
      </div>
      <footer>
        {open ? <MoreMenu label={t.more} items={[there && !one.sign && { id: 'part', label: t.part, icon: <Wrench aria-hidden="true" />, onSelect: () => ask('part') }, !there && { id: 'move', label: t.another, icon: <CalendarClock aria-hidden="true" />, onSelect: () => ask('move') }, { id: 'link', label: t.sheet, icon: <Link2 aria-hidden="true" />, onSelect: link }, errandGoes(one).includes('missed') && { id: 'missed', label: t.missed, icon: <UserX aria-hidden="true" />, separated: true, onSelect: () => ask('missed') }, errandGoes(one).includes('off') && { id: 'off', label: t.off, icon: <Ban aria-hidden="true" />, onSelect: () => ask('off') }]} /> : <Button variant="ghost" onClick={link}><Link2 aria-hidden="true" />{t.sheet}</Button>}
        <span>{asks ? <Button variant="ghost" onClick={() => ask()}>{t.cancel}</Button> : there && left ? (left === 1 ? t.stepsLeftOne : fill(t.stepsLeft, { n: left })) : ''}</span>
        {asks === 'part' || asks === 'sign' || asks === 'move' ? null : asks ? <Button size="lg" onClick={() => move(asks === 'unsigned' ? 'done' : asks)}>{asks === 'unsigned' ? t.finish : names[asks]}</Button> : next ? <Button size="lg" disabled={next === 'done' && left > 0} onClick={press}>{next === 'going' ? <Navigation aria-hidden="true" /> : <Check aria-hidden="true" />}{names[next]}</Button> : one.state === 'missed' ? <Button size="lg" onClick={() => ask('move')}>{t.another}</Button> : null}
      </footer>
    </article></div>
  )
}
function Did({ one, onSay }: { one: Errand; onSay: (did: string) => void }) {
  const t = useT(), [words, setWords] = useState(one.did ?? '')
  return <Field label={t.did} help={t.didHint}>{(props) => <Textarea {...props} rows={3} maxLength={2000} value={words} onChange={(event) => setWords(event.target.value)} onBlur={() => { if (words.trim() !== (one.did ?? '')) onSay(words.trim()) }} />}</Field>
}
/** Their name, and the name drawn by hand. The phone is turned round to them for this. */
function Sign({ who, onSign, onNo }: { who: string; onSign: (name: string, ink: string) => void; onNo: () => void }) {
  const t = useT(), [name, setName] = useState(who), [ink, setInk] = useState<InkStroke[]>([])
  return <section className="ws-dlv-ask ws-aft-pad"><h2 className="ws-dlv-h">{t.sign}</h2><Field label={t.signName}>{(props) => <Input {...props} value={name} autoComplete="off" onChange={(event) => setName(event.target.value)} />}</Field><SignaturePad strokes={ink} onChange={setInk} noFiles /><div className="ws-dlv-two"><Button variant="ghost" onClick={onNo}>{t.noSign}</Button><Button size="lg" disabled={!ink.length || !name.trim()} onClick={() => { const png = signatureToPng(ink, undefined, undefined, '#1c2128'); if (png) onSign(name, png) }}><Check aria-hidden="true" />{t.finish}</Button></div></section>
}
