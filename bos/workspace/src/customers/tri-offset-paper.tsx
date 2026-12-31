// origin: siso build. One set-off between three as it was written down: who asked, where it stands, and what whoever looks at it may still do with it.
import { useState } from 'react'
import { Check } from 'lucide-react'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { inLine } from '../base/use-door.ts'
import { to, when } from '../base/words.ts'
import { exact } from '../till/said.ts'
import { heldOn } from '../yes/held.ts'
import { Held } from '../yes/parts.tsx'
import type { TriOffset } from './kinds.ts'
import { ThreeSides } from './three-sides.tsx'
import { threeDoes, threeNow } from './tri-offset-read.ts'
import { threeWords, useThreeT } from './tri-offset-say.ts'
import { useThree } from './use-three.ts'

export function ThreePaper({ one }: { one: TriOffset }) {
  // An undo that waits for a yes is not asked for twice.
  const waits = heldOn(useAll('deed'), 'triOffset', one.id).length > 0
  const box = useBox(), t = useThreeT(), { lang } = useHouse(), me = useMe(), people = usePeople(), { busy, wrong, setWrong, say } = useThree(), [ending, setEnding] = useState<'undo' | 'no'>(), [why, setWhy] = useState('')
  const v = (n: number) => exact(n, one.currency), last = one.steps.at(-1), may = threeDoes(box, one, me), now = may.answer ? threeNow(box, one) : undefined, is = { asks: t.asks, done: t.done_, no: t.no, undone: t.undone }[one.state]
  const send = async (body: Record<string, unknown>, done: string) => { if (await say({ id: one.id, ...body }, done)) { setEnding(undefined); setWhy('') } }
  return <li>
    <div><b><a href={to('customers', one.customerRow)}>{one.customerName}</a> → <a href={to('customers', one.supplierRow)}>{one.supplierName}</a></b><strong>{v(one.cents)}</strong></div>
    <small>{inLine(one.number, is, last && `${people.get(last.by)?.name ?? ''}, ${when(last.at)}`, last?.why ?? one.why, one.bridge)}</small>
    {now ? now.moved ? <p role="alert">{threeWords(lang).moved}</p> : <ThreeSides from={now.from} into={now.into} sum={one.cents} currency={one.currency} /> : null}
    <Held of="triOffset" id={one.id} />
    {ending && !waits ? <form className="ws-trade-form" onSubmit={(event) => { event.preventDefault(); void (ending === 'undo' ? send({ action: 'undo', why }, t.undoDone) : send({ action: 'decide', approved: false, why }, t.refused)) }}>
      <Field label={ending === 'undo' ? t.undoWhy : t.why} {...(wrong ? { error: wrong } : {})}>{(part) => <Input {...part} autoFocus autoComplete="off" maxLength={500} value={why} onChange={(event) => { setWhy(event.target.value); setWrong('') }} />}</Field>
      <div><Button size="sm" type="submit" variant="destructive" disabled={busy || !why.trim()}>{ending === 'undo' ? t.undo : t.refuse}</Button><Button size="sm" variant="ghost" onClick={() => { setEnding(undefined); setWrong('') }}>{t.keep}</Button></div></form>
      : <>{wrong ? <p role="alert">{wrong}</p> : null}<div className="ws-three-acts">
        {may.back ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void send({ action: 'decide', approved: false }, t.withdrawn)}>{t.back}</Button> : null}
        {may.answer ? <><Button size="sm" disabled={busy || now?.moved} onClick={() => void send({ action: 'decide', approved: true }, t.done)}><Check aria-hidden="true" />{t.yes}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setEnding('no')}>{t.refuse}</Button></> : null}
        {may.undo && !waits ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEnding('undo')}>{t.undo}</Button> : null}
      </div></>}
  </li>
}
