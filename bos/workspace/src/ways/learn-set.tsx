// origin: siso build. Making a course: what it is called, whom it is for, its pages in their order, and the questions. Nothing of it is there for anybody before it is kept.
import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Check, Plus, X } from 'lucide-react'
import { Field, Input, Select, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Doc, Quiz } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { go } from '../base/words.ts'
import { shown } from '../docs/pages.ts'
import { fill } from '../profit/say.ts'
import { soundCourse } from './course.ts'
import { emptyQuiz, openCourse } from './learn.ts'
import { Bar } from '../base/page-bar.tsx'
import { useLearn } from './learn-say.ts'
import { useWrong } from './use-wrong.ts'
import { isDraft } from './ways.ts'
import './ways.css'
import './learn.css'

const moved = <T,>(all: T[], n: number, by: number): T[] => { const out = [...all], [one] = out.splice(n, 1); out.splice(n + by, 0, one!); return out }
export function CourseSet({ doc }: { doc: Doc }) {
  const box = useBox(), l = useLearn(), { toast } = useToast(), pages = shown(useAll('doc')).filter((one) => !one.course && one.title && one.id !== doc.id), teams = [...new Set(useAll('person').filter((one) => !one.left && !one.agent && one.team).map((one) => one.team))].sort((a, z) => a.localeCompare(z)), draft = isDraft(doc)
  const [title, setTitle] = useState(doc.title), [way, setWay] = useState(doc.way ?? ''), [parts, setParts] = useState(doc.course!.parts.filter((id) => pages.some((one) => one.id === id))), [asks, setAsks] = useState(doc.course!.asks), [bad, setBad] = useState(false), { form, see } = useWrong()
  const put = (one: Quiz) => { setBad(false); setAsks(asks.map((each) => (each.id === one.id ? one : each))) }, course = () => ({ parts, asks: asks.map((one) => ({ ...one, words: one.words.trim(), options: one.options.map((each) => each.trim()) })) })
  const save = (out: boolean) => {
    const next = course(); if (!title.trim() || !parts.length || !soundCourse(next)) { setBad(true); return see() }
    box.together(() => { box.patch('doc', doc.id, { title: title.trim(), course: next, way, by: box.me, at: Date.now() }); if (out) openCourse(box, box.one('doc', doc.id)!, next, way, l.told) })
    toast({ type: 'success', title: out ? l.out : l.kept }); go('ways', 'course', doc.id)
  }
  return (
    <div className="ws-sheet wy-page wl-page">
      <Bar title={doc.title ? l.change : l.make} say={l.more} back={{ at: ['ways', 'course', doc.id], label: doc.title || l.course }} act={{ icon: <Check aria-hidden="true" />, label: draft ? l.put : l.keep, run: () => save(draft) }} more={draft ? [{ id: 'keep', label: l.keep, onSelect: () => save(false) }] : undefined} />
      <form ref={form} className="wl-set" onSubmit={(event) => event.preventDefault()}>
        {bad ? <p role="alert">{l.bad}</p> : null}
        <Field label={l.name}>{(props) => <Input {...props} value={title} maxLength={120} placeholder={l.nameHint} onChange={(event) => { setBad(false); setTitle(event.target.value) }} />}</Field>
        <Field label={l.whom}>{(props) => <Select {...props} className="ws-box" value={way} onChange={(event) => setWay(event.target.value)}><option value="">{l.everybody}</option>{teams.map((one) => <option key={one} value={one}>{one}</option>)}</Select>}</Field>
        <section><h2>{l.pages}</h2>
          {parts.length ? <ol className="wl-order">{parts.map((id, n) => { const one = box.one('doc', id)!; return <li key={id}><i>{n + 1}</i><b>{one.title}</b><Tool label={`${l.up}: ${one.title}`} off={!n} onClick={() => setParts(moved(parts, n, -1))}><ArrowUp aria-hidden="true" /></Tool><Tool label={`${l.down}: ${one.title}`} off={n === parts.length - 1} onClick={() => setParts(moved(parts, n, 1))}><ArrowDown aria-hidden="true" /></Tool><Tool label={`${l.off}: ${one.title}`} onClick={() => setParts(parts.filter((each) => each !== id))}><X aria-hidden="true" /></Tool></li> })}</ol> : <p>{l.noPages}</p>}
          <Pop label={l.add} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{l.add}</button>}>{(close) => <PickList label={l.add} placeholder={l.add} items={pages.filter((one) => !parts.includes(one.id)).map((one) => ({ id: one.id, label: one.title, mark: <Glyph icon={one.icon} or="FileText" size={18} /> }))} onPick={(id) => { setBad(false); setParts([...parts, id]); close() }} />}</Pop>
        </section>
        <section><h2>{l.asks}</h2>
          {asks.map((one, n) => <fieldset key={one.id} className="wl-quiz"><legend className="sr-only">{`${l.ask} ${n + 1}`}</legend>
            <div><Input aria-label={`${l.ask} ${n + 1}`} placeholder={`${l.ask} ${n + 1}`} value={one.words} maxLength={240} onChange={(event) => put({ ...one, words: event.target.value })} /><Tool label={`${l.off}: ${l.ask} ${n + 1}`} onClick={() => setAsks(asks.filter((each) => each.id !== one.id))}><X aria-hidden="true" /></Tool></div>
            {one.options.map((option, k) => <div key={k}><input type="radio" name={`right-${one.id}`} title={l.right} aria-label={`${fill(l.option, { n: k + 1 })}: ${l.right}`} checked={one.right === k} onChange={() => put({ ...one, right: k })} /><Input aria-label={fill(l.option, { n: k + 1 })} placeholder={fill(l.option, { n: k + 1 })} value={option} maxLength={160} onChange={(event) => put({ ...one, options: one.options.map((each, m) => (m === k ? event.target.value : each)) })} />{one.options.length > 2 ? <Tool label={`${l.off}: ${fill(l.option, { n: k + 1 })}`} onClick={() => put({ ...one, options: one.options.filter((_, m) => m !== k), right: one.right > k ? one.right - 1 : one.right === k ? 0 : one.right })}><X aria-hidden="true" /></Tool> : null}</div>)}
            <footer>{one.options.length < 6 ? <button type="button" className="ws-quiet" onClick={() => put({ ...one, options: [...one.options, ''] })}><Plus aria-hidden="true" />{l.addOption}</button> : null}<Select className="ws-box" aria-label={l.tells} value={one.part ?? ''} onChange={(event) => { const { part: _part, ...rest } = one; put(event.target.value ? { ...rest, part: event.target.value } : rest) }}><option value="">{l.tells}</option>{parts.map((id) => <option key={id} value={id}>{box.one('doc', id)?.title}</option>)}</Select></footer>
          </fieldset>)}
          <button type="button" className="ws-quiet" onClick={() => setAsks([...asks, emptyQuiz()])}><Plus aria-hidden="true" />{l.addAsk}</button>
        </section>
        {draft ? null : <p className="wl-note">{l.needs}</p>}
      </form>
    </div>
  )
}
const Tool = ({ label, off, onClick, children }: { label: string; off?: boolean; onClick: () => void; children: ReactNode }) => <button type="button" className="ws-tool" aria-label={label} title={label} disabled={off} onClick={onClick}>{children}</button>
