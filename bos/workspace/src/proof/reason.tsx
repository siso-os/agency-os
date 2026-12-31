// origin: siso build. Why money is turned back: one tap on a reason of the house, and a sentence where it needs one. Whoever runs the house changes the list here.
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Input } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { MOST, OTHER, addReason, dropReason, reasoned, reasonsOf, type Because } from './reasons.ts'
import { put, useT } from './say.ts'
import './proof.css'

export function useReason() { const house = useHouse(), [said, setSaid] = useState<Because>(); return { said, setSaid, ready: !!said && !!reasoned(house, said) } }
export function Reasons({ said, onSaid }: { said: Because | undefined; onSaid: (said: Because) => void }) {
  const box = useBox(), house = useHouse(), me = useMe(), t = useT(), all = reasonsOf(house), [edits, setEdits] = useState(false), [typed, setTyped] = useState('')
  const add = () => { if (addReason(box, typed)) setTyped('') }
  return (
    <fieldset className="ws-proof-why">
      <legend>{t.why}</legend>
      <div>{all.map((one) => (edits ? <span key={one.id}>{one.label}{one.id === OTHER ? null : <button type="button" aria-label={put(t.dropReason, { n: one.label })} onClick={() => dropReason(box, one.id)}><X aria-hidden="true" /></button>}</span> : <button key={one.id} type="button" aria-pressed={said?.reason === one.id} onClick={() => onSaid({ ...said, reason: one.id })}>{one.label}</button>))}</div>
      {edits ? (all.length < MOST ? <div className="ws-proof-line"><Input value={typed} aria-label={t.newReason} placeholder={t.newReason} maxLength={40} onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }} /><button type="button" className="ws-quiet" disabled={!typed.trim()} onClick={add}><Plus aria-hidden="true" />{t.addReason}</button></div> : null)
        : said ? <Input value={said.why ?? ''} aria-label={said.reason === OTHER ? t.moreMust : t.more} placeholder={said.reason === OTHER ? t.moreMust : t.more} autoComplete="off" onChange={(event) => onSaid({ ...said, why: event.target.value })} /> : null}
      {isOwner(me) ? <button type="button" className="ws-quiet" onClick={() => setEdits(!edits)}>{edits ? t.listDone : t.list}</button> : null}
    </fieldset>
  )
}
