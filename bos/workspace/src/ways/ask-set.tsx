// origin: siso build. What a written answer is found by and which page it shows, set by whoever writes it: the page, what stands on the button, and other ways to ask.
import { useState } from 'react'
import { Button, Field, Input, Textarea, useToast } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { AskSign } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Doc } from '../base/model.ts'
import { useNames } from '../modules.tsx'
import { placeFrom } from './answer.ts'
import { useAsk } from './ask-say.ts'
import { useT } from './say.ts'
import './asked.css'

export function AskSet({ doc }: { doc: Doc }) {
  const w = useAsk(), t = useT(), nameOf = useNames(), [open, setOpen] = useState(false), at = doc.shows?.at, place = at ? nameOf(at.split('/')[0]!) || at : '', press = doc.shows?.press?.[0]
  return <>
    <button type="button" className="ws-quiet" onClick={() => setOpen(true)}><AskSign />{w.set}{place ? `: ${[place, press].filter(Boolean).join(', ')}` : ''}</button>
    <Drawer open={open} onClose={() => setOpen(false)} title={w.set} closeLabel={t.close}>{open ? <Form doc={doc} onDone={() => setOpen(false)} /> : null}</Drawer>
  </>
}
function Form({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const box = useBox(), w = useAsk(), { toast } = useToast(), [at, setAt] = useState(doc.shows?.at ?? ''), [press, setPress] = useState(doc.shows?.press?.join(' / ') ?? ''), [asked, setAsked] = useState((doc.asked ?? []).join('\n')), [bad, setBad] = useState(false)
  const save = () => {
    const place = at.trim() ? placeFrom(at) : undefined; if (at.trim() && !place) return setBad(true)
    const on = press.split('/').map((one) => one.trim()).filter(Boolean), ways = asked.split('\n').map((one) => one.trim().slice(0, 120)).filter(Boolean).slice(0, 12)
    // What it is found by is not what it says: nobody has to read the page again for it.
    box.patch('doc', doc.id, { shows: place ? { at: place, ...(on.length ? { press: on } : {}) } : undefined, asked: ways.length ? ways : undefined })
    toast({ type: 'success', title: w.kept }); onDone()
  }
  return <form className="wa-set" onSubmit={(event) => { event.preventDefault(); save() }}>
    <p>{w.setLine}</p>
    <Field label={w.asked}>{(props) => <Textarea {...props} rows={4} value={asked} placeholder={w.askedHint} onChange={(event) => setAsked(event.target.value)} />}</Field>
    <Field label={w.place} help={w.badPlace} {...(bad ? { error: w.badPlace } : {})}>{(props) => <Input {...props} value={at} placeholder={`#/${w.placeHint}`} onChange={(event) => { setAt(event.target.value); setBad(false) }} />}</Field>
    <Field label={w.press}>{(props) => <Input {...props} value={press} placeholder={w.pressHint} onChange={(event) => setPress(event.target.value)} />}</Field>
    <footer className="ds-foot" data-stick=""><Button type="submit">{w.keep}</Button></footer>
  </form>
}
