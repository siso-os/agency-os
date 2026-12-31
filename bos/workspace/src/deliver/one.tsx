// origin: a partner's drawer, drawn in our own hand. One parcel: where it goes and what is collected, what is in it, the way it went, and one button for what comes
// next. One that came back is taken in here: whole, damaged or short, back in stock or out again. The rare things are under the dots.
import { useState } from 'react'
import { Ban, ExternalLink, FileText, Hash, Link2, Tag } from 'lucide-react'
import { Button, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { CopyText } from '@siso-blocks/bos'
import { Chips, Lines, Line, MoreMenu, Paper, PaperHead, Switch } from '@siso-blocks/bos/desk'
import { Moment } from '../base/art.tsx'
import { NotHere } from '../base/nothing.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import type { Parcel, ParcelGot, ParcelState } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { usePictures } from '../orders/things.tsx'
import { Two } from '../base/list.tsx'
import { callOff, code as writeCode, mayGo, move, pack, pick, receive, unpack } from './acts.ts'
import { dayKey } from './fleet.ts'
import { heldBy } from './held.ts'
import { carrierOf, nextStates, ownName, trackOf, type No } from './parcel.ts'
import { State } from './parts.tsx'
import { dateOf, day, fill, noSays, stateSays, useT } from './say.ts'
import { useMoney } from './use.ts'

type Doing = 'code' | 'off' | ParcelState
export function ParcelPage({ id, onDone }: { id: string; onDone: () => void }) {
  const one = useOne('parcel', id), t = useT(); return one ? <Whole one={one} onDone={onDone} /> : <NotHere bare title={t.gone} onBack={onDone} backLabel={t.all} />
}
function Whole({ one, onDone }: { one: Parcel; onDone: () => void }) {
  const box = useBox(), t = useT(), house = useHouse(), { lang } = house, money = useMoney(), people = usePeople(), pictures = usePictures(), { toast } = useToast(), today = dayKey(Date.now()), order = box.one('order', one.order), carrier = carrierOf(house, one.carrier), who = one.carrier === 'own' ? ownName(lang, carrier.name) : carrier.name, track = trackOf(carrier, one.code), [doing, setDoing] = useState<Doing>(), [words, setWords] = useState(''), [on, setOn] = useState(today), [no, setNo] = useState<No>(), [came, setCame] = useState(false)
  const open = (next?: Doing) => { setDoing(next); setWords(next === 'code' ? one.code ?? '' : ''); setOn(today); setNo(undefined) }, told = (stop: No | undefined, says: string) => { setNo(stop); if (!stop) { toast({ type: 'success', title: says }); open(undefined) } }
  const first = one.carrier === 'own' ? 'out' as const : 'taken' as const, goes = nextStates(one.state).filter((to) => to !== 'off'), names: Record<ParcelState, string> = { made: '', taken: t.hand, out: one.state === 'made' ? t.hand : t.out, over: t.over, back: t.back, off: t.off }
  const main = one.state === 'made' ? (one.packed ? first : undefined) : one.state === 'taken' || one.state === 'out' ? 'over' as const : undefined, held = one.cod && one.state === 'over' ? heldBy(box, today).find((each) => each.parcel.id === one.id) : undefined
  const lines = (order?.lines ?? []).flatMap((line) => { const part = one.part?.find((each) => each.line === line.id); return one.part && !part ? [] : [{ ...line, count: part?.count ?? line.count }] }), says = { hand: t.byHand, file: t.byFile, carrier: t.byCarrier }
  return (
    <Paper>
      <PaperHead name={one.to.name} state={<>{came && one.state === 'over' ? <Moment name="delivered" size={28} playKey={one.id} /> : null}<State one={one} /></>} facts={[one.to.place ? <CopyText key="place" text={one.to.place} /> : null, one.to.phone ? <CopyText key="phone" text={one.to.phone}><a href={`tel:${one.to.phone.replace(/[^\d+]/g, '')}`}>{one.to.phone}</a></CopyText> : null]} {...(one.note ? { note: one.note } : {})} />
      <dl className="ws-dlv-facts">
        <div><dt>{t.collect}</dt><dd>{one.cod ? <b>{money(one.cod, one.currency)}</b> : t.noCod}{held ? <a href={to('deliver', 'money', one.id)}>{fill(t.since, { d: day(held.since) })}</a> : null}</dd></div>
        <div><dt>{t.by}</dt><dd>{who}{one.driver ? <span>{people.get(one.driver)?.name}</span> : null}</dd></div>
        {one.freeShip ? <div><dt>{t.freeShip}</dt><dd>{one.freeShip.free ? t.freeShipOn : t.freeShipOff}{one.freeShip.override ? <span>{fill(t.freeChangedBy, { who: people.get(one.freeShip.override.by)?.name ?? one.freeShip.override.by, why: one.freeShip.override.why })}</span> : null}</dd></div> : null}
        {one.carrier === 'own' || (one.state === 'off' && !one.code) ? null : <div><dt>{t.number}</dt><dd>{one.code ? <><CopyText text={one.code} />{track ? <a href={track} target="_blank" rel="noreferrer">{t.track}<ExternalLink aria-hidden="true" /></a> : null}</> : <button type="button" className="ws-quiet" onClick={() => open('code')}>{t.setCode}</button>}</dd></div>}
        {order ? <div><dt>{t.ordered}</dt><dd><a href={to('orders', order.id)}>{order.number}</a></dd></div> : null}
      </dl>
      <section className="ws-dlv-in" aria-label={t.inside}><h3>{t.inside}</h3>
        <ul>{lines.map((line) => { const ready = !!one.packed || !!one.picked?.includes(line.id), picture = pictures(line.stock), row = <Two {...(picture === undefined ? {} : { picture })} top={line.words} under={line.note} />
          return <li key={line.id}>{one.state === 'made' && !one.packed ? <label><input type="checkbox" checked={ready} onChange={(event) => pick(box, one.id, line.id, event.target.checked)} />{row}</label> : row}<b>{line.count}</b></li> })}</ul>
      </section>
      {one.state === 'back' && !one.got ? <TakeIn one={one} onDone={onDone} /> : null}
      {one.got ? <p className="ws-dlv-soft">{[one.got.how === 'whole' ? t.got : fill(one.got.how === 'broken' ? t.gotBroken : t.gotShort, { why: one.got.why ?? '' }), one.got.then === 'again' ? t.gotAgain : '', people.get(one.got.by)?.name].filter(Boolean).join(' · ')}</p> : null}
      <section aria-label={t.way}><h3 className="ws-dlv-h">{t.way}</h3><Lines label={t.way}>{[...one.steps].reverse().map((step) => <Line key={step.id} name={step.to === 'made' ? t.first : stateSays(lang, { state: step.to }).label} hint={[step.why, says[step.from], people.get(step.by)?.name].filter(Boolean).join(' · ')} value={<span className="text-muted-foreground">{day(step.on)}</span>} />)}</Lines></section>
      {doing === 'code' ? <div className="ws-dlv-ask"><Field label={t.number} error={no ? noSays(lang, no) : undefined}>{(props) => <Input {...props} value={words} autoFocus autoComplete="off" onChange={(event) => { setWords(event.target.value); setNo(undefined) }} />}</Field></div> : doing === 'off' ? <div className="ws-dlv-ask"><Field label={t.offWhy}>{(props) => <Input {...props} value={words} autoFocus onChange={(event) => setWords(event.target.value)} />}</Field></div> : doing ? <div className="ws-dlv-ask"><DateField label={`${names[doing]}: ${t.on.toLowerCase()}`} value={dateOf(on)} onChange={(date) => { if (date) setOn(toDateKey(date)); setNo(undefined) }} />{no ? <p className="text-crit" role="alert">{noSays(lang, no)}</p> : null}</div> : null}
      {one.state === 'off' ? null : <ThingFoot asks={!!doing} className="ws-dlv-foot" {...(!doing && main && mayGo(box, one.id, main) ? { note: noSays(lang, mayGo(box, one.id, main)!) } : {})}>
        <MoreMenu label={t.more} items={[!!box.source.deliver && { id: 'trackLink', label: t.copyTrack, icon: <Link2 aria-hidden="true" />, onSelect: () => { void box.source.deliver!.trackLink(one.id).then(({ url }) => navigator.clipboard?.writeText(url)).then(() => toast({ type: 'success', title: t.trackCopied }), () => toast({ type: 'error', title: t.trackNo })) } }, { id: 'slip', label: t.slip, icon: <FileText aria-hidden="true" />, onSelect: () => go('print', 'order', one.order, 'delivery') }, { id: 'label', label: t.label, icon: <Tag aria-hidden="true" />, onSelect: () => { void label(one, { who, lang, by: house.name, cod: one.cod ? fill(t.cod, { v: money(one.cod, one.currency) }) : '' }).then(() => toast({ type: 'success', title: t.labelSaved }), () => toast({ type: 'error', title: t.labelNo })) } }, one.carrier !== 'own' && one.state === 'made' && { id: 'code', label: t.setCode, icon: <Hash aria-hidden="true" />, onSelect: () => open('code') }, one.state === 'made' && !!one.packed && { id: 'unpack', label: t.unpack, onSelect: () => unpack(box, one.id) }, ...goes.filter((next) => next !== main).map((next) => ({ id: next, label: names[next], onSelect: () => open(next) })), one.state === 'made' && { id: 'off', label: t.off, icon: <Ban aria-hidden="true" />, separated: true, onSelect: () => open('off') }]} />
        {doing ? <Button variant="ghost" onClick={() => open(undefined)}>{t.cancel}</Button> : null}
        {doing === 'code' ? <Button onClick={() => told(writeCode(box, one.id, words), t.codeSaved)}>{t.save}</Button> : doing === 'off' ? <Button onClick={() => told(callOff(box, one.id, words), t.moved)}>{t.off}</Button> : doing ? <Button onClick={() => { setCame(doing === 'over'); told(move(box, one.id, doing, { on }), t.moved) }}>{names[doing]}</Button> : one.state === 'made' && !one.packed ? <Button onClick={() => told(pack(box, one.id), fill(t.packed, { n: one.number }))}>{t.pack}</Button> : main ? <Button disabled={!!mayGo(box, one.id, main)} onClick={() => (one.state === 'made' ? told(move(box, one.id, main), fill(t.handed, { n: one.number })) : open(main))}>{names[main]}</Button> : null}
      </ThingFoot>}
    </Paper>
  )
}
/** Drawn when somebody asks for it, so the page does not carry the printer about. */
async function label(one: Parcel, { who, lang, by, cod }: { who: string; lang: string; by: string; cod: string }) {
  const [{ labelsOut }, { roll }] = await Promise.all([import('../print/here.ts'), import('../print/labels.ts')])
  await labelsOut([{ name: one.to.name, lines: [one.to.place ?? '', one.to.phone ?? '', `${who} · ${one.number}`, cod].filter(Boolean), code: one.code ?? one.number }], roll(100, 60), { look: 'auto' }, { title: one.number, by, lang }, 'save')
}
function TakeIn({ one, onDone }: { one: Parcel; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), [how, setHow] = useState<ParcelGot['how']>('whole'), [why, setWhy] = useState(''), [again, setAgain] = useState(false), [no, setNo] = useState<No>(), market = !!box.one('order', one.order)?.market
  const save = () => { const stop = receive(box, one.id, { how, then: how === 'whole' && again ? 'again' : 'shelf', why }); setNo(stop); if (!stop) { toast({ type: 'success', title: t.taken }); onDone() } }
  return (
    <section className="ws-dlv-ask"><h3 className="ws-dlv-h">{t.received}</h3>
      <Chips label={t.received} value={how} onValueChange={(to) => { if (to) setHow(to as ParcelGot['how']); setNo(undefined) }} options={[{ value: 'whole', label: t.whole }, { value: 'broken', label: t.broken }, { value: 'short', label: t.short }]} />
      {how === 'whole' ? (market ? null : <label className="ws-dlv-turn"><span>{t.again}</span><Switch checked={again} onCheckedChange={setAgain} label={t.again} /></label>) : <Field label={t.whyBroken} error={no ? noSays(lang, no) : undefined}>{(props) => <Input {...props} value={why} onChange={(event) => { setWhy(event.target.value); setNo(undefined) }} />}</Field>}
      <Button onClick={save}>{t.take}</Button>
    </section>
  )
}
