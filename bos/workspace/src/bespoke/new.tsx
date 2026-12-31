// origin: siso build. Writing down a wish as somebody says it: for whom, what, the words that must be right to the letter, what must not be, pictures, and the day they hope for.
import { useState } from 'react'
import { ActionFoot, Switch } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, SearchSelect, Textarea, toDateKey } from '@siso-blocks/bos/ui'
import { Shots } from '../base/shots.tsx'
import { useBox, useHouse } from '../base/box.ts'
import { PickBuyer } from '../customers/pick.tsx'
import { dayAt } from '../fields/values.ts'
import { fill } from '../base/money-say.ts'
import { open } from './piece.ts'
import { priceOf, sortOf } from './price.ts'
import { Letters, useSum } from './parts.tsx'
import { useT } from './say.ts'

export function NewWish({ onDone }: { onDone: (id: string) => void }) {
  const box = useBox(), t = useT(), sum = useSum(), { made } = useHouse(), [who, setWho] = useState<{ name: string; row?: string }>({ name: '' }), [title, setTitle] = useState(''), [sort, setSort] = useState(''), [size, setSize] = useState(''), [fast, setFast] = useState(false), [words, setWords] = useState(''), [exact, setExact] = useState(''), [avoid, setAvoid] = useState(''), [pics, setPics] = useState<string[]>([]), [wants, setWants] = useState(''), [phone, setPhone] = useState(''), [wrong, setWrong] = useState(false)
  const chosen = sortOf(made, sort), price = priceOf(made, { sort, size, fast })
  const write = () => { const row = who.row ? box.one('row', who.row) : undefined, field = row && box.one('table', row.table)?.fields.find((one) => one.type === 'phone'), number = phone || (field && row.values[field.id] ? String(row.values[field.id]) : ''), one = open(box, { who: who.name, ...(who.row ? { row: who.row } : {}), phone: number, title: title.trim() || [chosen?.name, chosen?.sizes?.find((each) => each.id === size)?.name].filter(Boolean).join(', '), sort, size, fast: !!sort && fast, words, exact, avoid, pics, wants, whose: box.me }); if (typeof one === 'string') setWrong(true); else onDone(one.id) }
  return (
    <form className="ws-bsp-form" onSubmit={(event) => { event.preventDefault(); write() }}>
      <Field label={t.who}>{() => (who.name ? <div className="ws-bsp-taken"><b>{who.name}</b><Button type="button" variant="ghost" size="sm" onClick={() => setWho({ name: '' })}>{t.undo}</Button></div> : <PickBuyer onTake={(name, row) => { setWho({ name, ...(row ? { row } : {}) }); setWrong(false) }} />)}</Field>
      {made?.sorts.length ? <div className="ws-bsp-pair"><SearchSelect label={t.sort} placeholder={t.sortNone} emptyMessage={t.none} value={sort || null} onValueChange={(id) => { setSort(id ?? ''); setSize('') }} options={made.sorts.map((one) => ({ value: one.id, label: one.name, hint: one.cents ? sum(one.cents) : '' }))} />{chosen?.sizes?.length ? <SearchSelect label={t.size} placeholder={t.usualSize} emptyMessage={t.none} value={size || null} onValueChange={(id) => setSize(id ?? '')} options={chosen.sizes.map((one) => ({ value: one.id, label: one.name, hint: `+${sum(one.cents)}` }))} /> : null}</div> : null}
      {chosen ? <label className="ws-bsp-turn"><span>{t.fast}{made!.fast ? `, +${made!.fast}%` : ''}</span><Switch checked={fast} onCheckedChange={setFast} label={t.fast} /></label> : <Field label={t.what}>{(props) => <Input {...props} value={title} maxLength={120} placeholder={t.whatHint} onChange={(event) => { setTitle(event.target.value); setWrong(false) }} />}</Field>}
      {price?.cents ? <p className="ws-bsp-hint">{fill(t.suggests, { s: sum(price.cents) })}</p> : null}
      <Field label={t.words}>{(props) => <Textarea {...props} rows={4} value={words} maxLength={2000} placeholder={t.wordsHint} onChange={(event) => { setWords(event.target.value); setWrong(false) }} />}</Field>
      <Field label={t.exact}>{(props) => <Input {...props} value={exact} maxLength={160} placeholder={t.exactHint} autoComplete="off" spellCheck={false} onChange={(event) => setExact(event.target.value)} />}</Field>
      {exact.trim() ? <Letters words={exact} /> : null}
      <Field label={t.avoid}>{(props) => <Input {...props} value={avoid} maxLength={160} placeholder={t.avoidHint} onChange={(event) => setAvoid(event.target.value)} />}</Field>
      <Shots shots={pics} onChange={setPics} label={t.pics} />
      <div className="ws-bsp-pair"><DateField label={t.wants} value={wants ? new Date(dayAt(wants) + 43_200_000) : undefined} onChange={(date) => setWants(date ? toDateKey(date) : '')} />{who.row ? null : <Field label={t.phone}>{(props) => <Input {...props} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />}</Field>}</div>
      <ActionFoot stick {...(wrong ? { note: <span className="text-crit" role="alert">{t.needs}</span> } : {})}><Button type="submit">{t.write}</Button></ActionFoot>
    </form>
  )
}
