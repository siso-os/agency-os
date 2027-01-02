// origin: a partner's screen, taken over as code and drawn in our own hand.
// Sizes and colours on the page of a product: every kind by its picture with its price and what is left, a press opens it; more of them made in one go,
// with what will be made shown first; and products that are there already made kinds of one.
import { Suspense, useState } from 'react'
import { Check } from 'lucide-react'
import { Button, Input, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { PickOne, Sheet } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { late } from '../base/late.ts'
import { fold } from '../base/fold.ts'
import { to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { Piece } from '../store/life.tsx'
import { fill } from '../store/words.ts'
import { AXES, axesOf, colourAvailabilityOf, colourPhotoOf, familyColourSummary, gather, gatherStops, giveAxes, kindSays, kindsOf, valuesOf } from './kinds.ts'
import { useKindT, type KindSaid } from './kinds-words.ts'
import { apart, nameOfAll } from './left.ts'
import type { Thing } from './list.ts'
import { Picture } from '../base/picture.tsx'
import { useMayShape } from './use.ts'
import './kinds.css'

const FEW = 6, split = (typed: string) => typed.split(/[,;\n]/).map((one) => one.trim()).filter(Boolean)
const MatrixSheet = late(() => import('../making/matrix.tsx').then((all) => ({ default: all.MatrixSheet })))

/** The kinds as small pictures, this one ringed: beside the name, for a quick look at the next. */
export function KindRow({ one, all }: { one: Thing; all: Thing[] }) {
  const k = useKindT(), kinds = kindsOf(all, one); if (kinds.length < 2) return null
  return <nav className="gk-row" aria-label={k.title}>{kinds.slice(0, 12).map((each) => {
    const pic = colourPhotoOf(each, kinds)
    return <a key={each.id} href={to('goods', each.id)} aria-current={each.id === one.id ? 'true' : undefined} title={pic.fallback ? `${kindSays(each, all)} (${k.fallbackPhoto})` : kindSays(each, all)} data-none={each.state === 'out' || undefined} data-fallback={pic.fallback || undefined}><Picture src={pic.primary} name={kindSays(each, all)} soon /></a>
  })}{kinds.length > 12 ? <span>+{kinds.length - 12}</span> : null}</nav>
}
export function Kinds({ one, all, may }: { one: Thing; all: Thing[]; may: boolean }) {
  const k = useKindT(), house = useHouse(), shape = useMayShape(), [open, setOpen] = useState(false), [whole, setWhole] = useState(false), kinds = kindsOf(all, one), ready = axesOf(one.table).length > 0, can = may && (ready || shape(one.table)); if (kinds.length < 2 && !can) return null
  const summary = kinds.length > 1 ? familyColourSummary(kinds) : null
  const summaryLine = summary ? [
    fill(k.pictured, { p: formatNumber(summary.pictured), t: formatNumber(summary.total) }),
    fill(k.inStockCount, { n: formatNumber(summary.inStock), t: formatNumber(summary.total) }),
    summary.ask ? fill(k.askCount, { n: formatNumber(summary.ask) }) : '',
    summary.matched ? fill(k.matchedCount, { n: formatNumber(summary.matched), t: formatNumber(summary.total) }) : '',
  ].filter(Boolean).join(' · ') : ''
  return (
    <Piece title={k.title} {...(kinds.length > 1 ? { n: formatNumber(kinds.length) } : {})} aside={can ? <button type="button" onClick={() => setOpen(true)}>{k.more}</button> : undefined}>
      {summaryLine ? <p className="gk-summary" data-family-summary>{summaryLine}</p> : null}
      {kinds.length > 1 ? <ul className="gk-list">{(whole ? kinds : kinds.slice(0, FEW)).map((each) => {
        const pic = colourPhotoOf(each, kinds), avail = colourAvailabilityOf(each)
        const ownWord = each.level === undefined ? '' : each.state === 'out' ? k.noStock : fill(k.left, { n: formatNumber(each.level) })
        const supWord = avail.signal === 'supplier' ? (avail.supplierQty !== undefined ? fill(k.supplierLeft, { n: formatNumber(avail.supplierQty) }) : k.supplierIn) : avail.signal === 'ask' ? k.supplierAsk : ''
        const stockWord = [ownWord, supWord].filter(Boolean).join(' · ')
        const stockTone = avail.signal === 'ask' ? 'low' : avail.signal === 'supplier' ? 'fine' : each.state
        const photoNote = pic.fallback ? k.fallbackPhoto : !pic.owned ? k.noPhoto : ''
        return <li key={each.id} data-photo-owned={pic.owned ? 'true' : 'false'} data-photo-fallback={pic.fallback ? 'true' : undefined} data-stock-signal={avail.signal}><a href={to('goods', each.id)} aria-current={each.id === one.id ? 'true' : undefined}><span className="gk-pic-wrap" data-fallback={pic.fallback || undefined}><Picture src={pic.primary} /></span><span className="gk-label"><b>{kindSays(each, all)}</b>{photoNote ? <small className="gk-photo-note">{photoNote}</small> : null}</span><span><strong>{each.price === undefined ? '—' : minor(each.price, each.currency, each.currency === house.currency, true)}</strong><small data-state={stockTone}>{stockWord}</small></span></a></li>
      })}</ul> : null}
      {kinds.length > FEW && !whole ? <button type="button" className="gk-all" onClick={() => setWhole(true)}>{fill(k.all, { n: formatNumber(kinds.length) })}</button> : null}
      {kinds.length > 1 ? <a className="gk-all" href={to('goods', 'family', one.id)}>{k.editTable}</a> : null}
      {open ? <Suspense fallback={null}><MatrixSheet one={one} open={open} onClose={() => setOpen(false)} /></Suspense> : null}
    </Piece>
  )
}
/** The first time in a table: what its kinds differ in. */
function Differ({ one, k }: { one: Thing; k: KindSaid }) {
  const box = useBox(), [own, setOwn] = useState(''), [picked, setPicked] = useState<string[]>([]), used = new Set([one.table.fields[0]!.id, one.table.sell!.group, one.table.sell!.brand, one.table.sell!.code, one.table.sell!.words]), had = one.table.fields.filter((each) => !used.has(each.id) && (one.table.sell!.facts?.includes(each.id) || each.type === 'choice') && (each.type === 'text' || each.type === 'choice')).map((each) => each.name)
  const offer = [...new Map([...had, k.size, k.colour, ...picked].map((name) => [fold(name), name])).values()], names = [...new Set([...picked, ...split(own)])].slice(0, AXES)
  return (
    <div className="gk-form">
      <div className="gk-chips">{offer.map((name) => <button key={name} type="button" aria-pressed={picked.includes(name)} disabled={!picked.includes(name) && names.length >= AXES} onClick={() => setPicked(picked.includes(name) ? picked.filter((each) => each !== name) : [...picked, name])}>{picked.includes(name) ? <Check aria-hidden="true" /> : null}{name}</button>)}</div>
      <Input aria-label={k.another} placeholder={k.another} value={own} onChange={(event) => setOwn(event.target.value)} />
      <footer><Button disabled={!names.length} onClick={() => giveAxes(box, one.table, names, k.family)}>{k.keep}</Button></footer>
    </div>
  )
}
/** Ticked products that are one thing in several kinds. */
export function Gather({ some, all, open, onClose, onDone }: { some: Thing[]; all: Thing[]; open: boolean; onClose: () => void; onDone: () => void }) {
  const k = useKindT(), box = useBox(), { toast } = useToast(), table = some[0]?.table, axes = table ? axesOf(table) : [], [by, setBy] = useState(''), field = axes.find((one) => one.id === by) ?? axes[0], [said, setSaid] = useState<Record<string, string>>({}), [tried, setTried] = useState(false), head = some.length ? nameOfAll(some) : ''
  const values = Object.fromEntries(some.map((one) => { const own = field ? valuesOf(one, [field])[0]! : '', rest = apart(one.name, head); return [one.id, said[one.id] ?? (own || (rest === one.name ? '' : rest))] })), stops = gatherStops(some, field, values, all), n = stops?.one?.name ?? ''
  const why = stops && { few: k.gFew, tables: k.gTables, axes: k.gAxes, family: fill(k.gFamily, { n }), blank: fill(k.gBlank, { n }), same: fill(k.gSame, { n }) }[stops.stop]
  return (
    <Sheet open={open} onClose={onClose} title={k.gather} description={axes.length ? k.gatherLine : k.differLine}>
      {open && some.length ? axes.length || !table ? <div className="gk-form">
        {axes.length > 1 ? <PickOne label={k.gatherBy} showLabel plain options={axes.map((one) => ({ value: one.id, label: one.name }))} value={field!.id} onChange={(next) => { setBy(next); setSaid({}) }} /> : null}
        <ul className="gk-gather">{some.map((one) => <li key={one.id}><Picture src={one.pictures[0]} /><label><span>{one.name}</span><Input aria-label={`${field?.name ?? ''}: ${one.name}`} value={values[one.id]} onChange={(event) => setSaid({ ...said, [one.id]: event.target.value })} /></label></li>)}</ul>
        <footer>{why && (tried || ['few', 'tables', 'family'].includes(stops.stop)) ? <em role="alert">{why}</em> : null}<Button onClick={async () => { if (stops || !field) { setTried(true); return } gather(box, all, some, field, values); if ((await box.settled()).state!=='saved') return; toast({ type: 'success', title: fill(k.gathered, { n: formatNumber(some.length) }), action: { label: k.undo, onClick: () => { box.undo() } } }); onDone() }}>{k.gather}</Button></footer>
      </div> : <Differ one={some[0]!} k={k} /> : null}
    </Sheet>
  )
}
