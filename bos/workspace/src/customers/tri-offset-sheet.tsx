// origin: siso build. One customer owes us and we owe a supplier: both go down by the same sum. Chosen here from whoever stands open, with each side before
// and after, asked for by one person and agreed to by another owner. What is owed is read from the server, and it judges the sum again at the yes.
import { useState, type FormEvent } from 'react'
import { SearchSelect } from '@siso-blocks/bos/desk'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { useAll, useHouse, useMe, usePeople } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { exact, fill } from '../till/said.ts'
import { anotherOwner, threeFirst, threeFrom, threeOf, threePick } from './tri-offset-read.ts'
import { ThreeSides } from './three-sides.tsx'
import { ThreePaper } from './tri-offset-paper.tsx'
import { threeWords, useThreeT } from './tri-offset-say.ts'
import { useThree, useThreeRead } from './use-three.ts'
import './tri-offset.css'

export function Three({ row, write }: { row: string; write: boolean }) {
  const all = threeOf(useAll('triOffset'), row)
  return <div className="ws-trade-form ws-three">
    {write ? <Ask row={row} /> : null}
    {all.length ? <ul className="ws-three-all">{all.map((one) => <ThreePaper key={one.id} one={one} />)}</ul> : null}
  </div>
}

function Ask({ row }: { row: string }) {
  const t = useThreeT(), { currency, lang } = useHouse(), me = useMe(), people = usePeople(), { busy, wrong, setWrong, say } = useThree()
  const { read, lost, again } = useThreeRead(), [id, setId] = useState(newId)
  const [picked, setPicked] = useState<{ from?: string | null; into?: string | null }>({}), [typed, setTyped] = useState(''), [paper, setPaper] = useState(''), [why, setWhy] = useState('')
  if (lost && !read) return <div role="alert"><p>{lost}</p><Button size="sm" variant="outline" onClick={again}>{t.again}</Button></div>
  if (!read) return <p role="status">{t.reading}</p>
  if (!read.owing.length || !read.owed.length) return <><p>{t.line}</p><p role="status">{fill(read.owing.length ? t.noneTo : t.noneFrom, { currency })}</p></>
  const first = threeFirst(read, row), from = picked.from === undefined ? first.from : picked.from, into = picked.into === undefined ? first.into : picked.into
  const v = (n: number) => exact(n, currency), { a, c, most, sum, over } = threePick(read, from, into, typed, currency), others = anotherOwner(people.values(), me?.id)
  const send = async (event: FormEvent) => {
    event.preventDefault()
    const said = await say({ action: 'propose', id, customerRow: from, supplierRow: into, cents: sum, currency, why, ...(paper.trim() ? { bridge: paper.trim() } : {}) }, t.asked)
    // Refused is mostly because the sums moved: they are read again either way.
    again()
    if (said) { setTyped(''); setPaper(''); setWhy(''); setId(newId()) }
  }
  return <form className="ws-trade-form" onSubmit={(event) => void send(event)}>
    <p>{t.line}</p>
    <SearchSelect label={t.from} placeholder={t.choose} emptyMessage={t.nobody} value={from} onValueChange={(next) => { setPicked({ ...picked, from: next ?? null }); setWrong('') }} options={threeFrom(read.owing, into, v)} />
    <SearchSelect label={t.to} placeholder={t.choose} emptyMessage={t.nobody} value={into} onValueChange={(next) => { setPicked({ ...picked, into: next ?? null }); setWrong('') }} options={threeFrom(read.owed, from, v)} />
    {a && c && most ? <>
      <ThreeSides from={a} into={c} sum={over ? 0 : sum} currency={currency} />
      <div><MoneyBox label={t.cents} value={typed} onValueChange={(next) => { setTyped(next); setWrong('') }} currency={currency} placeholder={typedOf(most, currency)} {...(over ? { error: threeWords(lang).exceeds } : {})} /><p className="ws-three-most">{fill(t.most, { sum: v(most) })}</p></div>
      <Field label={t.paper} help={t.paperHint}>{(part) => <Input {...part} autoComplete="off" maxLength={200} value={paper} onChange={(event) => setPaper(event.target.value)} />}</Field>
      <Field label={t.why} help={t.whyHint} required>{(part) => <Input {...part} autoComplete="off" maxLength={500} value={why} onChange={(event) => { setWhy(event.target.value); setWrong('') }} />}</Field>
      {others ? null : <p>{t.alone}</p>}
      {wrong ? <p role="alert">{wrong}</p> : null}
      <div><Button type="submit" disabled={busy || over || !sum || !why.trim()}>{t.act}</Button></div>
    </> : null}
  </form>
}
