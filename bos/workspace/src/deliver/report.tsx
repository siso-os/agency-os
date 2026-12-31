// origin: a partner's screen, drawn in our own hand. One file that was read in: what came of it, the lines that did not add up first, each closed once with a word by
// somebody else than whoever read it, and the rest folded away.
import { useState } from 'react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { Chips, Fold, Paper } from '@siso-blocks/bos/desk'
import { useBox, useOne, usePeople } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import type { Report, ReportLine } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { exact, numbered } from '../till/said.ts'
import { useWhose } from './files.tsx'
import { LineRow } from './lines.tsx'
import { isOpen, openIn, tally } from './report.ts'
import { canPost, review, roleOf, waiting } from './review.ts'
import type { ReviewStep } from './kinds.ts'
import { day, fill, form, useReview, useT } from './say.ts'
import { close, mayClose, submitReady, type Closing } from './settle.ts'
import { useMoney } from './use.ts'

export function ReportPage({ id }: { id: string }) { const one = useOne('report', id), t = useT(); return one ? <Whole one={one} /> : <NotHere bare title={t.gone} back={['deliver', 'files']} backLabel={t.files} /> }
function Whole({ one }: { one: Report }) {
  const box = useBox(), r = useReview(), [stale, setStale] = useState(false), t = useT(), money = useMoney(), whose = useWhose(), people = usePeople(), sum = tally(one.lines), open = openIn(one), ready = one.lines.filter(each => each.is === 'ready'), rest = one.lines.filter((each) => !isOpen(each) && each.is !== 'ready'), done = sum.right + sum.moved
  const pending = open.filter(waiting), mayPost = canPost(roleOf(box, box.one('person', box.me)))
  return (
    <Paper>
      <Top {...(one.of === 'orders' ? { figure: numbered(done), says: form(done, t.ordersRead) } : ready.length ? { figure: exact(ready.reduce((sum, line) => sum + (line.cents ?? 0) - (line.fee ?? 0), 0), one.currency), says: r.ready } : sum.came ? { figure: exact(sum.came, one.currency), says: t.paidIn } : { figure: numbered(sum.moved), says: form(sum.moved, t.movedOn) })} line={<>{[whose(one), day(one.on), people.get(one.by)?.name].filter(Boolean).join(' · ')}{sum.fees ? <> · {fill(t.kept, { v: money(sum.fees, one.currency) })}{one.bill ? <>, <a href={to('money', one.bill)}>{t.bill}</a></> : null}</> : null}</>} />
      {ready.length ? <section className="ws-dlv-ask">
        <h3 className="ws-dlv-h">{r.ready} · {ready.length}</h3>
        <ul className="ws-dlv-lines">{ready.map(line => <LineRow key={line.row} line={line} currency={one.currency} />)}</ul>
        {mayPost ? <><small>{r.warning}</small><Button onClick={() => setStale(!submitReady(box, one.id, whose(one), t.feeOf))}>{r.post}</Button></> : <small>{r.waitPost}</small>}
        {stale ? <p role="alert">{r.stale}</p> : null}
      </section> : null}
      {pending.length ? <p className="ws-dlv-soft">{r.net} · {pending.length} · {money(pending.reduce((sum, line) => sum + (line.cents ?? 0) - (line.fee ?? 0), 0), one.currency)}</p> : null}
      {open.length ? <section aria-label={t.open}><h3 className="ws-dlv-h">{fill(t.openOne, { n: open.length })}</h3><ul className="ws-dlv-lines">{open.map((each) => one.of === 'carrier' ? <Review key={each.row} report={one} line={each} /> : <OpenLine key={each.row} report={one} line={each} />)}</ul></section> : ready.length ? null : <p className="ws-dlv-soft">{t.done}</p>}
      {rest.length ? <Fold title={fill(form(rest.length, t.linesMany), { n: rest.length })} open={!open.length}><ul className="ws-dlv-lines">{rest.map((each) => <LineRow key={`${each.row}-${each.name}`} line={each} currency={one.currency} />)}</ul></Fold> : null}
    </Paper>
  )
}
function OpenLine({ report, line }: { report: Report; line: ReportLine }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [how, setHow] = useState<Closing | ''>(''), [why, setWhy] = useState(''), may = mayClose(box, report), ends: Closing[] = line.is === 'differs' && report.of === 'carrier' ? ['theirs', 'claim', 'other'] : ['other'], [asks, setAsks] = useState(false)
  const save = () => { const as = ends.length === 1 ? ends[0]! : how; if (!as) return; const stop = close(box, report.id, line.row, as, why); if (!stop) toast({ type: 'success', title: t.saved }) }
  return (
    <LineRow line={line} currency={report.currency} {...(asks || !may ? {} : { act: <Button size="sm" variant="outline" onClick={() => setAsks(true)}>{t.closeIt}</Button> })}>
      {!may ? <small className="ws-dlv-soft">{t.closeNot}</small> : asks ? <div className="ws-dlv-ask">{ends.length > 1 ? <Chips label={t.lineClose} value={how} onValueChange={(next) => setHow(next as Closing | '')} options={[{ value: 'theirs', label: t.closeTheirs }, { value: 'claim', label: t.closeClaim }, { value: 'other', label: t.closeOther }]} /> : null}<Field label={t.closeWhy}>{(props) => <Input {...props} value={why} autoFocus onChange={(event) => setWhy(event.target.value)} />}</Field><span className="ws-dlv-two"><Button size="sm" disabled={!why.trim() || (ends.length > 1 && !how)} onClick={save}>{t.closeIt}</Button><Button size="sm" variant="ghost" onClick={() => setAsks(false)}>{t.cancel}</Button></span></div> : null}
    </LineRow>
  )
}

function Review({ report, line }: { report: Report; line: ReportLine }) {
  const box = useBox(), r = useReview(), t = useT(), role = roleOf(box, box.one('person', box.me)), last = waiting(line)
  const [why, setWhy] = useState(''), [action, setAction] = useState<Closing | ''>(''), [open, setOpen] = useState(false)
  const may = last ? canPost(role) && last.by !== box.me : !!role
  const save = (step: ReviewStep['action']) => {
    if (!review(box, report.id, line.row, step, why)) { setWhy(''); setAction(''); setOpen(false) }
  }
  const short = why.trim().length < 5
  return <LineRow line={line} currency={report.currency}>
    <div className="ws-dlv-ask">
      <span className="ws-dlv-two"><b className="ws-dlv-state">{last ? r.pending : line.reviews?.length ? r.returned : r.new}</b>
        {!may ? <small>{r.waiting}</small> : !open ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{last ? t.closeIt : r.propose}</Button> : null}
      </span>
      {open && may ? <>
        {!last ? <Chips label={t.lineClose} value={action} onValueChange={next => setAction(next as Closing | '')} options={[{ value: 'theirs', label: t.closeTheirs }, { value: 'claim', label: t.closeClaim }, { value: 'other', label: t.closeOther }]} /> : null}
        <Field label={t.closeWhy} error={why && short ? r.short : undefined}>{props => <Input {...props} autoFocus value={why} onChange={event => setWhy(event.target.value)} />}</Field>
        <small className="ws-dlv-soft">{r.final}</small>
        <span className="ws-dlv-two">{last ? <>
          <Button size="sm" disabled={short} onClick={() => save('approve')}>{r.approve}</Button>
          <Button size="sm" variant="outline" disabled={short} onClick={() => save('return')}>{r.return}</Button>
        </> : <Button size="sm" disabled={short || !action} onClick={() => action && save(action)}>{r.propose}</Button>}
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{t.cancel}</Button>
        </span>
      </> : null}
    </div>
  </LineRow>
}
