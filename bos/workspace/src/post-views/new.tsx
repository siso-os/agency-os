// origin: siso build. Views are written down for one post, or taken in as a pasted list. All of the list goes in, or none of it.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, SearchSelect, SegmentedControl, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { fill } from '../base/money-say.ts'
import { takeIn } from './acts.ts'
import { countable } from './look.ts'
import { linesIn, postIn, wholeIn, type Line } from './read.ts'
import { NAMES, useT, wrongSays } from './words.ts'

const NUMBERS = ['views', 'likes', 'comments', 'shares'] as const
export function NewReading({ client, onDone }: { client: string; onDone: () => void }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), { name } = useClients(), all = useAll('viewaccount'), mine = countable(all, client), some = mine.length ? mine : countable(all)
  const [id, setId] = useState(some[0]?.id ?? ''), [way, setWay] = useState<'one' | 'many'>('one'), [link, setLink] = useState(''), [said, setSaid] = useState({ views: '', likes: '', comments: '', shares: '' }), [day, setDay] = useState<Date>(), [pasted, setPasted] = useState('')
  const account = all.find((one) => one.id === id), post = postIn(link), many = linesIn(pasted), [views, likes, comments, shares] = NUMBERS.map((key) => wholeIn(said[key]))
  const one: Line | undefined = post && said.views.trim() && views !== undefined && likes !== undefined && comments !== undefined && shares !== undefined ? { ...post, views, likes, comments, shares, ...(day ? { published: Math.min(day.getTime(), Date.now()) } : {}) } : undefined
  const lines = way === 'one' ? (one ? [one] : []) : many.bad ? [] : many.lines, ready = !!account && lines.length > 0
  const save = () => { if (!account) return; const wrong = takeIn(box, account, lines); if (wrong) toast({ type: 'error', title: wrongSays(wrong, lang === 'vi') }); else { toast({ type: 'success', title: t.saved }); onDone() } }
  return (
    <form className="pv-form" onSubmit={(event) => { event.preventDefault(); if (ready) save() }}>
      <SearchSelect label={t.account} options={some.map((each) => ({ value: each.id, label: each.handle, hint: `${NAMES[each.platform]} · ${name(each.client)}` }))} value={id || null} onValueChange={(next) => setId(next ?? '')} />
      <SegmentedControl label={t.addReading} value={way} onValueChange={(next) => setWay(next as 'one' | 'many')} options={[{ value: 'one', label: t.one }, { value: 'many', label: t.many }]} />
      {way === 'one' ? <>
        <Field label={t.link} help={t.linkHelp}>{(part) => <Input {...part} value={link} autoCapitalize="none" spellCheck={false} onChange={(event) => setLink(event.target.value)} />}</Field>
        <div className="pv-numbers">{NUMBERS.map((key) => <Field key={key} label={t[`${key}Label`]}>{(part) => <Input {...part} inputMode="numeric" value={said[key]} maxLength={15} onChange={(event) => setSaid({ ...said, [key]: event.target.value })} />}</Field>)}</div>
        <DateField label={t.published} value={day} maxDate={new Date()} onChange={setDay} />
      </> : <Field label={t.paste} help={t.pasteHelp} {...(many.bad ? { error: fill(t.bad, { n: many.bad }) } : {})}>{(part) => <Textarea {...part} rows={8} value={pasted} spellCheck={false} onChange={(event) => setPasted(event.target.value)} />}</Field>}
      <ActionFoot stick note={ready ? undefined : t.needs}><Button type="submit" disabled={!ready}>{way === 'many' && lines.length ? fill(t.saveMany, { n: lines.length }) : t.save}</Button></ActionFoot>
    </form>
  )
}
