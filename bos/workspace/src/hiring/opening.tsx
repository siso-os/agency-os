// origin: siso build. One job: the people on their way through its steps, and the job itself, said as a sentence, with its words, its questions and its steps.
import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, PencilLine, Plus, Star, X } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { Switch } from '@siso-blocks/bos/desk'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Two } from '../base/list.tsx'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Board } from '../base/board.tsx'
import { Fill } from '../base/fill.tsx'
import { isOwner } from '../base/line.ts'
import { newId, type Lang } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { DayFill, Keep, Says } from '../base/says.tsx'
import { exact, TypedMoney, TypedText } from '../base/type-over.tsx'
import { go, promised } from '../base/words.ts'
import { gapsIn, type Block } from '../docs/door.ts'
import { Sheet } from '../docs/sheet.tsx'
import { useCopied } from '../doors/use-window.ts'
import { dayKey } from '../fields/values.ts'
import { addAd, shutOpening, toStep } from './acts.ts'
import { WORK_AS, type Hopeful, type JobAsk, type Opening, type PayPer } from './kinds.ts'
import { adOf, isGoing, isSlug, JOBS, looksAfter, paySays, PER_SAID, say, sinceOf, starsOf, stepOf, waitsLong, WORK_SAID, wrongOpening, type NotOpen } from './jobs.ts'
import { useHireT, type HireT } from './words.ts'

const DAY = 86_400_000
const whySays = (t: HireT, why: NotOpen) => ({ title: t.whyTitle, slug: t.whySlug, words: t.whyWords, gap: t.lacks, steps: t.whySteps, lead: t.whyLead, day: t.whyDay, pay: t.whyPay })[why]

/** Everybody on their way, step by step, and under it whoever has an answer. */
export function Way({ opening, all }: { opening: Opening; all: Hopeful[] }) {
  const t = useHireT(), box = useBox(), { toast } = useToast(), now = Date.now(), going = all.filter(isGoing), done = all.filter((one) => one.end).sort((a, z) => z.end!.at - a.end!.at)
  const move = (id: string, step: string) => { const one = box.one('hopeful', id), to = opening.steps.find((each) => each.id === step); if (!one || !to || one.step === step) return; toStep(box, opening, one, step); toast({ type: 'success', title: fill(t.movedTo, { name: one.name, step: to.name }), action: { label: t.back, onClick: () => { box.undo() } } }) }
  if (!all.length) return <Nothing under scene="call-floor" title={t.none} line={opening.on ? t.pageLine : t.emptyLine} />
  return (
    <div className="hr-people">
      {going.length ? <Board label={t.people} move={t.move} empty={t.nobodyHere} onMove={move} onOpen={(id) => go('hiring', 'who', id)} cols={opening.steps.map((step) => ({
        id: step.id, name: step.name, cards: going.filter((one) => stepOf(opening, one).id === step.id).sort((a, z) => a.at - z.at).map((one) => {
          const days = Math.floor((now - sinceOf(one)) / DAY), stars = starsOf(one), late = waitsLong(one, now)
          return { id: one.id, stale: late, shows: <><b className="hr-name"><Face name={one.name} size={24} />{one.name}</b>{one.words ? <small className="hr-says">{one.words}</small> : null}{stars === undefined && days < 1 ? null : <div className="ws-sboard-meta">{stars === undefined ? <span /> : <strong className="hr-star"><Star aria-hidden="true" />{exact(Math.round(stars * 10) / 10)}</strong>}{late ? <em>{fill(t.wait, { n: days })}</em> : days > 0 ? <span>{fill(t.days, { n: days })}</span> : null}</div>}</> }
        }),
      }))} /> : null}
      {done.length ? <details className="hr-done" open={!going.length}><summary>{t.out} <small>{exact(done.length)}</small></summary><ul>{done.map((one) => <li key={one.id}><button type="button" onClick={() => go('hiring', 'who', one.id)}><Two who={one.name} top={one.name} under={`${one.end!.is === 'yes' ? t.said : one.end!.is === 'no' ? t.saidNo : t.saidAway} · ${promised(dayKey(one.end!.at))}`} /></button></li>)}</ul></details> : null}
    </div>
  )
}

/** The job itself. Whoever does not look after it reads it. */
export function About({ opening: one, live }: { opening: Opening; /** It can be read on the web from here. */ live: boolean }) {
  const t = useHireT(), box = useBox(), house = useHouse(), { lang, currency } = house, me = useMe(), { toast } = useToast(), people = useAll('person').filter((each) => !each.agent && !each.left && each.access !== 'guest'), docs = useAll('doc'), hopefuls = useAll('hopeful'), today = dayKey(Date.now()), mine = looksAfter(me, one)
  const [shown, setShown] = useState<Lang>(() => adOf(box, one, lang)?.lang ?? lang), id = one.docs[shown], doc = docs.find((each) => each.id === id && !each.bin), gaps = doc ? gapsIn(doc) : [], why = wrongOpening(box, { ...one, on: true }, today), address = `${typeof location === 'undefined' ? '' : location.origin}${JOBS}/${one.slug}`, [did, copy] = useCopied(address)
  const put = (part: Partial<Opening>) => box.patch('opening', one.id, { ...part, at: Date.now() }), name = (each: string) => box.one('person', each)?.name ?? '…', leads = isOwner(me) || one.lead === me.id || one.by === me.id, team = one.team ?? []
  const slug = (typed: string) => { const next = typed.trim().toLowerCase(); if (!isSlug(next) || box.all('opening').some((each) => each.id !== one.id && each.slug === next)) toast({ type: 'error', title: t.whySlug }); else put({ slug: next }) }
  const open = () => { put({ on: true, shut: undefined }); toast({ type: 'success', title: t.opened }) }, off = () => { put({ on: false }); toast({ type: 'success', title: t.closedNow, action: { label: t.back, onClick: () => { box.undo() } } }) }
  const pay = (part: Partial<NonNullable<Opening['pay']>>) => put({ pay: { per: 'month', ...one.pay, ...part } }), said = paySays(one.pay, currency, lang)
  return (
    <div className="hr-about" inert={!mine}>
      <Says>{t.seek}{' '}<TypedText label={t.what} value={one.title} onSave={(title) => put({ title: title.slice(0, 120) })} />{', '}
        <Fill label={t.work} said={say(WORK_SAID[one.work], lang).toLowerCase()} items={WORK_AS.map((each) => ({ id: each, label: say(WORK_SAID[each], lang) }))} chosen={[one.work]} onPick={(work) => put({ work: work as Opening['work'] })} />{' '}{t.at}{' '}
        <TypedText bare label={t.where} holder={t.atHint} value={one.where ?? ''} onSave={(where) => put({ where: where.slice(0, 80) || undefined })} />{' '}
        <Fill label={t.where} said={one.far ? t.anywhere : t.here} items={[{ id: 'here', label: t.here }, { id: 'far', label: t.anywhere }]} chosen={[one.far ? 'far' : 'here']} onPick={(at) => put({ far: at === 'far' ? true : undefined })} />{', '}{t.for}{' '}
        <Keep><Fill label={t.payAsk} said={said ? `${said}${one.pay?.hidden ? ` (${t.hiddenPay})` : ''}` : t.noPay}>{(close) => (
          <div className="hr-pay">
            <label><span>{t.from}</span><TypedMoney label={t.from} currency={currency} own value={one.pay?.from} onSave={(from) => pay({ from })} /></label>
            <label><span>{t.till}</span><TypedMoney label={t.till} currency={currency} own value={one.pay?.to} onSave={(till) => pay({ to: till })} /></label>
            <div className="hr-pers" role="radiogroup" aria-label={t.per}>{(Object.keys(PER_SAID) as PayPer[]).map((per) => <button key={per} type="button" role="radio" aria-checked={(one.pay?.per ?? 'month') === per} onClick={() => pay({ per })}>{say(PER_SAID[per], lang)}</button>)}</div>
            <div className="hr-show"><span>{t.showPay}</span><Switch checked={!one.pay?.hidden} label={t.showPay} onCheckedChange={(on) => pay({ hidden: on ? undefined : true })} /></div>
            {one.pay ? <Button size="sm" variant="ghost" onClick={() => { put({ pay: undefined }); close() }}>{t.noShow}</Button> : null}
          </div>
        )}</Fill>.</Keep>{' '}
        <span inert={!leads}><Fill label={t.byAsk} said={name(one.lead)} items={people.map((each) => ({ id: each.id, label: each.name }))} chosen={[one.lead]} onPick={(lead) => put({ lead, team: team.filter((each) => each !== lead) })} />{' '}{t.by}{' '}{t.with}{' '}
          <Keep><Fill label={t.withAsk} said={team.length ? team.map(name).join(', ') : t.nobodyElse} items={people.filter((each) => each.id !== one.lead).map((each) => ({ id: each.id, label: each.name }))} chosen={team} onPick={(each) => put({ team: team.includes(each) ? team.filter((had) => had !== each) : [...team, each] })} />.</Keep></span>{' '}
        {t.until}{' '}<Keep><DayFill label={t.untilAsk} said={one.until ? fill(t.untilDay, { day: promised(one.until) }) : t.noEnd} {...(one.until ? { day: one.until } : {})} least={today} onPick={(until) => put({ until })}>{(close) => (one.until ? <Button size="sm" variant="ghost" onClick={() => { put({ until: undefined }); close() }}>{t.noEnd}</Button> : null)}</DayFill>.</Keep>
      </Says>
      {why ? <div className="hr-gaps" role="status"><b>{whySays(t, why)}</b>{why === 'gap' ? <ul>{gapsIn(adOf(box, one, lang)!.doc).slice(0, 6).map((each) => <li key={each}>{each.slice(1, -1)}</li>)}</ul> : null}</div> : null}
      <footer className="hr-acts">
        {one.on ? <Button variant="outline" onClick={off}>{t.offWeb}</Button> : <Button disabled={!!why} onClick={open}>{t.toWeb}</Button>}
        {doc ? <Button {...(gaps.length ? {} : { variant: 'outline' as const })} onClick={() => go('docs', doc.id)}><PencilLine aria-hidden="true" />{t.write}</Button> : null}
        {one.on && !why && live ? <><Button variant="outline" onClick={() => void copy()}>{did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{did ? t.copied : t.copy}</Button><a className="ws-quiet hr-see" href={`${JOBS}/${one.slug}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t.see}</a></> : null}
        {one.shut ? null : <Button variant="ghost" onClick={() => { shutOpening(box, one); toast({ type: 'success', title: t.closed, action: { label: t.back, onClick: () => { box.undo() } } }) }}>{t.close}</Button>}
      </footer>

      <section><header className="hr-head"><h2>{t.text}</h2><div className="hr-langs" role="tablist" aria-label={t.text}>{(['en', 'vi'] as const).map((each) => <button key={each} type="button" role="tab" aria-selected={each === shown} onClick={() => setShown(each)}>{t[each]}</button>)}</div></header>
        {doc ? <article className="hr-text"><h3>{doc.title || one.title}</h3><Sheet blocks={doc.body as Block[]} /></article> : <p className="hr-quiet">{fill(t.notIn, { lang: t[shown] })} <button type="button" className="ws-quiet" onClick={() => go('docs', addAd(box, one, shown))}>{fill(t.writeIn, { lang: t[shown] })}</button></p>}
        <p className="hr-quiet">{t.address} {JOBS}/<TypedText label={t.address} cell value={one.slug} onSave={slug} /></p>
      </section>
      <Asks one={one} put={put} />
      <Steps one={one} held={new Set(hopefuls.filter((each) => each.opening === one.id && isGoing(each)).map((each) => each.step))} put={put} />
    </div>
  )
}

type Put = (part: Partial<Opening>) => void
function Asks({ one, put }: { one: Opening; put: Put }) {
  const t = useHireT(), set = (id: string, part: Partial<JobAsk>) => put({ asks: one.asks.map((ask) => (ask.id === id ? { ...ask, ...part } : ask)) }), as = { line: t.line, text: t.long, yes: t.yesno }
  return (
    <section><h2>{t.asks}</h2><p className="hr-quiet">{t.asksLine}</p>
      <ul className="hr-list">{one.asks.map((ask) => <li key={ask.id}><TypedText cell wide label={t.ask} value={ask.words} onSave={(words) => set(ask.id, { words: words.slice(0, 200) })} />
        <span className="ws-says" data-small><Fill label={t.ask} said={as[ask.as]} items={(['line', 'text', 'yes'] as const).map((id) => ({ id, label: as[id] }))} chosen={[ask.as]} onPick={(id) => set(ask.id, { as: id as JobAsk['as'] })} /> <Fill label={t.must} said={ask.must ? t.must : t.may} items={[{ id: 'may', label: t.may }, { id: 'must', label: t.must }]} chosen={[ask.must ? 'must' : 'may']} onPick={(id) => set(ask.id, { must: id === 'must' ? true : undefined })} /></span>
        <button type="button" className="ws-out" aria-label={`${t.dropAsk}: ${ask.words}`} title={t.dropAsk} onClick={() => put({ asks: one.asks.filter((each) => each.id !== ask.id) })}><X aria-hidden="true" /></button></li>)}</ul>
      {one.asks.length < 8 ? <Adds label={t.addAsk} onAdd={(words) => put({ asks: [...one.asks, { id: newId().slice(0, 8), words: words.slice(0, 200), as: 'line' }] })} /> : null}
    </section>
  )
}
function Steps({ one, held, put }: { one: Opening; held: ReadonlySet<string>; put: Put }) {
  const t = useHireT(), swap = (n: number, to: number) => { const steps = [...one.steps], [had] = steps.splice(n, 1); steps.splice(to, 0, had!); put({ steps }) }
  return (
    <section><h2>{t.steps}</h2><p className="hr-quiet">{t.stepsLine}</p>
      <ol className="hr-list">{one.steps.map((step, n) => <li key={step.id}><TypedText cell wide label={t.step} value={step.name} onSave={(name) => put({ steps: one.steps.map((each) => (each.id === step.id ? { ...each, name: name.slice(0, 60) } : each)) })} />
        {n > 1 ? <button type="button" className="ws-out" aria-label={`↑ ${step.name}`} onClick={() => swap(n, n - 1)}><ArrowUp aria-hidden="true" /></button> : null}{n > 0 && n < one.steps.length - 1 ? <button type="button" className="ws-out" aria-label={`↓ ${step.name}`} onClick={() => swap(n, n + 1)}><ArrowDown aria-hidden="true" /></button> : null}
        {n > 0 ? <button type="button" className="ws-out" disabled={held.has(step.id)} aria-label={`${t.dropStep}: ${step.name}`} title={held.has(step.id) ? t.stepHeld : t.dropStep} onClick={() => put({ steps: one.steps.filter((each) => each.id !== step.id) })}><X aria-hidden="true" /></button> : null}</li>)}</ol>
      {one.steps.length < 10 ? <Adds label={t.addStep} onAdd={(name) => put({ steps: [...one.steps, { id: newId().slice(0, 8), name: name.slice(0, 60) }] })} /> : null}
    </section>
  )
}
/** One more line: typed, and there on Enter. */
function Adds({ label, onAdd }: { label: string; onAdd: (words: string) => void }) {
  const [words, setWords] = useState(''), add = () => { if (words.trim()) onAdd(words.trim()); setWords('') }
  return <form className="hr-adds" onSubmit={(event) => { event.preventDefault(); add() }}><Plus aria-hidden="true" /><input aria-label={label} placeholder={label} value={words} maxLength={200} onChange={(event) => setWords(event.target.value)} onBlur={add} /></form>
}
