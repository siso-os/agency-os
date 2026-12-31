// origin: a partner's screen, taken over as code and set on the box. A new batch: which products, who writes, and what to mind.
import { useMemo, useState, type FormEvent } from 'react'
import { Button, Field, Input, SearchInput, Select, Textarea, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, EmptyLine, Fold, best } from '@siso-blocks/bos/desk'
import { useBox } from '../../base/box.ts'
import type { Person } from '../../base/model.ts'
import { Picture } from '../../base/picture.tsx'
import { fill } from '../said.ts'
import { MOST, makeBatch } from './acts.ts'
import type { Todo } from './batch.ts'
import { useCopyWords } from './said.ts'

const FIRST = 10, SHOWN = 60
export function Make({ todo, first, agents, onDone }: { todo: Todo[]; /** Picked before it opened. */ first: string[]; agents: Person[]; onDone: (batch: string) => void }) {
  const t = useCopyWords(), box = useBox(), { toast } = useToast(), [picked, setPicked] = useState<string[]>(first.length ? first : todo.slice(0, FIRST).map((one) => one.good.id)), [agent, setAgent] = useState(agents[0]!.id), [name, setName] = useState(''), [mind, setMind] = useState(''), [query, setQuery] = useState('')
  const rows = useMemo(() => best(query, todo, (one) => ({ label: one.good.name, codes: one.good.codes })), [query, todo]), n = picked.length, full = n >= MOST
  const send = (event: FormEvent) => {
    event.preventDefault(); if (!n) return
    const called = name.trim() || t.unnamed, goods = picked.flatMap((id) => todo.find((one) => one.good.id === id)?.good ?? []), made = makeBatch(box, { goods, agent, name: called, ask: (lines) => fill(t.ask, { name: called, mind: mind.trim(), lines }) }); if (!made) return
    onDone(made.batch); toast({ type: 'success', title: fill(t.going, { who: agents.find((one) => one.id === agent)!.name, n: made.many }), action: { label: t.undo, onClick: () => { box.undo() } } })
  }
  return (
    <form className="ws-mk-make" onSubmit={send}>
      {agents.length > 1 ? <Field label={t.who}>{(p) => <Select {...p} className="ws-box" value={agent} onChange={(event) => setAgent(event.target.value)}>{agents.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select>}</Field> : null}
      <fieldset><legend>{t.what}</legend>
        <div className="ws-mk-line"><b>{fill(t.picked, { n })}</b><span className="ws-mk-badges"><Button variant="ghost" size="sm" onClick={() => setPicked(rows.slice(0, FIRST).map((one) => one.good.id))}>{fill(t.first, { n: Math.min(FIRST, rows.length) })}</Button>{n ? <Button variant="ghost" size="sm" onClick={() => setPicked([])}>{t.clear}</Button> : null}</span></div>
        {todo.length > 8 ? <SearchInput label={t.find} placeholder={t.find} value={query} onValueChange={setQuery} /> : null}
        {rows.length ? <ul className="ws-mk-rows">{rows.slice(0, SHOWN).map(({ good, lacks }) => { const on = picked.includes(good.id); return <li key={good.id}><label className="ws-mk-tick"><input type="checkbox" checked={on} disabled={!on && full} onChange={() => setPicked(on ? picked.filter((one) => one !== good.id) : [...picked, good.id])} /><Picture {...(good.picture ? { src: good.picture } : {})} /><span><b>{good.name}</b><small>{fill(t.lacks, { what: lacks.map((one) => one.name.toLowerCase()).join(', ') })}</small></span></label></li> })}</ul> : <EmptyLine>{todo.length ? t.noneFound : t.noneTodo}</EmptyLine>}
        {rows.length > SHOWN ? <p className="ws-mk-small">{fill(t.more, { n: SHOWN, all: rows.length })}</p> : null}{full ? <p className="ws-mk-small">{fill(t.mostly, { n: MOST })}</p> : null}
      </fieldset>
      <Fold title={t.mind} says={t.optional}><div className="ws-mk-more"><Field label={t.name}>{(p) => <Input {...p} value={name} maxLength={80} autoComplete="off" onChange={(event) => setName(event.target.value)} />}</Field><Field label={t.mind}>{(p) => <Textarea {...p} rows={3} maxLength={1000} placeholder={t.mindLike} value={mind} onChange={(event) => setMind(event.target.value)} />}</Field></div></Fold>
      <ActionFoot stick note={n ? undefined : t.whatNone}><Button type="submit" disabled={!n}>{n === 1 ? t.goOne : fill(t.go, { n })}</Button></ActionFoot>
    </form>
  )
}
