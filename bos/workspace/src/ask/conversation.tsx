// origin: siso build. The conversation beside the page: what was asked, what is being read, the answer and the rows it stands on, and one line to write in.
// It is beside the page on a desk and a whole sheet on a phone. What it says never moves once it stands, and the end is followed only by who is at the end.
import { Suspense, useCallback, useContext, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowDown, ChevronRight, MousePointer2, PanelTop, SquarePen, X } from 'lucide-react'
import { AnswerText, AskBox, AskSign, Button, useStick } from '@siso-blocks/bos/ui'
import { PagePicture } from '../base/art.tsx'
import { late } from '../base/late.ts'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner, works } from '../base/line.ts'
import { usePhone } from '../base/turn.ts'
import { count, to, usePath, when } from '../base/words.ts'
import { useAround } from '../chat/use-around.ts'
import { showHow } from '../every-page/api.ts'
import { EveryModule, type Module } from '../modules.tsx'
import { useTableWords } from '../tables/table-words.ts'
import { MissingQuestions, Told } from '../ways/index.ts'
import { sellsHere } from '../today/is.ts'
import { aboutOf, type Scope } from './about.ts'
import { Parts } from './parts.tsx'
import { Quotes } from './quotes.tsx'
import { stepSays, useAskWords } from './say.ts'
import { offersOn, scopeOf, useTalk, type Talk, type Turn } from './talk.ts'
import { Hears, MicButton, SpeakNote } from './speak.tsx'
import { useAsked } from './use-asked.ts'
import { useHearing } from './use-hearing.ts'
import './ask.css'

const Act = late(() => import('./act.tsx'))
const place = (href: string) => href.replace(/^#\//, '').split(/[/?]/)[0] ?? ''

/** One quiet line of what was read, which opens. While it is still reading it says what, as it happens. */
function Read({ turn }: { turn: Turn }) {
  const box = useBox(), t = useAskWords(), whom = !turn.about ? '' : turn.scope === 'all' ? (sellsHere(box) ? t.wholeShop : t.whole) : t.only.replace('{who}', turn.about.name), scoped = whom ? <><b>{whom}</b>{' '}</> : null, { lang } = useHouse(), said = (turn.read ?? []).filter((one) => one.n).map((one) => count(one.n, one.what, lang)), running = turn.steps.findLast((one) => one.state === 'running')
  if (turn.state === 'reading') return <p className="ask-read" role="status" data-runs=""><i aria-hidden="true" />{scoped}{running?.what ?? t.reading}</p>
  if (said.length) return <p className="ask-read">{scoped}<span>{t.read.replace('{what}', said.length > 1 ? t.and.replace('{a}', said.slice(0, -1).join(', ')).replace('{b}', said.at(-1)!) : said[0]!)}</span></p>
  if (!turn.steps.length) return scoped ? <p className="ask-read">{scoped}</p> : null
  return <details className="ask-steps"><summary><ChevronRight aria-hidden="true" />{stepSays(turn.steps.at(-1)!)}</summary><ol>{turn.steps.map((one) => <li key={one.id} data-state={one.state}>{stepSays(one)}</li>)}</ol></details>
}

/** A question, not two words to look something up by. */
const isAsking = (words: string) => /\?\s*$/.test(words) || /^(what|who|whose|whom|when|where|why|how|which|is|are|was|were|do|does|did|can|could|should|has|have|will|would|ai|sao|tại sao|bao|khi nào|làm sao|có phải)\b/iu.test(words.trim()) || /(không|chưa|gì|nào|đâu|sao|bao nhiêu)\s*$/iu.test(words.trim())

function Said({ turn, talk, fresh, modules, onAgain, onPass }: { turn: Turn; talk: Talk; /** It comes while they look, so it settles in; what stood before simply stands. */ fresh: boolean; modules: Module[]; onAgain: () => void; onPass: () => void }) {
  const box = useBox(), t = useAskWords(), me = useMe(), every = useContext(EveryModule), people = useAll('person'), who = people.filter((one) => isOwner(one) && works(one) && one.id !== me.id)[0]?.name, named = (id: string) => every.find((one) => one.id === id)?.label ?? id, icon = (id: string) => modules.find((one) => one.id === id)?.icon
  return <section className="ask-turn" data-state={turn.state} data-fresh={fresh || undefined}>
    <p className="ask-asked"><span className="sr-only">{t.you}: </span>{turn.asked}</p>
    <div className="ask-answer">
      <Read turn={turn} />
      {turn.say ? <div className="ask-say"><AnswerText text={turn.say} coming={turn.state === 'saying'} settles={fresh} /></div> : null}
      {turn.parts?.length ? <Parts all={turn.parts} act={(need) => <Suspense fallback={<div className="ask-act" aria-busy="true" />}><Act id={need} turn={turn} talk={talk} modules={modules} /></Suspense>} /> : null}
      {turn.by === 'docs' ? turn.told ? <Told id={turn.told} /> : <Quotes all={turn.quotes ?? []} /> : null}
      {turn.found.length ? <div className="ask-rows">{isAsking(turn.asked) ? <p className="ask-none">{t.mentions}</p> : <h4>{t.found}</h4>}<ul>{turn.found.map((one) => <li key={one.href}><a href={one.href}><PagePicture id={place(one.href)} icon={icon(place(one.href))} size={24} /><span><b>{one.title}</b>{one.line ? <small>{one.line}</small> : null}</span></a></li>)}</ul></div> : null}
      {turn.state === 'stopped' ? <p className="ask-quiet">{t.stopped} <button type="button" onClick={onAgain}>{t.again}</button></p> : null}
      {turn.state === 'broke' ? <p className="ask-quiet" role="alert">{t.broke} <button type="button" onClick={onAgain}>{t.again}</button></p> : null}
      {turn.state === 'shut' && turn.shut ? <div className="ask-say"><p>{(turn.shut.why === 'off' ? t.off : turn.shut.why === 'part' ? (who ? t.partly : t.partlyAlone) : who ? t.locked : t.lockedAlone).replace('{place}', named(turn.shut.place)).replace('{who}', who ?? '')}</p></div> : null}
      {turn.state === 'lost' ? <div className="ask-say"><p><em>{t.none}</em></p><p>{t.noneLine}{!isOwner(me) && who ? ` ${t.noneWho.replace('{who}', who)}` : ''}</p>{isOwner(me) && !box.still ? <p className="ask-quiet">{t.noneKept} <a href={to('docs', 'new')}>{t.noneWrite}</a></p> : null}</div> : null}
      {(turn.state === 'lost' || turn.state === 'shut') && !isOwner(me) && who ? turn.passed ? <p className="ask-quiet" role="status">{t.passed.replace('{who}', who)}</p> : <Button variant="outline" size="sm" onClick={onPass}>{t.passOn.replace('{who}', who)}</Button> : null}
      {turn.state === 'done' && turn.from?.length ? <p className="ask-from"><span>{t.sources}</span>{turn.from.map((one) => <a key={one.id} href={one.href}><PagePicture id={place(one.href)} icon={icon(place(one.href))} size={18} />{one.title}</a>)}</p> : null}
    </div>
  </section>
}

export function Conversation({ modules, asked, onClose }: { modules: Module[]; /** Asked at once, for each new object. */ asked?: { words: string }; onClose: () => void }) {
  const box = useBox(), t = useAskWords(), me = useMe(), phone = usePhone(), w = useTableWords(), path = usePath(), at = path[0], { lang, name: business } = useHouse(), talk = useTalk(box)
  const around = useAround(modules.find((one) => one.id === at)?.label ?? '', { picked: (n) => t.picked.replace('{n}', String(n)), filter: (test, date) => (date && test.is === 'over' ? w.after : date && test.is === 'under' ? w.before : w[test.is]).toLowerCase() })
  const scroller = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null), { below, toEnd, follow } = useStick(scroller, content, () => content.current?.querySelector<HTMLElement>('.ask-turn:last-child')), born = useRef(Date.now())
  // What the page is about, and which of the two they chose for it. Another page, and the words decide again.
  const about = aboutOf(box, path), [chose, setChose] = useState<{ id: string; scope: Scope } | null>(null), last = talk.turns.at(-1), scope: Scope = about && chose?.id === about.id ? chose.scope : about && last?.about?.id === about.id && !talk.draft.trim() ? last.scope : scopeOf(talk.draft, about, lang), told = around.told()
  const where = useRef({ modules, near: told, about, scope: undefined as Scope | undefined }); where.current = { modules, near: told, about, scope: about && chose?.id === about.id ? chose.scope : undefined }
  const ask = useCallback((words: string) => { void talk.ask(words, where.current); follow() }, [talk, follow])
  /** Pressing the other one asks the last question again for it; with a new one half written it only says what that one is for. */
  const choose = (next: Scope) => { if (!about) return; setChose({ id: about.id, scope: next }); if (last?.about?.id === about.id && last.scope !== next && !talk.draft.trim()) { void talk.widen(last, next, where.current); follow() } }
  useAsked(asked, ask)
  const { ear, into, turn: turnEar } = useHearing(lang === 'vi' ? 'vi' : 'en', ask), hears = ear.on || ear.state === 'ends', keepWords = (words: string) => { if (words) talk.write([talk.draft.trim(), words].filter(Boolean).join(' ')) }
  const onKeyDown = (event: KeyboardEvent) => { if (event.key !== 'Escape' || event.defaultPrevented) return; event.preventDefault(); event.stopPropagation(); if (hears) keepWords(ear.drop()); else if (talk.busy) talk.stop(); else onClose() }
  const offers = useMemo(() => (talk.turns.length ? [] : offersOn(box, at ?? 'home', modules, about)), [talk.turns.length, box, box.beat, at, modules, about?.id])
  const sees = around.all.map((one) => one.words).join(', '), here = modules.find((one) => one.id === (at ?? 'home'))
  const sign = (large?: boolean) => <AskSign full={large} size={large ? 56 : undefined} content={content} writing={last?.state === 'saying' ? last.say : undefined} level={ear.state === 'hears' && ear.measures ? ear.level : undefined} />
  const picture = (id: string) => <i className="ask-of" aria-hidden="true"><PagePicture id={id} icon={modules.find((one) => one.id === id)?.icon} size={32} /></i>
  return <div className="ask" onKeyDown={onKeyDown}>
    <header><h2>{talk.turns.length ? sign() : null}{t.ask}</h2>
      {talk.turns.length ? <button type="button" aria-label={t.fresh} title={t.fresh} onClick={() => talk.fresh()}><SquarePen aria-hidden="true" /></button> : null}
      <button type="button" aria-label={t.shut} title={t.shut} onClick={onClose}><X aria-hidden="true" /></button></header>
    <span className="sr-only" role="status">{hears ? t.hearing : last?.state === 'saying' ? t.writing : null}</span>
    <div className="ask-scroll" ref={scroller} tabIndex={-1}>
      <div className="ask-turns" ref={content} role="log" aria-busy={talk.busy}>
        {talk.turns.length ? talk.turns.map((one) => <Said key={one.id} turn={one} talk={talk} fresh={one.at >= born.current} modules={modules} onAgain={() => void talk.again(one, { ...where.current, about: one.about, scope: one.scope })} onPass={() => talk.pass(one)} />)
          : <div className="ask-hello">{sign(true)}<h3>{t.hello}</h3>{offers.length ? <ul>{offers.map((one) => <li key={one.id}><button type="button" onClick={() => ask(one.words)}>{picture(one.place)}<span>{one.words}{one.line ? <small>{one.line}</small> : null}</span><ChevronRight aria-hidden="true" /></button></li>)}</ul> : null}{here ? <ul className="ask-how"><li><button type="button" onClick={() => { onClose(); showHow(here.id) }}><i className="ask-of" aria-hidden="true"><MousePointer2 /></i><span>{t.how.replace('{page}', here.label)}<small>{t.howLine}</small></span><ChevronRight aria-hidden="true" /></button></li></ul> : null}{talk.before ? <><h4>{t.earlier}</h4><ul><li><button type="button" onClick={() => talk.resume()}><span>{talk.before.at(-1)!.asked}<small>{when(talk.before.at(-1)!.at)}{talk.before.length > 1 ? ` · ${t.asked.replace('{n}', String(talk.before.length))}` : ''}</small></span><ChevronRight aria-hidden="true" /></button></li></ul></> : null}{isOwner(me) && modules.some((one) => one.id === 'docs') ? <MissingQuestions /> : null}</div>}
      </div>
    </div>
    <div className="ask-foot">
      {below ? <div className="ask-end"><button type="button" onClick={() => toEnd(true)}><ArrowDown aria-hidden="true" />{t.end}</button></div> : null}
      <SpeakNote ear={ear} name={business} />
      <AskBox compact collapsible={false} defaultOpen autoFocus={!phone} label={t.write} placeholder={talk.turns.length ? t.more : t.write} draft={talk.draft} onDraft={(text) => talk.write(text)} onAsk={ask} busy={talk.busy} onStop={() => talk.stop()} instead={hears ? <Hears ear={ear} into={into} phone={phone} onLang={turnEar} /> : undefined} tools={<MicButton ear={ear} into={into} onDrop={keepWords} />} />
      {about ? <div className="ws-two ask-scope" role="radiogroup" aria-label={t.forWhat} onKeyDown={(event) => { if (/^Arrow(Left|Right)$/.test(event.key)) { event.preventDefault(); const next = scope === 'this' ? 'all' : 'this'; choose(next); event.currentTarget.querySelector<HTMLElement>(`[data-scope='${next}']`)?.focus() } }}>{(['this', 'all'] as const).map((one) => <button key={one} type="button" role="radio" data-scope={one} aria-checked={scope === one} tabIndex={scope === one ? 0 : -1} onClick={() => choose(one)}>{one === 'this' ? about.name : sellsHere(box) ? t.wholeShop : t.whole}</button>)}</div>
        : at === 'home' || !around.some ? null : around.all.length ? <p className="ask-sees"><PanelTop aria-hidden="true" /><span>{t.sees} <b>{sees}</b></span><button type="button" aria-label={t.drop.replace('{what}', sees)} title={t.drop.replace('{what}', sees)} onClick={() => around.drop('page')}><X aria-hidden="true" /></button></p> : <p className="ask-sees"><button type="button" onClick={around.again}>{t.look}</button></p>}
    </div>
  </div>
}
