// origin: a partner's screen, its rules taken over and drawn in our own hand. Which products seem to be there twice; the two of them beside each other, which one
// stays and what goes over, before anybody says yes; and on the page of the one that stayed, the way back.
import { useMemo, useState } from 'react'
import { ActionFoot, PickOne, Sheet, rank, SearchPick, type PickAnswer } from '@siso-blocks/bos/desk'
import { Button, formatNumber, Input, Select, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { go, to, when } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { many } from '../store/bits.tsx'
import { Piece } from '../store/life.tsx'
import { useStock } from '../store/use.ts'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { blocking, owner, type NameRule } from './join-guard.ts'
import { makeRow } from '../fields/values.ts'
import { shopTables, type Thing } from '../goods/list.ts'
import { Picture } from '../base/picture.tsx'
import { joinedInto, mayJoin, mayPart, overOf, putTogether, takeApart } from './same.ts'
import { useSameT } from './same-words.ts'
import { likeThis, sayUnlike, shelfIn, twinsIn } from './twins.ts'
import { useMayChange, useThings } from '../goods/use.ts'
import { useT } from '../goods/words.ts'
import './same.css'

export default function Same({ id, other }: { id?: string; other?: string }) { const all = useThings(), one = all.find((each) => each.id === id), me=useMe(), s=useSameT(); if(!owner(me))return <Nothing scene="all-done" title={s.s_owner} />; return one ? <Two key={`${id} ${other}`} one={one} all={all} other={all.find((each) => each.id === other)} /> : <Pairs all={all} /> }

function Pairs({ all }: { all: Thing[] }) {
  const box = useBox(), t = useT(), s = useSameT(), { toast } = useToast(), may = useMayChange(), rows = useAll('row'), tables=useAll('table'), pairs = useMemo(() => twinsIn(box), [box, rows,tables]), byId = new Map(all.map((one) => [one.id, one]))
  const shown = pairs.flatMap((pair) => { const a = byId.get(pair.a), z = byId.get(pair.z); return a && z && may(a.table, a.row) && may(z.table, z.row) ? [{ pair, a, z }] : [] }), bar = <Bar title={s.title} say={t.more} back={{ at: ['goods'], label: t.title }} />
  if (!shown.length) return <div className="ws-sheet gd-page">{bar}<Names /><Nothing scene="all-done" title={s.good} /></div>
  return (
    <div className="ws-sheet gd-page">
      {bar}<Names /><Top figure={formatNumber(shown.length)} says={many(shown.length, s.says)} />
      <ul className="gm-pairs">{shown.map(({ pair, a, z }) => (
        <li key={`${a.id} ${z.id}`}>
          <a href={to('goods', 'same', a.id, z.id)}><span className="gm-both"><Picture src={a.pictures[0]} /><Picture src={z.pictures[0]} /></span><span><b>{a.name}</b><b>{z.name}</b><small>{pair.why === 'code' ? s.by : pair.why==='model' ? s.model+' '+pair.model : pair.score === 100 ? s.name : s.near}</small></span></a>
          <span><Button size="sm" variant="ghost" onClick={() => { sayUnlike(box, a.id, z.id); toast({ type: 'success', title: s.notSaid, action: { label: s.undo, onClick: () => { box.undo() } } }) }}>{s.not}</Button><Button size="sm" variant="outline" onClick={() => go('goods', 'same', a.id, z.id)}>{s.look}</Button></span>
        </li>))}</ul>
    </div>
  )
}

function Two({ one, all, other }: { one: Thing; all: Thing[]; other?: Thing }) {
  const box = useBox(), t = useT(), s = useSameT(), house = useHouse(), { toast } = useToast(), stock = useStock(), [stays, setStays] = useState<string>()
  useAll('order'); useAll('slip'); useAll('evening'); useAll('trip')
  const pick = useMemo(() => all.filter((each) => each.id !== one.id && each.table.id === one.table.id).map((each): PickAnswer => ({ value: each.id, label: each.name, codes: each.codes, hint: each.code || each.group })), [all, one])
  const bar = <Bar title={s.title} say={t.more} back={{ at: ['goods', 'same'], label: s.title }} />
  if (!other || other.id === one.id) return <div className="ws-sheet gd-page">{bar}<section className="gm-two"><h1>{s.other}</h1><Side one={one} /><SearchPick label={s.other} placeholder={s.find} autoFocus minChars={0} find={(q) => (q.trim() ? rank(q, pick, 30) : pick.slice(0, 8))} onPick={(each) => go('goods', 'same', one.id, each.value)} /></section></div>
  // Whichever was there first stays, until somebody says otherwise.
  const both = [one, other], first = one.row.made <= other.row.made ? one : other, keep = both.find((each) => each.id === stays) ?? first, gone = keep === one ? other : one, stop = mayJoin(box, one.table, keep.row, gone.row), over = overOf(box, one.table, keep.row, gone.row)
  const money = (cents: number | undefined) => (cents === undefined ? '—' : minor(cents, keep.currency, keep.currency === house.currency, true)), worth = stock.byId.get(gone.id)?.value
  const lines = [over.n ? (worth === undefined ? many(over.n, s.piecesBare) : fill(many(over.n, s.pieces), { v: minor(worth, house.currency, true) })) : one.item ? s.none : '', over.codes.length ? fill(s.codes, { w: over.codes.join(', ') }) : '', over.pictures > 0 ? many(over.pictures, s.pictures) : '', over.fields.length ? fill(s.fields, { w: over.fields.join(', ') }) : '', keep.price !== undefined && gone.price !== undefined && keep.price !== gone.price ? fill(s.price, { v: money(keep.price), w: money(gone.price) }) : '',
    over.papers ? many(over.papers, s.papers) : '', over.kept ? many(over.kept, s.kept) : '', s.papersStay, fill(s.address, { w: keep.name }), s.until].filter(Boolean)
  const make = () => { if (putTogether(box, keep.id, gone.id, { out: fill(s.out, { w: keep.name }), into: fill(s.into, { w: gone.name }) })) return; toast({ type: 'success', title: fill(s.made, { w: keep.name }), action: { label: s.undo, onClick: () => { box.undo() } } }); go('goods', keep.id) }
  return (
    <div className="ws-sheet gd-page">
      {bar}
      <section className="gm-two">
        <h1>{s.one}</h1>
        <div className="gm-sides" role="radiogroup" aria-label={s.which}>{both.map((each) => <button key={each.id} type="button" role="radio" aria-checked={each === keep} onClick={() => setStays(each.id)}><Side one={each} /><em>{each === keep ? s.stays : s.goes}</em></button>)}</div>
        {stop ? <p className="gm-stop" role="alert">{s[`s_${stop}`]} {blocking(box,keep.row,gone.row).map(d=>d.paper).join(' · ')}</p> : <ul className="gm-over">{lines.map((line) => <li key={line}>{line}</li>)}</ul>}
        <ActionFoot stick><Button type="button" variant="outline" onClick={() => { sayUnlike(box, one.id, other.id); toast({ type: 'success', title: s.notSaid, action: { label: s.undo, onClick: () => { box.undo() } } }); go('goods', 'same') }}>{s.not}</Button><Button type="button" disabled={!!stop} onClick={make}>{s.make}</Button></ActionFoot>
      </section>
    </div>
  )
}
function Side({ one }: { one: Thing }) {
  const s = useSameT(), house = useHouse()
  return <span className="gm-side"><Picture src={one.pictures[0]} /><b>{one.name}</b><small>{one.code || s.noCode}</small><small>{[one.price === undefined ? '' : minor(one.price, one.currency, one.currency === house.currency, true), one.level === undefined ? '' : fill(s.left, { n: formatNumber(one.level) })].filter(Boolean).join(' · ')}</small></span>
}

/** On the page of the one that stayed. */
export function Joined({ one, may }: { one: Thing; may: boolean }) {
  const box = useBox(), s = useSameT(), { toast } = useToast(); useAll('row'); useAll('trip'); useAll('order'); useAll('buy')
  const allowed=owner(useMe()), all = joinedInto(box, one.id); if (!all.length) return null
  const name = (row: Thing['row']) => String(row.values[one.table.fields[0]!.id] ?? '')
  return (
    <Piece title={s.was}><ul className="sl-rows gm-was">{all.map((row) => { const late = mayPart(box, row); return (
      <li key={row.id}><div><b>{name(row)}</b><small>{[fill(s.since, { d: when(row.joined!.at) }), late ? s[`l_${late}`] : ''].filter(Boolean).join('. ')}</small></div>
        {allowed && may && !late ? <Button size="sm" variant="outline" onClick={() => { if (takeApart(box, row.id, { out: fill(s.into, { w: name(row) }), into: fill(s.out, { w: one.name }) })) return; toast({ type: 'success', title: s.parted, action: { label: s.undo, onClick: () => { box.undo() } } }) }}>{s.part}</Button> : null}</li>) })}</ul></Piece>
  )
}
/** A new one begins with its name; the rest is asked where it stands. */
export function Fresh({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useBox(), t = useT(), s=useSameT(), may = useMayChange(), source=useAll('table'), rows=useAll('row')
  const [reason,explain]=useState('')
  const tables = shopTables(box).filter((one) => may(one)), [name, setName] = useState(''), [at, setAt] = useState(tables[0]?.id ?? '')
  const table=tables.find(t=>t.id===at) ?? tables[0], index=useMemo(()=>shelfIn(box,table?.id),[box,table,source,rows])
  const found=likeThis(index,{name}), other=found && box.one('row',found)
  const ready=!!name.trim() && (!other || reason.trim().length>=3)
  const make=()=>{
    if(!ready || !table)return
    const row=box.together(()=>{
      const made=makeRow(box,table,{[table.fields[0]!.id]:name.trim()})
      if(other)box.patch('row',made.id,{distinct:{from:other.id,by:box.me,at:Date.now(),reason:reason.trim()},unlike:[other.id]})
      return made
    })
    onClose();go('goods',row.id)
  }
  return (
    <Sheet open={open} onClose={onClose} title={t.add} size="narrow" footer={<Button onClick={make} disabled={!ready}>{t.make}</Button>}>
      <div className="gd-new"><label className="gd-field"><span>{t.nameNew}</span><Input value={name} onChange={(event) => { setName(event.target.value);explain('') }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); make() } }} /></label>{tables.length > 1 ? <PickOne label={t.inTable} showLabel plain options={tables.map((one) => ({ value: one.id, label: one.name }))} value={at} onChange={id=>{setAt(id);explain('')}} /> : null}{other && table && <>
        <p className="gm-already" role="status"><span>{fill(s.already,{w:String(other.values[table.fields[0]!.id] ?? '')})}</span><Button size="sm" variant="outline" onClick={()=>{onClose();go('goods',other.id)}}>{s.open}</Button></p>
        <label className="gd-field"><span>{s.reason}</span><Input value={reason} maxLength={300} onChange={e=>explain(e.target.value)} /></label>
      </>}</div>
    </Sheet>
  )
}

function Names() {
  const box=useBox(),s=useSameT(),t=useT(),tables=shopTables(box),[id,pick]=useState(''), table=tables.find(t=>t.id===id) ?? tables[0]
  const [kind,choose]=useState<NameRule['kind']>('synonym'), [from,setFrom]=useState(''), [to,setTo]=useState('')
  if(!table)return null
  const rules=table.sell!.names ?? [], save=(names:NameRule[])=>box.patch('table',table.id,{sell:{...table.sell!,names},at:Date.now(),by:box.me})
  return <details className="gm-names"><summary>{s.rules}</summary>
    {tables.length>1 && <Select aria-label={t.title} value={table.id} onChange={e=>pick(e.target.value)}>{tables.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</Select>}
    {rules.map((r,i)=><div key={i}>{s[r.kind]} · {r.from} → {r.to}<Button variant="ghost" size="sm" onClick={()=>save(rules.filter((_,n)=>i!==n))}>{s.remove}</Button></div>)}
    <form onSubmit={e=>{e.preventDefault();save([...rules,{kind,from:from.trim(),to:to.trim()}]);setFrom('');setTo('')}}>
      <Select aria-label={s.rules} value={kind} onChange={e=>choose(e.target.value as NameRule['kind'])}><option value="synonym">{s.synonym}</option><option value="series_brand">{s.series_brand}</option></Select>
      <Input aria-label={s.from} placeholder={s.from} maxLength={100} value={from} onChange={e=>setFrom(e.target.value)} />
      <Input aria-label={s.to} placeholder={s.to} maxLength={100} value={to} onChange={e=>setTo(e.target.value)} />
      <Button type="submit" size="sm" disabled={!from.trim() || !to.trim() || from.trim()===to.trim()}>{s.addRule}</Button>
    </form>
  </details>
}
