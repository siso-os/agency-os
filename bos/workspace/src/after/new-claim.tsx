// origin: siso build. Writing down what is wrong: whoever it is, what they bought, what they say. Whether it is under warranty shows while it is written.
import { useMemo, useState } from 'react'
import { Button, DateField, Field, Input, SearchSelect, Textarea, toDateKey } from '@siso-blocks/bos/ui'
import { ActionFoot, Switch } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { PickBuyer } from '../customers/pick.tsx'
import { day } from '../deliver/say.ts'
import { fill } from '../base/money-say.ts'
import { dayAt } from '../fields/values.ts'
import { open, stillTheirs } from './claim.ts'
import { Shots } from '../base/shots.tsx'
import { Covered } from './parts.tsx'
import { claimNo, useT } from './say.ts'
import { coverOf, handedOn, pieceNow, piecesCalled, today, type About } from './sold.ts'

export interface From { of?: string; id?: string }
const phoneOf = (box: ReturnType<typeof useBox>, id: string | undefined) => { const row = box.one('row', id), field = row && box.one('table', row.table)?.fields.find((one) => one.type === 'phone'); return field && row.values[field.id] ? String(row.values[field.id]) : '' }
export function NewClaim({ from, onDone }: { from: From; onDone: (id: string) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), orders = useAll('order')
  const start = useMemo(() => { const piece = from.of === 'piece' ? pieceNow(box, from.id) : undefined, order = box.one('order', from.of === 'order' ? from.id : piece?.order), row = from.of === 'who' ? from.id : order?.row; return { who: order?.who ?? piece?.who ?? (row ? rowName(box, row) : ''), row, piece: piece?.piece.id, order: order?.id } }, [box, from.of, from.id])
  const [who, setWho] = useState({ name: start.who, row: start.row }), [phone, setPhone] = useState(() => phoneOf(box, start.row)), [about, setAbout] = useState<About>(() => (start.piece ? { piece: start.piece } : {})), [code, setCode] = useState(() => box.one('piece', start.piece)?.code ?? ''), [what, setWhat] = useState(''), [words, setWords] = useState(''), [photos, setPhotos] = useState<string[]>([]), [here, setHere] = useState(true), [lies, setLies] = useState(''), [by, setBy] = useState(''), [wrong, setWrong] = useState(false)
  const lines = useMemo(() => orders.filter((one) => one.state === 'over' && (start.order && from.of === 'order' ? one.id === start.order : who.row ? one.row === who.row : who.name ? one.who === who.name : false)).sort((a, z) => z.at - a.at).flatMap((order) => order.lines.filter((line) => stillTheirs(order, line) > 0).map((line) => ({ value: `${order.id}/${line.id}`, label: line.words, hint: `${fill(t.order, { n: order.number })} · ${day(handedOn(box, order) ?? '')}` }))), [box, orders, who.row, who.name, start.order, from.of, t])
  const chosen = about.order && about.line ? `${about.order}/${about.line}` : '', called = code.trim() ? piecesCalled(box, code) : [], cover = about.piece || about.order ? coverOf(box, about, today(box)) : undefined
  const setPiece = (typed: string) => { setCode(typed); const one = piecesCalled(box, typed)[0], at = one && pieceNow(box, one.id); setAbout(one ? { piece: one.id } : {}); if (at && !who.name) { const order = box.one('order', at.order); setWho({ name: order?.who ?? at.who ?? '', row: order?.row }); setPhone(phoneOf(box, order?.row)) } }
  const write = () => { const made = open(box, { who: who.name, ...(who.row ? { row: who.row } : {}), phone, what, words, photos, ...about, here, lies: here ? lies : '', ...(by ? { day: by } : {}), whose: box.me }); if (typeof made === 'string') setWrong(true); else onDone(made.id) }
  return (
    <form className="ws-dlv-form" onSubmit={(event) => { event.preventDefault(); write() }}>
      <Field label={t.who}>{() => (who.name ? <div className="ws-aft-taken"><b>{who.name}</b><Button type="button" variant="ghost" size="sm" onClick={() => { setWho({ name: '', row: undefined }); setAbout({}); setCode('') }}>{t.undo}</Button></div> : <PickBuyer onTake={(name, row) => { setWho({ name, row }); setPhone(phoneOf(box, row)) }} />)}</Field>
      {lines.length ? <SearchSelect label={t.which} placeholder={t.whichHint} emptyMessage={t.none} value={chosen || null} onValueChange={(to) => { const [order, line] = (to ?? '').split('/'); setCode(''); setAbout(order && line ? { order, line } : {}) }} options={lines} /> : null}
      <Field label={lines.length ? t.number : t.ownCode} {...(code.trim() && !called.length ? { error: t.noNumber } : {})}>{(props) => <Input {...props} value={code} placeholder={t.numberHint} autoComplete="off" onChange={(event) => setPiece(event.target.value)} />}</Field>
      {!about.piece && !about.order ? <Field label={t.whatElse}>{(props) => <Input {...props} value={what} maxLength={160} onChange={(event) => setWhat(event.target.value)} />}</Field> : null}
      {cover ? <p className="ws-aft-says"><Covered claim={{ cover }} /></p> : null}
      <Field label={t.words}>{(props) => <Textarea {...props} rows={3} value={words} placeholder={t.wordsHint} maxLength={2000} onChange={(event) => { setWords(event.target.value); setWrong(false) }} />}</Field>
      <Shots shots={photos} onChange={setPhotos} label={t.photos} />
      <div className="ws-dlv-pair"><Field label={t.phone}>{(props) => <Input {...props} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />}</Field><DateField label={t.byDay} value={by ? new Date(dayAt(by) + 43_200_000) : undefined} onChange={(date) => setBy(date ? toDateKey(date) : '')} /></div>
      <label className="ws-dlv-turn"><span>{t.isHere}</span><Switch checked={here} onCheckedChange={setHere} label={t.isHere} /></label>
      {here ? <Field label={t.lies}>{(props) => <Input {...props} value={lies} placeholder={t.liesHint} maxLength={80} onChange={(event) => setLies(event.target.value)} />}</Field> : null}
      <ActionFoot stick {...(wrong ? { note: <span className="text-crit" role="alert">{claimNo(lang, 'words')}</span> } : {})}><Button type="submit">{t.write}</Button></ActionFoot>
    </form>
  )
}
