// origin: siso build. Practice: somebody is played and answers, or one films oneself. Nothing of it is anywhere else until it is sent, and whoever leaves takes it with them.
import { PaperGuest } from '@siso-blocks/bos/papercut'
import { useState, type ReactNode } from 'react'
import { ArrowRight, Camera, Clapperboard, Mic, RotateCcw, Send, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { Button, Textarea, useToast } from '@siso-blocks/bos/ui'
import { Scenery, Waiting } from '../base/art.tsx'
import { useHouse } from '../base/box.ts'
import { calledBy } from '../base/called.ts'
import { newId, type PracticeSaid } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to, when } from '../base/words.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { useAwake } from '../numbers/hooks.ts'
import { sayDay } from '../rota/say.ts'
import { useHear } from '../ways/use-hear.ts'
import { sendPractice } from './acts.ts'
import { MOST, asksFor, clockOf } from './film.ts'
import { looker } from './mine.tsx'
import { PARTS, moodOf, noticed, partNamed, partsFor, replyTo, say, type End, type Part } from './play.ts'
import { focusOf } from './may.ts'
import { keyOf, resultIn, standing } from './score.ts'
import { useCoach, useEnd } from './use-coach.ts'
import { useCamera } from './use-film.ts'
import { useVoice } from './use-voice.ts'
import { Film } from './work.tsx'
import { isSays, put, signSays, useT } from './words.ts'

export function PracticePage({ nav }: { nav: ReactNode }) {
  const { box } = useCoach(), t = useT(), { lang } = useHouse(), fit = box.one('rubric', focusOf(box, box.me)?.rubric)?.fit, mine = box.all('practice').filter((one) => one.who === box.me).sort((a, z) => z.at - a.at)
  return <div className="ws-sheet co-page"><Head title={t.title}>{nav}</Head>
    <div className="co-try"><section><h2>{t.practiceHead}</h2><p>{t.practiceLine}</p>
      <ul className="co-cast">{partsFor(fit).map((one) => <li key={one.id}><a href={to('coach', 'practice', one.id)}><PaperGuest id={one.id} /><b>{say(one.title, lang)}</b><small>{one.who}. {say(one.line, lang)}</small></a></li>)}</ul></section>
      <section className="co-set"><Scenery name="studio-set" width={420} /><div><Button size="lg" onClick={() => go('coach', 'practice', 'film')}><Camera aria-hidden="true" />{t.filmMe}</Button><p>{t.filmLine}</p></div></section></div>
    {mine.length ? <section><h3>{t.mine}</h3><ul className="co-rows">{mine.map((one) => { const key = keyOf({ of: 'practice', id: one.id }, box.me), found = standing(box, key); return <li key={one.id}><a href={to('coach', key)}>{one.how === 'film' ? <span className="co-kindof"><Clapperboard aria-hidden="true" /></span> : <Face name={partNamed(one.name)?.who ?? one.name} size={40} />}<span><b>{one.name}</b><small>{found ? isSays(t, resultIn(box, found).is) : t.waits}, {when(one.at)}</small></span><ArrowRight aria-hidden="true" /></a></li> })}</ul></section> : null}
  </div>
}
export function PracticeOne({ id }: { id?: string }) {
  const t = useT(), { lang } = useHouse(), part = PARTS.find((one) => one.id === id)
  return <Opened open={!!id} onClose={() => go('coach', 'practice')} title={part ? say(part.title, lang) : id === 'film' ? t.filmMe : t.gone} description={part ? say(part.line, lang) : id === 'film' ? t.filmLine : undefined}>{!id ? null : part ? <Talk key={part.id} part={part} /> : id === 'film' ? <Booth /> : <NotHere bare title={t.gone} line={t.goneLine} onBack={() => go('coach', 'practice')} backLabel={t.practice} />}</Opened>
}

const opens = (part: Part, words: string): PracticeSaid[] => [{ id: `${part.id}-0`, by: 'them', words, at: 0 }]
function Talk({ part }: { part: Part }) {
  const { box, now } = useCoach(), t = useT(), { lang } = useHouse(), { toast } = useToast(), first = say(part.first, lang), [began, setBegan] = useState(() => Date.now()), [said, setSaid] = useState(() => opens(part, first)), [end, setEnd] = useState<End | 'enough'>(), [draft, setDraft] = useState(''), foot = useEnd(said.length + (end ? 1 : 0)), name = calledBy(part.who)
  const answer = (words: string) => { const mine = words.trim(); if (!mine || end) return; const at = Date.now() - began, all: PracticeSaid[] = [...said, { id: newId(), by: 'me', words: mine, at }], back = replyTo(part, all, lang); setSaid([...all, { id: newId(), by: 'them', words: back.words, at: at + 1 }]); setDraft(''); if (back.end) setEnd(back.end) }
  const ear = useHear(lang, { onWords: setDraft, onDone: answer }), voice = useVoice(lang, said.findLast((one) => one.by === 'them')?.words)
  const again = () => { setSaid(opens(part, first)); setEnd(undefined); setBegan(Date.now()); setDraft('') }
  const rubric = box.all('rubric').find((one) => !one.off && part.fit.includes(one.fit)) ?? box.all('rubric').find((one) => !one.off), boss = looker(box, box.me), signs = end ? noticed(part, said) : []
  const send = async () => { if (!rubric) return; const one = await sendPractice(box, { rubric: rubric.id, name: say(part.title, lang), how: 'talk', said, long: said.at(-1)!.at }); toast({ type: 'success', title: t.sentGood }); go('coach', keyOf({ of: 'practice', id: one.id }, box.me)) }
  return <div className="co-play">
    <header><PaperGuest id={part.id} mood={moodOf(part, said, lang, end === 'enough' ? undefined : end)} beat={said.filter((one) => one.by === 'them').length - 1} hears={!!draft && !end} /><span><b>{part.who}</b><small>{t.scripted}</small></span>{voice.can ? <button type="button" className="co-press" aria-label={voice.on ? t.aloudOn : t.aloudOff} title={voice.on ? t.aloudOn : t.aloudOff} aria-pressed={voice.on} onClick={voice.turn}>{voice.on ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}</button> : null}</header>
    <ol className="co-talk" aria-live="polite">{said.map((one) => <li key={one.id} data-mine={one.by === 'me' || undefined}><p><span>{one.words}</span></p></li>)}</ol>
    {end ? <section className="co-end"><h2>{end === 'glad' ? put(t.endedGlad, { who: name }) : end === 'gone' ? put(t.endedGone, { who: name }) : t.noticed}</h2><p className="co-soft">{end === 'enough' ? '' : `${t.noticed}. `}{t.noticedLine}</p>
      <ul className="co-signs">{signs.map((one) => <li key={one.sign} data-on={!!one.at || undefined}><i aria-hidden="true" />{signSays(t, one.sign)}{one.at ? null : <small>{t.s_not}</small>}</li>)}</ul>
      <div className="co-does">{boss && rubric ? <Button size="lg" onClick={() => void send()}><Send aria-hidden="true" />{t.sendLook}</Button> : null}<Button size="lg" variant={boss && rubric ? 'secondary' : 'default'} onClick={again}><RotateCcw aria-hidden="true" />{t.tryAgain}</Button><Button size="lg" variant="ghost" onClick={() => go('coach', 'practice')}><Trash2 aria-hidden="true" />{t.throwAway}</Button></div>{boss && rubric ? <p className="co-soft">{put(t.sendTo, { who: boss.name })}</p> : null}</section>
      : <form className="co-saying" onSubmit={(event) => { event.preventDefault(); answer(draft) }}><Textarea rows={1} aria-label={t.sayHint} placeholder={ear.hears ? '…' : t.sayHint} value={draft} maxLength={600} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} />
        {ear.can ? <button type="button" className="co-mic" aria-label={ear.hears ? t.stopSpeak : t.speak} title={ear.hears ? t.stopSpeak : t.speak} data-on={ear.hears || undefined} onClick={() => { if (!ear.on) ear.turn(true); ear.listen() }}>{ear.hears ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}</button> : null}<Button type="submit" size="lg" disabled={!draft.trim()} aria-label={t.send}><Send aria-hidden="true" /></Button>
        {ear.wrong === 'no' ? <p role="alert">{t.hearNo}</p> : null}{said.length > 2 ? <button type="button" className="ws-quiet" onClick={() => setEnd('enough')}>{t.enough}</button> : null}</form>}
    <div ref={foot} data-now={now ? '' : undefined} />
  </div>
}

const Awake = () => { useAwake(); return null }
function Booth() {
  const { box, now } = useCoach(), t = useT(), { lang } = useHouse(), { toast } = useToast(), rubrics = box.all('rubric').filter((one) => !one.off), [chosen, setChosen] = useState<string>(), rubric = rubrics.find((one) => one.id === chosen) ?? rubrics.find((one) => one.fit === 'show') ?? rubrics[0], asks = rubric ? asksFor(rubric, lang) : [], cam = useCamera(asks), [sends, setSends] = useState<'busy' | 'no'>(), boss = looker(box, box.me)
  if (!rubric) return <Nothing scene="studio-set" title={t.noGood} line={t.noGoodLine} />
  const send = async () => {
    const it = cam.taken; if (!it) return; setSends('busy')
    const name = put(t.filmName, { name: rubric.name, day: sayDay(dayIn(now, zoneOf(box)), { day: 'numeric', month: 'long' }, lang) })
    try { const one = await sendPractice(box, { rubric: rubric.id, name, how: 'film', marks: it.marks, long: it.long }, { blob: it.blob, name }); toast({ type: 'success', title: t.sentGood }); go('coach', keyOf({ of: 'practice', id: one.id }, box.me)) } catch { setSends('no') }
  }
  if (cam.is === 'kept' && cam.taken) return <div className="co-booth-kept"><p className="co-here">{t.keptHere}</p><Film one={{ marks: cam.taken.marks }} src={cam.taken.url} pins={[]} />
    {sends === 'no' ? <p role="alert" className="co-alert">{box.source.keepFile ? t.notSent : t.offline}</p> : null}
    <div className="co-does">{boss ? <Button size="lg" disabled={sends === 'busy'} onClick={() => void send()}><Send aria-hidden="true" />{sends === 'busy' ? t.sending : t.sendGood}</Button> : null}<Button size="lg" variant="secondary" disabled={sends === 'busy'} onClick={() => { cam.drop(); void cam.open() }}><RotateCcw aria-hidden="true" />{t.tryAgain}</Button><Button size="lg" variant="ghost" disabled={sends === 'busy'} onClick={() => { cam.drop(); go('coach', 'practice') }}><Trash2 aria-hidden="true" />{t.throwAway}</Button></div></div>
  if (cam.is === 'on' || cam.is === 'films') return <div className="co-booth" data-films={cam.is === 'films' || undefined}><Awake /><video ref={cam.show} autoPlay muted playsInline />
    {cam.is === 'films' ? <><p className="co-clock"><i aria-hidden="true" /><span className="co-num">{clockOf(cam.ms)}</span> / {clockOf(MOST)}</p><p className="co-prompt" aria-live="polite">{asks[cam.n]}</p></> : <p className="co-prompt">{asks[0]}</p>}
    <div className="co-booth-foot">{cam.is === 'on' ? <button type="button" className="co-shot" aria-label={t.film} onClick={cam.start}><i /></button> : <><button type="button" className="co-shot" data-stop="" aria-label={t.stop} onClick={cam.stop}><i /></button><Button size="lg" onClick={cam.next}>{cam.n + 1 < asks.length ? t.next : t.stop}<ArrowRight aria-hidden="true" /></Button></>}</div></div>
  return <div className="co-ready">
    <section><h2>{cam.is === 'no' ? t.noCamera : t.filmReady}</h2><p>{cam.is === 'no' ? t.noCameraLine : t.filmReadyLine}</p>
      {rubrics.length > 1 ? <div className="co-choose" role="group" aria-label={t.forWhat}>{rubrics.map((one) => <button key={one.id} type="button" aria-pressed={one.id === rubric.id} onClick={() => setChosen(one.id)}>{one.name}</button>)}</div> : null}
      <ol className="co-asks">{asks.map((one) => <li key={one}>{one}</li>)}</ol>
      <div className="co-does"><Button size="lg" disabled={cam.is === 'asks'} onClick={() => void cam.open()}>{cam.is === 'asks' ? <Waiting name="recording" size={20} /> : <Camera aria-hidden="true" />}{t.camera}</Button></div></section>
    <div className="co-stage"><Scenery name="stage-before-show" width={420} /></div>
  </div>
}
