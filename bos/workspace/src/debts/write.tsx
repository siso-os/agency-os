// origin: a partner's screen, taken over as code and set on the box. The two rare things, under the three dots: a debt from before this book began, and
// cash a carrier took from a customer and still holds.
import { useState } from 'react'
import { Button, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, SearchSelect } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { inDays } from '../money/sums.ts'
import { setOut, writeOld } from './acts.ts'
import type { Debtor, Piece } from './owed.ts'
import { fill, toDay, typedCents, useMoney, useT } from './say.ts'

/** One paper that is paid in parts stands here once for each. */
const keyOf = (one: Piece) => `${one.id}/${one.part ?? 0}`
export function Old({ onClose }: { onClose: () => void }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), { toast } = useToast(), money = useMoney(), tables = useAll('table'), rows = useAll('row'), [who, setWho] = useState<string | null>(null), [typed, setTyped] = useState(''), [on, setOn] = useState(inDays(-30)), [due, setDue] = useState(inDays(0)), [words, setWords] = useState('')
  const people = new Set(tables.filter((one) => one.fields.some((field) => field.type === 'phone' || field.type === 'email') && !one.fields.some((field) => field.type === 'file')).map((one) => one.id)), cents = typedCents(typed, currency) ?? 0, ready = who && cents && due >= on
  const write = () => { if (!who) return; writeOld(box, { who: rowName(box, who), row: who, cents, on, due, words: words.trim() || t.whatUsual }); toast({ type: 'success', title: fill(t.recorded, { v: money(cents) }) }); onClose() }
  return (
    <div className="ws-owe-form">
      <p className="ws-owe-hint">{t.oldSays}</p>
      <SearchSelect label={t.who} placeholder={t.whoHint} emptyMessage={t.nobody} value={who} onValueChange={setWho} options={rows.filter((one) => !one.bin && people.has(one.table)).map((one) => ({ value: one.id, label: rowName(box, one.id) }))} />
      <MoneyBox label={t.much} value={typed} onValueChange={setTyped} currency={currency} />
      <div className="ws-owe-pair"><DateField label={t.from} value={toDay(on)} onChange={(date) => date && setOn(toDateKey(date))} /><DateField label={t.due} value={toDay(due)} onChange={(date) => date && setDue(toDateKey(date))} /></div>
      <Field label={t.what}>{(props) => <Input {...props} value={words} placeholder={t.whatUsual} onChange={(event) => setWords(event.target.value)} />}</Field>
      <ActionFoot stick note={ready ? undefined : t.needs}><Button disabled={!ready} onClick={write}>{t.writeDown}</Button></ActionFoot>
    </div>
  )
}
export function Holds({ all, onClose }: { all: Debtor[]; onClose: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), money = useMoney(), [which, setWhich] = useState<string | null>(null), [typed, setTyped] = useState(''), [holder, setHolder] = useState(''), [code, setCode] = useState(''), [on, setOn] = useState(inDays(0))
  const pieces = all.flatMap((one) => one.pieces.filter((piece) => piece.of !== 'opening').map((piece) => ({ piece, one }))), found = pieces.find(({ piece }) => keyOf(piece) === which), cents = found ? typedCents(typed || typedOf(found.piece.owes, found.one.currency), found.one.currency) ?? 0 : 0, ready = found && cents && cents <= found.piece.owes && holder.trim()
  const write = () => { if (!found) return; setOut(box, { how: 'carrier', cents, currency: found.one.currency, ...(found.piece.of === 'bill' ? { bill: found.piece.id } : { order: found.piece.id }), holder: holder.trim(), ...(code.trim() ? { code: code.trim() } : {}), on }); toast({ type: 'success', title: t.saved }); onClose() }
  return (
    <div className="ws-owe-form">
      <SearchSelect label={t.which} placeholder={t.whichHint} emptyMessage={t.whichNone} value={which} onValueChange={setWhich} options={pieces.map(({ piece, one }) => ({ value: keyOf(piece), label: `${one.name} · ${piece.number}`, hint: money(piece.owes, one.currency) }))} />
      <MoneyBox label={t.much} value={typed || (found ? typedOf(found.piece.owes, found.one.currency) : '')} onValueChange={setTyped} currency={found?.one.currency ?? box.one('house', 'house')!.currency} />
      <div className="ws-owe-pair"><Field label={t.holder}>{(props) => <Input {...props} value={holder} onChange={(event) => setHolder(event.target.value)} />}</Field><Field label={t.code}>{(props) => <Input {...props} value={code} onChange={(event) => setCode(event.target.value)} />}</Field></div>
      <DateField label={t.from} value={toDay(on)} onChange={(date) => date && setOn(toDateKey(date))} />
      <ActionFoot stick note={ready ? undefined : t.wayNeeds}><Button disabled={!ready} onClick={write}>{t.writeDown}</Button></ActionFoot>
    </div>
  )
}
