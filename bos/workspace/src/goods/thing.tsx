// origin: a partner's screen, taken over as code and drawn in our own hand.
// The page of one product. On top what it looks like, what it is called, what it costs, how many are left and where; under it how it sells and what came
// and went, and beside that its words, its facts and its prices. Everything is read here and changed here, and nothing stands in a box.
import { Floor } from '../prices/editor.tsx'
import { Suspense, useContext, useState } from 'react'
import { ChevronLeft, ChevronRight, GitMerge, ImagePlus, Images, Package, Pencil, Plus, Send as SendMark, Sparkles, Table2, Tag, Trash2 } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu, PickOne, Sheet, type MoreItem } from '@siso-blocks/bos/desk'
import { BarContext } from '../base/bar.ts'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { hrefOf } from '../base/links.ts'
import type { Field } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { readPicture } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { costOf } from '../stock/shelf.ts'
import { homeOf } from '../stock/stock.ts'
import { Life, Piece, Where } from '../store/life.tsx'
import { useStock } from '../store/use.ts'
import { fill } from '../store/words.ts'
import { say, setValue } from '../fields/values.ts'
import { Bar } from '../base/page-bar.tsx'
import { Fact, Write, canType } from './box.tsx'
import { DealNote, DealSheet, Deals } from '../goods-prices/deal.tsx'
import { useDealT } from '../goods-prices/deal-words.ts'
import { late } from '../base/late.ts'
import { isFar } from '../base/far.ts'
import { WhenRead } from '../base/far-text.tsx'
import { Make } from '../base/make.tsx'
import { AfterGoods, OnShelf } from '../after/on-goods.tsx'
import { Goes } from './goes.tsx'
import { colourPhotoOf, kindSays, kindsOf } from './kinds.ts'
import { KindRow, Kinds } from './kinds.tsx'
import { showThere } from './left.ts'
import { haltSays, useLeftT } from './left-words.ts'
import { centsIn, mayStand, type Need, type Thing } from './list.ts'
import { assignPhotoToColour, refOf } from '../goods-pics/pics.ts'
import { MOST_RAW, bringPic } from '../goods-pics/pics-bring.ts'
import { Picture } from '../base/picture.tsx'
import { PriceLines } from '../goods-prices/price-lines.tsx'
import { Send } from './send.tsx'
import { NoPicture } from '../goods-pics/shrink.ts'
import { guessesFor, type Guess } from './suggest.ts'
import { useThingT, type ThingSaid } from './thing-words.ts'
import { useMayChange, useThings } from './use.ts'
import { Waiting } from './wait.tsx'
import { useT } from './words.ts'
import { Focus } from './focus.tsx'
import { FilledAtNight, Review } from './review.tsx'
import { SellingNotes } from './selling-notes.tsx'
import { resolveFacts } from './specs.ts'
import './thing.css'

const Others = late(() => import('../goods-stalls/others.tsx').then((all) => ({ default: all.Others })))
const FromThem = late(() => import('../supply/from-them.tsx').then((all) => ({ default: all.FromThem })))
const Joined = late(() => import('../goods-way/same.tsx').then((all) => ({ default: all.Joined })))
const History = late(() => import('./history.tsx').then((all) => ({ default: all.History })))
const OnThing = late(() => import('../making/on-thing.tsx').then((all) => ({ default: all.OnThing })))

/** `need`: what is missing, asked for at once with the cursor in its box. `back`: the list somebody came from, when it is not the products. */
export default function ThingPage({ id: said, need, back }: { id: string; need?: string; back?: { at: string[]; label: string } }) {
  const canChange=useMayChange()
  const t = useT(), h = useThingT(), box = useBox(), me=useMe(), id = homeOf(box, said), all = useThings(), one = all.find((each) => each.id === id), way = back ?? { at: ['goods'], label: h.allOnes }
  box.text(id)
  if (!one) return <NotHere title={h.gone} back={way.at} backLabel={h.back2} />
  return (
    <div className="ws-sheet gd-page gt-page">
      <Way back={way} more={[
        one.item && { id: 'stock', label: h.openShelf, icon: <Package aria-hidden="true" />, onSelect: () => go('stock', 'thing', one.id) }, { id: 'label', label: h.label, icon: <Tag aria-hidden="true" />, onSelect: () => go('print', 'labels', one.table.id, one.id) },
        !!one.table.sell!.picture && { id: 'pics', label: h.pictures, icon: <Images aria-hidden="true" />, onSelect: () => go('files', 'products', one.id) },
        !!one.table.sell?.family && isDeputyOrOwner(box,me) && canChange(one.table,one.row) && canChange(one.table) && { id:'split', label:t.split, icon:<GitMerge aria-hidden="true" />, onSelect:()=>go('goods','split',one.id) },
        me.access==='owner' && !me.agent && all.length > 1 && { id: 'same', label: h.sameAs, icon: <GitMerge aria-hidden="true" />, onSelect: () => go('goods', 'same', one.id) },
        { id: 'row', label: h.openRow, icon: <Table2 aria-hidden="true" />, onSelect: () => { location.hash = hrefOf(box, { of: 'row', id: one.id }) || to('tables', one.table.id) } },
      ]} />
      <Whole key={one.id} one={one} all={all} need={need as Need | undefined} />
    </div>
  )
}

/** The way back and what is rarely done. Without a bar of the frame's own the page begins with them: the product's name is the name of the page. */
function Way({ back, more }: { back: { at: string[]; label: string }; more: (MoreItem | false | undefined)[] }) {
  const t = useT(), bar = useContext(BarContext)
  if (bar) return <Bar title={t.title} say={t.more} back={back} more={more} />
  return <nav className="gt-way"><a className="gd-back" href={to(...back.at)}><ChevronLeft aria-hidden="true" />{back.label}</a><MoreMenu items={more} label={t.more} /></nav>
}
function Whole({ one, all, need }: { one: Thing; all: Thing[]; need?: Need }) {
  const box = useBox(), h = useThingT(), house = useHouse(), may = useMayChange(), stock = useStock(), lying = stock.byId.get(one.id), sell = one.table.sell!, at = (id: string | undefined) => one.table.fields.find((each) => each.id === id), edit = (field: Field | undefined) => !!field && may(one.table, one.row, field.id)
  const has = (field: Field) => field.type === 'check' ? !!one.row.values[field.id] : !!say(box, one.table, one.row, field), cost = costOf(one.table), from = at(one.table.stock?.from), listed = (some: (Field | undefined)[]) => some.flatMap((field) => (field && !isFar(one.row, field.id) ? [field] : []))
  const hasFact = (id: string) => !!at(id) && has(at(id)!)
  const resolved = resolveFacts(one.table,one.row), assigned = new Set(resolved?.map(f => f.field.id))
  const facts = listed([at(sell.code), at(sell.brand), at(sell.group), ...(sell.facts ?? []).filter(id => !resolved || (hasFact(id) && !assigned.has(id))).map(at), at(sell.tax)]), own = new Set([one.table.fields[0]!.id, sell.price, sell.picture, sell.words, sell.online, sell.was, one.table.stock?.field, from?.id, cost?.id, ...facts.map((each) => each.id), ...assigned, ...(sell.facts ?? []), ...(sell.channels ?? []).flatMap((each) => [each.field, each.on])])
  const rest = listed([from, cost, ...one.table.fields.filter((each) => !own.has(each.id) && (has(each) || (!each.fact?.custom && !sell.specs?.rules.some(r => r.field === each.id))) && each.type !== 'picture' && each.type !== 'file')]).filter((each) => has(each) || (edit(each) && canType(each))), words = at(sell.words), open = facts.filter((each) => !has(each) && edit(each) && canType(each)), some = guessesFor(all, one).filter((each) => may(one.table, one.row, each.field))
  const line = (field: Field) => <Fact key={field.id} table={one.table} row={one.row} field={field} may={edit(field)} name={field.id === sell.tax ? h.tax : undefined} currency={house.currency} />
  // What it costs stands under its life in the store, so both columns end near each other. A thing nobody counts has one column.
  const counted = lying && lying.level !== undefined, asked = <><Prices one={one} may={edit(at(sell.price))} /><Suspense fallback={null}><History one={one} /><Others one={one} /></Suspense></>
  return (
    <>
      <section className="gt-top">
        <Look one={one} siblings={kindsOf(all, one)} may={edit(at(sell.picture))} />
        <div>
          <p>{one.brand || one.group ? <Make name={one.brand} after={one.group} /> : h.noBrand}</p>
          <Name one={one} may={edit(one.table.fields[0])} />
          <Price one={one} may={edit(at(sell.price))} start={need === 'price'} />
          <DealNote one={one} price={one.prices[0]!} />
          <OnShelf row={one.row} />
          <KindRow one={one} all={all} />
          {lying ? <Where one={lying} stock={stock} /> : <p>{h.noShelf}</p>}
          <Does one={one} />
          {!!resolved?.length && <Focus one={one} facts={resolved} need={need} />}
        </div>
      </section>
      <div className="gt-board">
        {counted ? <div><Waiting id={one.id} /><Life one={lying} stock={stock} />{asked}</div> : null}
        <div>
          <Review one={one} />
          <FilledAtNight one={one} />
          {some.length ? <Guesses one={one} some={some} /> : null}
          {one.row.make?.parts.length ? <Suspense fallback={null}><OnThing one={one} may={may(one.table, one.row)} /></Suspense> : null}
          {words ? <Words one={one} field={words} may={edit(words)} start={need === 'words'} /> : null}
          <SellingNotes rowId={one.id} />
          {facts.length ? <Piece title={h.factsAre}><dl className="gt-facts">{facts.filter(has).map(line)}</dl><Lacking one={one} fields={open} start={need?.startsWith('field:') ? need.slice(6) : need && ['code', 'brand', 'group'].includes(need) ? sell[need as 'code'] : undefined} currency={house.currency} /></Piece> : null}
          <Kinds one={one} all={all} may={may(one.table)} />
          {!one.row.make?.parts.length ? <Suspense fallback={null}><OnThing one={one} may={may(one.table, one.row)} /></Suspense> : null}
          <Goes one={one} all={all} may={may(one.table, one.row)} />
          {counted || one.theirs || one.row.theirs ? <Suspense fallback={null}><FromThem row={one.row} may={may(one.table, one.row)} entry={one.theirs} /></Suspense> : null}
          {counted ? null : asked}
          <AfterGoods row={one.row} may={may(one.table, one.row)} mayPrice={edit(at(sell.price))} />
          <Suspense fallback={null}><Joined one={one} may={may(one.table, one.row)} /></Suspense>
          {rest.length ? <details className="gt-rest"><summary><ChevronRight aria-hidden="true" />{h.moreFacts}<small>{rest.filter(has).length}</small></summary><dl className="gt-facts">{rest.map(line)}</dl></details> : null}
        </div>
      </div>
    </>
  )
}

/** Its picture large, the others under it, and where a new one goes. */
function Look({ one, siblings, may }: { one: Thing; siblings: Thing[]; may: boolean }) {
  const box = useBox(), h = useThingT(), { toast } = useToast(), mayRow = useMayChange(), [at, setAt] = useState(0), [assignOpen, setAssignOpen] = useState(false), [targetId, setTargetId] = useState(''), [asPrimary, setAsPrimary] = useState(true)
  const all = one.pictures, now = Math.min(at, Math.max(0, all.length - 1)), keep = (next: string[]) => setValue(box, one.row, one.table.sell!.picture!, next.length > 1 ? next : next[0])
  const photoView = colourPhotoOf(one, siblings), shownSrc = all[now] ?? photoView.primary
  const editableSiblings = siblings.filter((each) => !!each.table.sell?.picture && mayRow(each.table, each.row, each.table.sell.picture))
  const wrong = (file: File, why: string) => toast({ type: 'error', title: file.name, description: why })
  const openAssign = () => {
    const first = editableSiblings.find((each) => each.id !== one.id && !each.pictures.length) ?? editableSiblings.find((each) => each.id !== one.id) ?? editableSiblings[0]
    setTargetId(first?.id ?? '')
    setAsPrimary(true)
    setAssignOpen(true)
  }
  const runAssign = () => {
    const ref = all[now], target = editableSiblings.find((each) => each.id === targetId)
    if (!ref || !target) return
    if (assignPhotoToColour(box, target.id, ref, { makePrimary: asPrimary })) {
      toast({ type: 'success', title: fill(h.assignedTo, { colour: kindSays(target, siblings) }), action: { label: h.undo, onClick: () => { box.undo() } } })
    }
    setAssignOpen(false)
  }
  // It goes on the product's shelf in Files too, where the same picture is kept once. Without a place for files it stands in the row itself.
  const read = async (files: FileList | null) => {
    const fresh: string[] = []
    for (const file of files ?? []) {
      if (file.size > MOST_RAW) { wrong(file, h.tooBig); continue }
      try { fresh.push(box.source.keepFile ? refOf((await bringPic(box, file, one.id)).file) : await readPicture(file, 1200)) } catch (error) { wrong(file, error instanceof NoPicture ? (error.why === 'big' ? h.tooBig : h.noPicture) : h.notKept) }
    }
    const next = [...new Set([...all, ...fresh])]; if (fresh.length) { keep(next); setAt(Math.max(0, next.indexOf(fresh[0]!))) }
  }
  return (
    <div className="gt-look" data-fallback={photoView.fallback || undefined}>
      <Picture src={shownSrc} name={one.name} soon />
      {photoView.fallback ? <p className="gt-fallback" data-fallback-note>{h.fallbackPhoto}</p> : null}
      {may || all.length > 1 ? <div>
        {all.length > 1 ? all.map((each, n) => <button key={each} type="button" aria-pressed={n === now} aria-label={`${one.name}, ${n + 1}/${all.length}`} onClick={() => setAt(n)}><Picture src={each} /></button>) : null}
        {may ? <label title={h.addPicture}><ImagePlus aria-hidden="true" /><span className={all.length ? 'sr-only' : undefined}>{h.addPicture}</span><input type="file" accept="image/*" multiple className="sr-only" onChange={(event) => { void read(event.target.files); event.target.value = '' }} /></label> : null}
        {all.length > 0 && editableSiblings.length > 1 ? <Button variant="outline" size="sm" onClick={openAssign}>{h.assignColour}</Button> : null}
        {may && all.length ? <Button variant="ghost" size="icon" aria-label={h.dropPicture} title={h.dropPicture} onClick={() => { keep(all.filter((_, n) => n !== now)); setAt(Math.max(0, now - 1)); toast({ type: 'success', title: h.saved, action: { label: h.undo, onClick: () => { box.undo() } } }) }}><Trash2 aria-hidden="true" /></Button> : null}
      </div> : null}
      <Sheet open={assignOpen} onClose={() => setAssignOpen(false)} title={h.assignColour} description={one.name}>
        {assignOpen && all[now] ? (
          <div className="gt-assign">
            <PickOne label={h.assignPick} showLabel plain value={targetId} onChange={setTargetId} options={editableSiblings.map((each) => ({ value: each.id, label: `${kindSays(each, siblings)} (${each.pictures.length ? h.ownPhoto : h.needsPhoto})` }))} />
            <Switch checked={asPrimary} onCheckedChange={setAsPrimary} label={h.assignPrimary} />
            <footer><Button disabled={!targetId} onClick={runAssign}>{h.assignSave}</Button></footer>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
function Name({ one, may }: { one: Thing; may: boolean }) {
  const h = useThingT(), house = useHouse(), [open, setOpen] = useState(false)
  if (open) return <Write table={one.table} row={one.row} field={one.table.fields[0]!} currency={house.currency} onDone={() => setOpen(false)} />
  return <h1>{one.name}{may ? <Button variant="ghost" size="icon-sm" className="gt-pencil" aria-label={h.changeName} title={h.changeName} onClick={() => setOpen(true)}><Pencil aria-hidden="true" /></Button> : null}</h1>
}
function Price({ one, may, start }: { one: Thing; may: boolean; start: boolean }) {
  const h = useThingT(), house = useHouse(), [open, setOpen] = useState(start && may), field = one.table.fields.find((each) => each.id === one.table.sell!.price)!, says = (cents: number) => minor(cents, one.currency, one.currency === house.currency, true), off = one.was !== undefined && one.price !== undefined ? Math.round((1 - one.price / one.was) * 100) : 0
  if (open) return <Write table={one.table} row={one.row} field={field} currency={house.currency} onDone={() => setOpen(false)} />
  if (one.price === undefined) return may ? <p className="gt-price"><Button variant="outline" onClick={() => setOpen(true)}><Plus aria-hidden="true" />{field.name}</Button></p> : <p className="gt-price">{h.askUs}</p>
  return <p className="gt-price"><strong>{says(one.price)}</strong>{one.was === undefined ? null : <><s aria-label={`${h.was} ${says(one.was)}`}>{says(one.was)}</s>{off > 0 ? <span>{fill(h.offBy, { n: off })}</span> : null}</>}{may ? <Button variant="ghost" size="icon-sm" className="gt-pencil" aria-label={`${h.edit}: ${field.name}`} title={h.edit} onClick={() => setOpen(true)}><Pencil aria-hidden="true" /></Button> : null}</p>
}
/** What it costs in every place it is sold at, and for some days. */
function Prices({ one, may }: { one: Thing; may: boolean }) {
  const h = useThingT(), d = useDealT(), [open, setOpen] = useState(false), can = may && one.price !== undefined; if (one.prices.length < 2 && !can && !one.row.deals?.length) return null
  return <Piece title={h.prices} aside={can ? <button type="button" onClick={() => setOpen(true)}>{d.add}</button> : undefined}><PriceLines one={one} /><Floor key={one.id} row={one.row} currency={one.currency} /><Deals one={one} /><DealSheet some={[one]} open={open} onClose={() => setOpen(false)} /></Piece>
}
/** The one thing somebody does with a product most days, and whether a stranger can see it. */
function Does({ one }: { one: Thing }) {
  const box = useBox(), h = useThingT(), l = useLeftT(), may = useMayChange(), online = one.table.sell!.online, can = mayStand(one), [open, setOpen] = useState(false)
  return (
    <div className="gt-does">
      <Button onClick={() => setOpen(true)}><SendMark aria-hidden="true" />{h.send}</Button>
      {online && may(one.table, one.row, online) ? <div><Switch label={h.online} checked={one.online} disabled={!can && !one.online} onCheckedChange={(next: boolean) => { showThere(box, [one], next) }} />{can ? null : <small>{fill(h.cannot, { what: one.halts.map((each) => haltSays(l, one.table, each)).join(', ') })}</small>}</div> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={one.name}><Send one={one} /></Sheet>
    </div>
  )
}
function Words({ one, field, may, start }: { one: Thing; field: Field; may: boolean; start: boolean }) {
  const h = useThingT(), house = useHouse(), [open, setOpen] = useState(start && may)
  // No line: what is there is not said to be missing, and nothing is written over it.
  if (isFar(one.row, field.id)) return <Piece title={h.words}><WhenRead id={one.id}>{() => null}</WhenRead></Piece>
  return (
    <Piece title={h.words} aside={may && one.words && !open ? <button type="button" onClick={() => setOpen(true)}>{h.edit}</button> : undefined}>
      {open ? <Write table={one.table} row={one.row} field={field} currency={house.currency} onDone={() => setOpen(false)} /> : one.words ? <p className="gt-words">{one.words}</p> : <p className="gt-words" data-none="">{h.noWordsYet}{may ? <Button variant="outline" size="sm" onClick={() => setOpen(true)}>{h.write}</Button> : null}</p>}
    </Piece>
  )
}
/** What is not there yet, together on one line: a tap opens the box for it. */
function Lacking({ one, fields, start, currency }: { one: Thing; fields: Field[]; start?: string; currency: string }) {
  const h = useThingT(), [now, setNow] = useState(start), field = fields.find((each) => each.id === now)
  if (!fields.length) return null
  return (
    <div className="gt-lacking">
      {field ? <label><span>{field.name}</span><Write key={field.id} table={one.table} row={one.row} field={field} currency={currency} onDone={() => setNow(undefined)} /></label> : null}
      <p><span>{h.notYet}</span>{fields.filter((each) => each.id !== now).map((each) => <Button key={each.id} variant="outline" size="sm" onClick={() => setNow(each.id)}><Plus aria-hidden="true" />{each.name}</Button>)}</p>
    </div>
  )
}

export function whySays(h: ThingSaid, one: Pick<Guess, 'why' | 'from'>): string { const from = one.from ?? ''; return one.why === 'named' ? h.named : one.why === 'facts' ? h.facts : one.why === 'usual' ? `${h.usual} ${from}%.` : `${h[one.why]} ${from}.` }
function Guesses({ one, some }: { one: Thing; some: Guess[] }) {
  const box = useBox(), h = useThingT(), house = useHouse(), { toast } = useToast(), take = (list: Guess[]) => { const now = box.one('row', one.id); if (!now || now.bin) return; const free = list.filter(g => now.values[g.field] == null || now.values[g.field] === ''); if (!free.length) return; box.patch('row', one.id, { values: { ...now.values, ...Object.fromEntries(free.map((each) => [each.field, each.value])) }, at: Date.now(), by: box.me }); toast({ type: 'success', title: `${h.saved}: ${free.map((each) => each.name).join(', ')}`, action: { label: h.undo, onClick: () => { box.undo() } } }) }
  return (
    <Piece title={h.guessLine} n={some.length} aside={some.length > 1 ? <button type="button" onClick={() => take(some)}>{h.takeAll}</button> : undefined}>
      <ul className="gt-guesses">{some.map((each) => <li key={each.field}><Sparkles aria-hidden="true" /><div><b>{each.name}: {typeof each.value === 'number' && each.need === 'price' ? minor(centsIn(each.value, one.currency), one.currency, one.currency === house.currency, true) : each.says}</b><small>{whySays(h, each)}</small></div><Button variant="outline" size="sm" onClick={() => take([each])}>{h.take}</Button></li>)}</ul>
    </Piece>
  )
}
