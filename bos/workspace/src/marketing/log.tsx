// origin: a partner's screen, taken over as code and set on the box. Record work completed outside the publishing workflow.
import { useState, type FormEvent } from 'react'
import { Button, Input, Textarea, Field, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { SearchPick } from '@siso-blocks/bos/desk'
import { useBox, useAll } from '../base/box.ts'
import type { StintKind, Net } from '../base/model.ts'
import type { Good } from '../till/goods.ts'
import { useLeadWords } from './lead-said.ts'
import { findGood } from './use.ts'
import { fill } from './said.ts'
import { SPEC, netsOf } from './post.ts'
import { wrote } from './acts.ts'

const activities = ['post', 'web', 'photos', 'other'] as const
function ProductChoice({ goods, current, choose }: { goods: Good[]; current?: Good; choose: (good?: Good) => void }) {
  const t = useLeadWords()
  if (!goods.length) return null
  return <Field label={`${t.product} (${t.optional})`}>{() => current
    ? <div className="ws-mk-line"><b>{current.name}</b><Button type="button" size="sm" variant="ghost" onClick={() => choose()}>{t.cancel}</Button></div>
    : <SearchPick remember="post-product" hideLabel label={t.product} find={findGood(goods)} placeholder={t.find}
        onPick={choice => choose(goods.find(item => item.id === choice.value))} />}</Field>
}

export function Log({ goods, onDone }: { goods: Good[]; onDone: () => void }) {
  const box = useBox(), t = useLeadWords(), { toast } = useToast()
  const channels = netsOf(useAll('outlet'))
  const [did, activity] = useState<StintKind>('post'), [net, channel] = useState<Net>(channels[0]!)
  const [words, describe] = useState(''), [good, choose] = useState<Good>()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!words.trim()) return
    const note = String(new FormData(event.currentTarget).get('note') ?? '')
    const entry = wrote(box, { words, did, note, ...(good && { good: good.id }), ...(did === 'post' && { net }) })
    onDone()
    const action = { label: t.undo, onClick: () => { box.undo() } }
    toast({ action, title: fill(t.sent, { name: entry.words }), type: 'success' })
  }
  const kinds = activities.map(value => ({ label: t[`d_${value}`], value }))
  const networks = channels.map(value => ({ label: SPEC[value].short, value }))
  return <form onSubmit={submit} className="ws-mk-log">
    <p className="ws-mk-small">{t.careful}</p>
    <Field required label={t.what}>{props => <Input {...props} name="what" placeholder={t.whatLike} autoComplete="off"
      maxLength={300} value={words} onChange={event => describe(event.currentTarget.value)} />}</Field>
    <Field label={t.work}>{() => <SegmentedControl options={kinds} value={did} label={t.work} onValueChange={value => activity(value as StintKind)} />}</Field>
    {did === 'post' && networks.length > 1 && <Field label={t.on}>{() =>
      <SegmentedControl options={networks} label={t.on} value={net} onValueChange={value => channel(value as Net)} />}</Field>}
    <ProductChoice goods={goods} current={good} choose={choose} />
    <Field label={`${t.note} (${t.optional})`}>{props => <Textarea {...props} name="note" maxLength={2000} rows={2} />}</Field>
    <Button disabled={words.trim().length === 0} type="submit">{t.send}</Button>
  </form>
}
