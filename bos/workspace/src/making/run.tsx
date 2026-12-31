// origin: siso build. One run: what it takes, what came out of it, and what a piece cost.
import { useState } from 'react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import { fill } from '../base/money-say.ts'
import { DayFill, Keep, Says } from '../base/says.tsx'
import { TypedNumber, exact } from '../base/type-over.tsx'
import { promised, when } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { round3 } from '../stock/lots.ts'
import { Missing, Parts, Stands, listed, useCents } from './bits.tsx'
import type { Make } from './kinds.ts'
import { freeOfRow } from './recipe.ts'
import { finishMake, shortagesFor, startMake, takeBackMake, type Shortage } from './runs.ts'
import { useMakeT } from './words.ts'

export function Run({ run, may, costs }: { run: Make; may: boolean; costs: boolean }) {
  const box = useBox(), t = useMakeT(), { toast } = useToast(), called = nameOf(box), cents = useCents()
  useAll('row'); useAll('batch'); useAll('trip')
  const open = run.state === 'wait' || run.state === 'on', making = run.state === 'on', made = run.done ?? 0
  const [done, setDone] = useState(run.n), [broke, setBroke] = useState(0), [took, setTook] = useState<number>(), [used, setUsed] = useState<Record<string, number>>({}), [until, setUntil] = useState(''), [note, setNote] = useState(run.note ?? ''), [lacks, setLacks] = useState<Shortage[]>()
  const share = run.n > 0 ? (done + broke) / run.n : 1, minutes = took ?? Math.round((run.minutes ?? 0) * share), short = open ? shortagesFor(box, run.row, run.n, run.store) : [], lack = new Map(short.map((one) => [one.row, one]))
  const undo = { label: t.undo, onClick: () => { box.undo() } }
  const start = () => { if (startMake(box, run.id).ok) toast({ type: 'success', title: t.started, action: undo }) }
  const finish = (below: boolean) => {
    const over = finishMake(box, run.id, { done, broken: broke, minutes, parts: used, below, ...(note.trim() ? { note: note.trim() } : {}), ...(until ? { until } : {}) })
    if (over.ok) toast({ type: 'success', title: done > 0 ? fill(t.finished, { n: exact(done) }) : t.finishedNone }); else if (over.why === 'short') setLacks(over.short)
  }
  const back = () => { const was = run.state, over = takeBackMake(box, run.id); toast(over.ok ? { type: 'success', title: was === 'done' ? t.undone : t.calledOff } : { type: 'error', title: t.sold }) }
  return (
    <div className="mk-run"><div className="mk-do">
      {making && may ? <Says>
        <TypedNumber label={t.nDone} value={done} onSave={(n) => { setDone(n); setLacks(undefined) }} /> {t.word1} <TypedNumber label={t.nBroke} value={broke} onSave={(n) => { setBroke(n); setLacks(undefined) }} /> {t.word2} <TypedNumber label={t.nMinutes} value={minutes} whole onSave={setTook} /> {t.word3}. {t.keeps}{' '}
        <Keep><DayFill label={t.keepsPick} said={until ? promised(until) : t.keepsNot} day={until || undefined} least={dayKey(Date.now())} onPick={setUntil}>{until ? (close) => <button type="button" className="ws-quiet" onClick={() => { setUntil(''); close() }}>{t.keepsClear}</button> : undefined}</DayFill>.</Keep>
      </Says> : null}
      <section className="mk-takes"><h3>{open ? (making ? t.used : t.needs) : t.used}</h3>
        <Parts label={t.needs} lines={run.parts.map((part) => {
          const lacking = lack.get(part.row), planned = round3(part.n * share), free = open && !lacking ? freeOfRow(box, part.row, run.store) : undefined
          return { row: part.row, short: !!lacking, n: making && may ? <TypedNumber label={fill(t.qty, { name: rowName(box, part.row) })} value={used[part.row] ?? planned} onSave={(n) => { setUsed({ ...used, [part.row]: n }); setLacks(undefined) }} /> : exact(part.used ?? part.n),
            end: lacking ? <Stands short={lacking} /> : open ? (free === undefined ? undefined : fill(t.have, { n: exact(free) })) : costs && part.cents !== undefined ? cents(part.cents) : undefined }
        })} />
        {open && may ? <Missing short={short} note={run.number} due={run.due} store={run.store} who={run.who} /> : null}
      </section>
      {costs && run.state === 'done' ? (run.cost !== undefined ? <dl className="mk-sums"><div><dt>{t.costWork}</dt><dd>{cents(run.labour ?? 0)}</dd></div><div><dt>{t.costAll}</dt><dd>{cents(run.cost)}</dd></div>{made > 0 ? <div data-sum=""><dt>{t.costEach}</dt><dd>{cents(Math.round(run.cost / made))}</dd></div> : null}</dl>
        : run.unknown?.length ? <p className="mk-note">{t.noCost}. {fill(t.noCostOf, { list: listed(run.unknown.map((id) => rowName(box, id)), t.and) })}.</p> : null) : null}
      {making && may ? <Field label={t.note}>{(props) => <Input {...props} value={note} maxLength={300} placeholder={t.noteHint} autoComplete="off" onChange={(event) => setNote(event.target.value)} />}</Field> : null}
      {lacks?.length ? <div className="mk-below" role="alert"><p>{fill(t.below, { list: lacks.map((one) => fill(t.need, { name: one.name, have: exact(one.have), need: exact(one.need) })).join(', ') })}</p><Button variant="outline" size="sm" onClick={() => finish(true)}>{t.anyway}</Button></div> : null}
      {may && run.state !== 'off' ? <div className="mk-acts">{run.state === 'wait' ? <Button onClick={start}>{t.start}</Button> : making ? <Button disabled={!(done + broke > 0)} onClick={() => finish(false)}>{t.finish}</Button> : null}<button type="button" className="ws-quiet" onClick={back}>{run.state === 'done' ? t.takeBack : t.back}</button></div> : null}
      </div>
      <section className="mk-story"><h3>{t.story}</h3><ol>{[...run.steps].reverse().map((step, n) => <li key={n}><b>{t[`steps_${step.to}`]}</b><span>{[called('person', step.by), when(step.at), step.to === 'done' && run.done !== undefined && run.done !== run.n ? fill(t.of, { done: exact(run.done), n: exact(run.n) }) : '', step.to === 'done' && run.broken ? fill(t.broke, { n: exact(run.broken) }) : '', step.why ?? ''].filter(Boolean).join(' · ')}</span></li>)}</ol>{run.note && !making ? <p className="mk-note">{run.note}</p> : null}</section>
    </div>
  )
}
