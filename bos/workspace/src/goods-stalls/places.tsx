// origin: a partner's screen, taken over as code and drawn in our own hand.
// Where each product stands, a column for each place: there, ready to be put there by a press, or what it lacks first. Ticked, many of them are put in a
// place or taken off it at once.
import { useMemo, useRef, useState } from 'react'
import { Check, Images, Store } from 'lucide-react'
import { Button, Field, Input, SearchInput, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { PickBar, PickOne, Sheet, Chips } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { Top, type Part } from '../base/list.tsx'
import type { Table } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { count, go } from '../base/words.ts'
import { many } from '../store/bits.tsx'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { says, shopTables, type Need, type Thing } from '../goods/list.ts'
import { Picture } from '../base/picture.tsx'
import { askPhotos, cellAt, keepPlace, placesOf, shows, stand, type Cell, type Place, type Show } from './places.ts'
import { usePlacesT, type PlaceSaid } from './places-words.ts'
import { useMayChange, useMayShape, useMore, useThings } from '../goods/use.ts'
import { useT } from '../goods/words.ts'
import './places.css'

export default function Places() {
  const box = useBox(), t = useT(), w = usePlacesT(), all = useThings(), tables = shopTables(box), may = useMayChange(), shape = useMayShape(), { toast } = useToast(), [words, setWords] = useState(''), [asked, setShow] = useState<Show>(), [at, setAt] = useState(''), [ticked, setTicked] = useState<ReadonlySet<string>>(new Set()), [asks, setAsks] = useState(false), [picked, setTo] = useState('')
  const places = useMemo(() => new Map(tables.map((one) => [one.id, placesOf(one, w.web)])), [tables, w]), heads = [...new Map([...places.values()].flat().map((one) => [one.id, one])).values()], cells = useMemo(() => new Map(all.map((one) => [one.id, places.get(one.table.id)!.map((place) => cellAt(one, place))])), [all, places])
  const kept = all.filter((one) => says(one, words)), first = useRef<Show>(undefined), show = asked ?? (first.current ??= all.some((one) => shows(cells.get(one.id)!, 'ready')) ? 'ready' : 'all'), some = kept.filter((one) => shows(cells.get(one.id)!, show, at)), more = useMore<HTMLParagraphElement>(some.length, `${words} ${show} ${at}`), chosen = some.filter((one) => ticked.has(one.id)), live = heads.filter((one) => one.on), to = at || picked || live[0]?.id || '', whole = all.filter((one) => { const own = cells.get(one.id)!.filter((cell) => cell.place.on); return own.length > 0 && own.every((cell) => cell.on) }).length, lift = all.filter((one) => shows(cells.get(one.id)!, 'ready')).length
  const put = (things: Thing[], place: Place, on: boolean) => { const n = stand(box, things, place, on, (one, field) => may(one.table, one.row, field)); if (n) toast({ type: 'success', title: fill(on ? w.done : w.took, { n: things.length === 1 ? things[0]!.name : count(n, t.products), p: place.name }), action: { label: w.undo, onClick: () => { box.undo() } } }) }
  const placeFor = (one: Thing, id: string) => places.get(one.table.id)!.find((place) => place.id === id), many_ = (id: string, on: boolean) => { for (const table of tables) { const place = places.get(table.id)!.find((one) => one.id === id); if (place) put(chosen.filter((one) => one.table.id === table.id), place, on) } setTicked(new Set()) }
  if (heads.length < 2) return <div className="ws-sheet gd-page"><Bar title={w.title} say={t.more} back={{ at: ['goods'], label: t.title }} /><Nothing scene="stock-room" title={w.noWhere} line={w.noWhereLine} /></div>
  return (
    <div className="ws-sheet gd-page gw-page">
      <Bar title={w.title} say={t.more} back={{ at: ['goods'], label: t.title }} more={[{ id: 'stalls', label: w.stalls, icon: <Store aria-hidden="true" />, onSelect: () => go('goods', 'stalls') }, tables.some(shape) && { id: 'asks', label: w.ask, icon: <Images aria-hidden="true" />, onSelect: () => setAsks(true) }]} />
      <Top figure={formatNumber(whole)} says={fill(w.says, { n: formatNumber(all.length) })} parts={([['whole', 'action', whole], ['ready', 'info', lift], ['lacks', 'warn', all.length - whole - lift]] as const).map(([id, tone, sum]): Part => ({ id, tone, sum, shown: formatNumber(sum), says: id === 'whole' ? w.everywhere : w[id], ...(id === 'whole' ? {} : { go: () => { setAt(''); setShow(id) } }) }))} />
      <div className="dk-tools gw-tools">
        <SearchInput label={t.find} placeholder={t.search} value={words} onValueChange={setWords} />
        {live.length > 1 ? <PickOne plain label={w.at} value={at} onChange={setAt} empty={w.any} options={live.map((one) => ({ value: one.id, label: one.name }))} /> : null}
        <Chips label={w.which} value={show} onValueChange={(next: string) => setShow(next as Show)} options={(['ready', 'care', 'lacks', 'all'] as const).filter((value) => value === 'all' || value === show || kept.some((one) => shows(cells.get(one.id)!, value, at))).map((value) => ({ value, label: w[value], ...(value === 'all' ? {} : { count: kept.filter((one) => shows(cells.get(one.id)!, value, at)).length }) }))} />
      </div>
      <PickBar count={chosen.length} onNone={() => setTicked(new Set())}>{live.length > 1 ? <PickOne plain label={w.at} value={to} onChange={setTo} options={live.map((one) => ({ value: one.id, label: one.name }))} /> : null}<Button size="sm" onClick={() => many_(to, true)}>{w.putMany}</Button><Button size="sm" variant="outline" onClick={() => many_(to, false)}>{w.takeMany}</Button></PickBar>
      {some.length ? <ul className="gw-board" style={{ '--gw-n': heads.length } as object}>
        <li className="gw-heads" aria-hidden="true"><span />{heads.map((one) => <span key={one.id}>{one.name}{one.on ? <b>{formatNumber(all.filter((each) => cells.get(each.id)!.some((cell) => cell.place.id === one.id && cell.on)).length)}</b> : null}</span>)}</li>
        {some.slice(0, more.to).map((one, n) => <li key={one.id}>
          <div className="gw-who"><input type="checkbox" aria-label={`${t.pick}: ${one.name}`} checked={ticked.has(one.id)} onChange={(event) => { const next = new Set(ticked); if (event.target.checked) next.add(one.id); else next.delete(one.id); setTicked(next) }} /><Picture src={one.pictures[0]} soon={n < 12} /><button type="button" onClick={() => go('goods', one.id)}><b>{one.name}</b><small>{one.code}</small></button></div>
          {heads.map((head) => { const place = placeFor(one, head.id), cell = place && cells.get(one.id)!.find((each) => each.place.id === head.id); return <div key={head.id} className="gw-cell"><i>{head.name}</i>{cell ? <At one={one} cell={cell} may={!!place.on && may(one.table, one.row, place.on)} w={w} onPut={(on) => put([one], place, on)} /> : null}</div> })}
        </li>)}
      </ul> : <Nothing scene="stock-room" title={w.none} line={show === 'care' || show === 'lacks' ? w.noneLine : undefined} />}
      {some.length > more.to ? <p className="gd-total" ref={more.end}>{fill(w.more, { n: formatNumber(some.length - more.to) })}</p> : null}
      <Sheet open={asks} onClose={() => setAsks(false)} title={w.ask} description={w.askLine} size="narrow"><div className="gw-asks">{tables.filter(shape).flatMap((table) => places.get(table.id)!.map((place) => <Asks key={`${table.id} ${place.id}`} table={table} place={place} w={w} />))}</div></Sheet>
    </div>
  )
}
const lackSays = (w: PlaceSaid, cell: Cell) => cell.lacks.map((one) => (one === 'photos' ? many(cell.short, w.photos) : w[one])).join(', '), FIRST: Partial<Record<string, Need>> = { price: 'price', photos: 'picture', words: 'words', name: 'name' }
function At({ one, cell, may, w, onPut }: { one: Thing; cell: Cell; may: boolean; w: PlaceSaid; onPut: (on: boolean) => void }) {
  if (!cell.place.on) return <span className="gw-quiet">{w.notKept}</span>
  const lacks = lackSays(w, cell), first = cell.lacks.map((each) => FIRST[each]).find(Boolean)
  if (cell.on) return <span className="gw-on" data-care={lacks ? '' : undefined}>{may ? <button type="button" title={w.take} aria-label={`${w.take}: ${one.name}, ${cell.place.name}`} onClick={() => onPut(false)}><Check aria-hidden="true" />{w.there}</button> : <b><Check aria-hidden="true" />{w.there}</b>}{lacks ? <small>{lacks}</small> : null}</span>
  if (cell.can) return may ? <Button size="sm" variant="outline" aria-label={`${w.put}: ${one.name}, ${cell.place.name}`} onClick={() => onPut(true)}>{w.put}</Button> : <span className="gw-quiet">{w.off}</span>
  return <button type="button" className="gw-lacks" onClick={() => (first ? go('goods', one.id, first) : go('goods', one.id))}>{lacks}</button>
}
function Asks({ table, place, w }: { table: Table; place: Place; w: PlaceSaid }) {
  const box = useBox(), [typed, setTyped] = useState(String(place.photos)), n = Number(typed), good = Number.isInteger(n) && n >= 1 && n <= 20
  return <section><h3>{place.name}</h3>{place.on ? <Field label={w.least} {...(good ? {} : { error: w.from })}>{(own) => <Input {...own} inputMode="numeric" value={typed} onChange={(event) => { setTyped(event.target.value); if (/^\d+$/.test(event.target.value)) askPhotos(box, table, place.id, Number(event.target.value)) }} />}</Field> : <><p>{w.keepLine}</p><Button variant="outline" onClick={() => keepPlace(box, table, place.id, `${place.name}: ${w.there.toLowerCase()}`)}>{w.keep}</Button></>}</section>
}
