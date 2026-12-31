// origin: a partner's screen, taken over as code and set on the box. Somebody new: a name is enough. A number that is there already names whose it is.
import { useState, type FormEvent } from 'react'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { isOwner } from '../base/line.ts'
import { SourcePick } from './source.tsx'
import { useBox } from '../base/box.ts'
import { go } from '../base/words.ts'
import { fill } from '../till/said.ts'
import { useT } from './said.ts'
import { useIndex, useAccountWords } from './accounts.tsx'
import { addBuyer, buyersOf, peopleTables } from './who.ts'

let firstAddedId: string | undefined
export function takeFirstAdded(id: string): boolean { if (firstAddedId !== id) return false; firstAddedId = undefined; return true }

export function Add({ first, onDone }: { first?: boolean; onDone: (row: string) => void }) {
  const box = useBox(), t = useT(), [name, setName] = useState(''), [phone, setPhone] = useState(''), [email, setEmail] = useState(''), [wrong, setWrong] = useState(false)
  const [source, setSource] = useState('')
  const index = useIndex(), a = useAccountWords(), table = peopleTables(box)[0]?.id
  const ids = [...new Set([...index.find('phone', phone), ...index.find('email', email)])]
  const byId = new Map((ids.length ? buyersOf(box) : []).filter(one => one.row.table === table).map(one => [one.id, one]))
  const matches = ids.flatMap(id => byId.get(id) ?? []), twice = matches[0]
  const add = (event: FormEvent) => { event.preventDefault(); if (matches.length > 1) return; if (twice) return go('customers', twice.id); if (!name.trim()) return setWrong(true); const row = addBuyer(box, { name, phone, email, source }); if (row) { if (first) firstAddedId = row.id; onDone(row.id) } }
  return (
    <form className="ws-cust-form" onSubmit={add}>
      <Field label={t.name} {...(wrong ? { error: t.needName } : {})}>{(part) => <Input {...part} autoFocus autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); setWrong(false) }} />}</Field>
      <Field label={t.phone}>{(part) => <Input {...part} type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(event) => setPhone(event.target.value)} />}</Field>
      {matches.length > 1 ? <><p>{a.shared}</p>{matches.map(one => <Button key={one.id} type="button" variant="outline" onClick={() => go('customers', one.id)}>{one.name}</Button>)}</> : twice ? <p role="status" className="ws-cust-line">{fill(t.twice, { name: twice.name })}</p> : null}
      <Field label={t.email}>{(part) => <Input {...part} type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />}</Field>
      {!twice && !isOwner(box.one('person', box.me)) ? <SourcePick value={source} change={setSource} /> : null}
      <div className="ws-cust-do"><Button type="submit" disabled={matches.length > 1}>{twice ? fill(t.openThem, { name: twice.name }) : t.add}</Button></div>
    </form>
  )
}
