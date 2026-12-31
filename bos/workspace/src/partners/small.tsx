// origin: siso build. The small acts of the partners, each a few lines in a window: say why not, answer a question, write one down, name somebody, add a link, end it, pay.
import { useState, type ReactNode } from 'react'
import { Check, ClipboardCopy } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, Field, Input, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Bust } from '../base/bust.tsx'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { exact } from '../till/said.ts'
import { seenChangedSays } from '../pay/seen.ts'
import { addPartnerLink, answerQuery, approvePayRunBillDetail, askQuery, refusePartner, runPayDay, setPartnerState } from './acts.ts'
import { planPayRun } from './engine.ts'
import { registerKnown } from './known.ts'
import { useCopied } from './use-copied.ts'
import { fill, useT } from './words.ts'

function Small({ open, onDone, title, children }: { open: boolean; onDone: () => void; title: string; children: ReactNode }) {
  return <Dialog open={open} onOpenChange={(next) => { if (!next) onDone() }}><DialogContent><DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>{children}</DialogContent></Dialog>
}
/** One thing to write and one button. */
function Words({ label, help, send, long, hint, onSend }: { label: string; help?: string; send: string; long?: boolean; hint?: string; onSend: (words: string) => void }) {
  const [words, setWords] = useState('')
  return <form className="ws-pr-form" onSubmit={(event) => { event.preventDefault(); if (words.trim()) onSend(words) }}>
    <Field label={label} {...(help ? { help } : {})}>{(part) => (long ? <Textarea {...part} rows={3} value={words} onChange={(event) => setWords(event.target.value)} required /> : <Input {...part} value={words} placeholder={hint} onChange={(event) => setWords(event.target.value)} required />)}</Field>
    <Button type="submit">{send}</Button>
  </form>
}
export function AnswerForm({ id, onDone }: { id: string | undefined; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), one = box.one('query', id)
  return <Small open={!!one} onDone={onDone} title={one?.why ?? ''}><Words long label={t.yourAnswer} send={t.answerDo} onSend={(words) => { if (one && answerQuery(box, one.id, words, true)) { toast({ type: 'success', title: t.saved }); onDone() } }} /></Small>
}
export function QuestionForm({ partner, order, onDone }: { partner: string; order: string | undefined; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  return <Small open={!!order} onDone={onDone} title={t.question}><Words long label={t.questionWhat} help={t.questionWhy} send={t.save} onSend={(words) => { if (order && askQuery(box, partner, order, words)) { toast({ type: 'success', title: t.saved }); onDone() } }} /></Small>
}
export function RefuseForm({ partner, open, onDone }: { partner: string; open: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  return <Small open={open} onDone={onDone} title={t.refuse}><Words long label={t.reason} send={t.refuse} onSend={(words) => { if (refusePartner(box, partner, words)) { toast({ type: 'success', title: t.saved }); onDone() } }} /></Small>
}
export function LinkForm({ partner, open, onDone }: { partner: string; open: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  return <Small open={open} onDone={onDone} title={t.linkNew}><Words label={t.linkWhere} hint={t.linkHint} send={t.add} onSend={(words) => { addPartnerLink(box, partner, words); toast({ type: 'success', title: t.saved }); onDone() }} /></Small>
}
export function EndForm({ partner, name, open, onDone }: { partner: string; name: string; open: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  return <Small open={open} onDone={onDone} title={fill(t.endSure, { name })}><div className="ws-pr-form"><p>{t.endWhat}</p><Button type="button" variant="destructive" onClick={() => { setPartnerState(box, partner, 'ended'); toast({ type: 'success', title: t.saved }); onDone() }}>{t.endPartner}</Button></div></Small>
}
export function KnownForm({ partner, open, onDone }: { partner: string; open: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [said, setSaid] = useState({ name: '', contact: '', need: '' }), [knows, setKnows] = useState(true), [wrong, setWrong] = useState(''), [forward, setForward] = useState(''), [copied, copy] = useCopied()
  const done = () => { setSaid({ name: '', contact: '', need: '' }); setKnows(true); setWrong(''); setForward(''); onDone() }
  const field = (key: keyof typeof said, label: string) => <Field label={label}>{(part) => <Input {...part} autoComplete="off" value={said[key]} onChange={(event) => setSaid({ ...said, [key]: event.target.value })} />}</Field>
  const save = () => {
    const made = registerKnown(box, partner, { ...said, knows })
    if (!made.ok) return setWrong(made.error === 'exists' ? t.knownExists : t.knownEmpty)
    if (made.forwardText) return setForward(made.forwardText)
    toast({ type: 'success', title: t.saved }); done()
  }
  return (
    <Small open={open} onDone={done} title={t.knownTitle}>
      {forward ? <div className="ws-pr-form"><p>{t.knownForward}</p><blockquote>{forward}</blockquote><Button type="button" onClick={() => copy('forward', forward)}>{copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{copied ? t.copied : t.copyLine}</Button></div> : (
        <form className="ws-pr-form" onSubmit={(event) => { event.preventDefault(); save() }}>
          {field('name', t.knownQ1)}{field('contact', t.knownQ2)}{field('need', t.knownQ3)}
          <label className="ws-pr-tick"><input type="checkbox" checked={knows} onChange={(event) => setKnows(event.target.checked)} /><span>{t.knownKnows}</span></label>
          {wrong ? <p role="alert" className="ws-pr-wrong">{wrong}</p> : null}
          <Button type="submit">{t.knownSend}</Button>
        </form>
      )}
    </Small>
  )
}

/** Everybody who is free to be paid, in one press, and under them whoever is not and why. The sum on the button is the one that was read. */
export function PayRun({ open, onDone }: { open: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { currency, lang } = useHouse(), owner = isOwner(useMe()), { toast } = useToast(), v = (cents: number) => exact(cents, currency), month = dayKey(Date.now()).slice(0, 7); useAll('bill'); useAll('buyer')
  const plan = planPayRun(box, month), some = plan.lines.filter((one) => one.eligible).sort((a, z) => z.due - a.due), later = plan.lines.filter((one) => !one.eligible && one.due !== 0)
  const pay = () => {
    const bills = runPayDay(box, month), not = owner ? bills.map((bill) => ({ bill, res: approvePayRunBillDetail(box, bill.id, bill.shareRun?.seen ?? 0) })).filter((one) => !one.res.ok) : []
    const why = { gone: t.whyGone, stale: t.whyStale, self: t.whySelf, tax: t.taxMissing, much: t.whyMuch }
    for (const { bill, res } of not) if (!res.ok) toast({ type: 'error', title: fill(t.runNo, { name: bill.who, why: res.why === 'stale' && res.now !== undefined ? seenChangedSays(res.now, currency, lang) : why[res.why] }) })
    if (bills.length > not.length) toast({ type: 'success', title: fill(t.runDone, { n: bills.length - not.length }), ...(owner ? {} : { description: t.runAsked }) })
    onDone()
  }
  const line = (one: (typeof plan.lines)[number]) => <li key={one.partner}><Bust name={one.name} size={36} /><span className="ws-pr-two"><b>{one.name}</b>{one.eligible ? null : <span>{one.due < 0 ? fill(t.runOwed, { sum: v(-one.due) }) : one.taxBlocked ? t.taxMissing : t.belowMin}</span>}</span>{one.due > 0 ? <strong>{v(one.due)}</strong> : null}</li>
  return (
    <Small open={open} onDone={onDone} title={t.runTitle}>
      <div className="ws-pr-run">
        {some.length ? <ul>{some.map(line)}</ul> : <p>{t.runNone}</p>}
        {later.length ? <><h3>{t.runLater}</h3><ul>{later.map(line)}</ul></> : null}
        {some.length ? <Button type="button" onClick={pay}>{fill(owner ? t.runDo : t.runAsk, { sum: v(plan.total) })}</Button> : null}
      </div>
    </Small>
  )
}
