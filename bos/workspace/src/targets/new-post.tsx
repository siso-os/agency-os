// origin: siso build. A post is written down, and later given its link and the day it went out.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, SegmentedControl } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { AccountPick } from './account-pick.tsx'
import { addPost, itIsOut } from './acts.ts'
import { fill } from '../base/money-say.ts'
import type { ClientPost } from './kinds.ts'
import { FORMS, overDay } from './kept.ts'
import { useTell } from './use-tell.ts'
import { useT } from './words.ts'

export function Out({ one, onDone }: { one: ClientPost; onDone: () => void }) {
  const t = useT(), box = useBox(), tell = useTell(), [link, setLink] = useState(''), [day, setDay] = useState(() => new Date())
  const [asked, setAsked] = useState(''), full = overDay(box.all('posttarget'), box.all('clientpost'), { id: one.id, account: one.account, on: day.getTime() }), ask = full && asked !== day.toDateString()
  return <form className="tg-form" onSubmit={(event) => { event.preventDefault(); if (!link.trim()) return; if (ask) { setAsked(day.toDateString()); return } if (tell(itIsOut(box, one, link, day.getTime()))) onDone() }}><Field label={t.link} help={t.linkNeeds}>{(part) => <Input {...part} type="url" value={link} onChange={(event) => setLink(event.target.value)} />}</Field><DateField label={t.on} value={day} maxDate={new Date()} onChange={(next) => next && setDay(next)} />{full && !ask ? <p className="tg-over" role="status">{fill(t.over, { a: full.had, b: full.limit })}</p> : null}<Button type="submit" disabled={!link.trim()}>{full && !ask ? t.anyway : t.save}</Button></form>
}
export function NewPost({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useBox(), tell = useTell(), [account, setAccount] = useState(''), [words, setWords] = useState(''), [form, setForm] = useState<string>('post'), [state, setState] = useState<'draft' | 'scheduled' | 'published'>('scheduled'), [link, setLink] = useState(''), [day, setDay] = useState(() => new Date()), ready = !!account && !!words.trim() && (state !== 'published' || !!link.trim())
  const [asked, setAsked] = useState(''), key = `${account} ${day.toDateString()}`, full = state === 'published' && account ? overDay(box.all('posttarget'), box.all('clientpost'), { account, on: day.getTime() }) : undefined, ask = full && asked !== key
  return (
    <form className="tg-form" onSubmit={(event) => { event.preventDefault(); if (!ready) return; if (ask) { setAsked(key); return } if (tell(addPost(box, { account, form, words, state, link, on: day.getTime() }))) onDone() }}>
      <AccountPick value={account} onPick={setAccount} /><Field label={t.what}>{(part) => <Input {...part} value={words} maxLength={200} onChange={(event) => setWords(event.target.value)} />}</Field>
      <SegmentedControl label={t.form} value={form} onValueChange={setForm} options={FORMS.map((one) => ({ value: one, label: t[`form${one}`] }))} />
      <SegmentedControl label={t.state} value={state} onValueChange={(next) => setState(next as typeof state)} options={(['draft', 'scheduled', 'published'] as const).map((one) => ({ value: one, label: t[one] }))} />
      {state === 'published' ? <><Field label={t.link} help={t.linkNeeds}>{(part) => <Input {...part} type="url" value={link} onChange={(event) => setLink(event.target.value)} />}</Field><DateField label={t.on} value={day} maxDate={new Date()} onChange={(next) => next && setDay(next)} /></> : null}
      {full && !ask ? <p className="tg-over" role="status">{fill(t.over, { a: full.had, b: full.limit })}</p> : null}
      <ActionFoot stick note={ready ? undefined : t.postNeeds}><Button type="submit" disabled={!ready}>{full && !ask ? t.anyway : t.addPost}</Button></ActionFoot>
    </form>
  )
}
