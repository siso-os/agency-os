// origin: siso build. What was said with them, the newest first, and the one short form to write down the next.
import { useMemo, useState, type FormEvent } from 'react'
import { ActionFoot, PickOne } from '@siso-blocks/bos/desk'
import { Button, DateBox, Field, Input, SegmentedControl, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { go, when } from '../base/words.ts'
import { howWords } from '../outside/how.ts'
import { reason } from '../calls/say.ts'
import { weighed } from '../calls/weighed.tsx'
import { everyDue, rang } from '../calls/who.ts'
import { dayKey } from '../fields/values.ts'
import { fill, numbered } from '../till/said.ts'
import { talksOf } from './book.ts'
import { mainOf, type AskedItem } from './how.ts'
import { pagesOf } from './join.ts'
import { useT } from './said.ts'
import { isTold, toldWords } from './stage.ts'
import type { Customer } from './use.ts'

const FEW = 5
interface Line { id: string; at: number; what: string; by?: string; words?: string }
export function CallForm({ one: { row, name, known }, about, onDone }: { one: Customer; /** The answer it is about, when it is about one and nothing else. */ about?: Order | AskedItem; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), [how, setHow] = useState<'spoke' | 'missed'>('spoke'), [words, setWords] = useState(''), [again, setAgain] = useState(''), [stage, setStage] = useState(''), [empty, setEmpty] = useState(false), thing = about ? ('what' in about ? about.what : mainOf(about)) : '', due = about ? { why: 'unhappy' as const, at: about.asked!.got!, thing } : everyDue(box).find((one) => one.row?.id === row.id)
  const keep = (event: FormEvent) => { event.preventDefault(); if (how === 'spoke' && !words.trim()) return setEmpty(true); rang(box, { id: row.id, name, why: due?.why ?? 'again', row }, how, { ...(words.trim() ? { words: words.trim() } : {}), ...(again ? { again } : {}), ...(how === 'spoke' && isTold(stage) ? { stage } : {}) }); toast({ type: 'success', title: t.kept }); onDone() }
  return (
    <form className="ws-cust-form" onSubmit={keep}>
      {due ? <p className="ws-cust-line">{weighed(reason(due, lang))}</p> : null}{about?.asked?.words ? <p className="ws-cust-said ws-cust-soft">{about.asked.words}</p> : null}
      <SegmentedControl label={t.care} value={how} onValueChange={(to) => setHow(to as 'spoke')} options={[{ value: 'spoke', label: t.spoke }, { value: 'missed', label: t.missed }]} />
      <Field label={t.what2} {...(empty ? { error: t.needLine } : {})}>{(part) => <Textarea {...part} autoFocus rows={3} value={words} onChange={(event) => { setWords(event.target.value); setEmpty(false) }} />}</Field>
      {how === 'spoke' && !known.times ? <Field label={t.stands}>{(part) => <PickOne id={part.id} label={t.stands} value={stage} onChange={setStage} empty={t.standsNone} options={toldWords(lang, box.one('house', 'house')?.contactReasons)} />}</Field> : null}
      <Field label={t.againOn}>{(part) => <DateBox {...part} required={how === 'spoke' && stage === 'talking/back'} min={dayKey(Date.now())} value={again} onChange={(event) => setAgain(event.target.value)} />}</Field>
      <ActionFoot stick><Button type="submit">{t.keep}</Button></ActionFoot>
    </form>
  )
}
export function Said({ one: { row }, write }: { one: Customer; write: boolean }) {
  const t = useT(), { lang } = useHouse(), people = usePeople(), [whole, setWhole] = useState(false), threads = talksOf(useAll('thread'), row.id), box = useBox(), pages = useMemo(() => pagesOf(box, row.id), [box, row]), calls = useAll('call').filter((one) => pages.has(one.to) || threads.some((each) => each.id === one.to)), turns = useAll('turn'), remarks = useAll('remark'), heard = useAll('order').filter((one) => one.row === row.id && one.asked?.got), at = new Set(calls.map((one) => one.at))
  const all: Line[] = [
    ...calls.map((one): Line => ({ id: `call:${one.id}`, at: one.at, what: { spoke: t.spoke, missed: t.missed, later: t.put, skip: t.skipped }[one.how] + (one.stage ? ` · ${toldWords(lang).find((each) => each.value === one.stage)?.label}` : ''), by: one.by, ...(one.words ? { words: one.words } : {}) })),
    // A call that was written down stands on their row as well, at the same moment.
    ...remarks.filter((one) => one.on.of === 'row' && pages.has(one.on.id) && !at.has(one.at)).map((one): Line => ({ id: `remark:${one.id}`, at: one.at, what: t.noted, by: one.by, words: one.words })),
    ...heard.map((one): Line => ({ id: `how:${one.id}`, at: one.asked!.got!, what: `${t.howWas}: ${howWords(lang === 'vi')[one.asked!.score! - 1]}`, words: one.asked!.words ?? mainOf(one), ...(one.asked!.wrote ? { by: one.asked!.wrote } : {}) })),
    ...threads.flatMap((thread) => turns.filter((one) => one.thread === thread.id && one.way !== 'note' && one.words).map((one): Line => ({ id: `turn:${one.id}`, at: one.at, what: one.way === 'in' ? t.wroteThem : t.wroteUs, words: one.words }))),
  ].sort((a, z) => z.at - a.at).slice(0, 40)
  return (
    <section>
      <header className="ws-cust-over"><h2>{t.saidAll}</h2>{write ? <Button variant="outline" size="sm" onClick={() => go('customers', row.id, 'care')}>{t.write}</Button> : null}</header>
      {all.length ? <ul className="ws-cust-rows ws-cust-talk">{(whole ? all : all.slice(0, FEW)).map((one) => <li key={one.id}><p><b>{one.what}</b><time>{[when(one.at), one.by ? people.get(one.by)?.name : ''].filter(Boolean).join(' · ')}</time></p>{one.words ? <p className="ws-cust-said">{one.words}</p> : null}</li>)}</ul> : <p className="ws-cust-soft">{t.careNone}</p>}
      {all.length > FEW ? <button type="button" className="ws-cust-all" onClick={() => setWhole(!whole)}>{whole ? t.fewer : fill(t.seeAll, { n: numbered(all.length) })}</button> : null}
    </section>
  )
}
