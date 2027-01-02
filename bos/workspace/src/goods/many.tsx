// origin: a partner's screen, taken over as code and set on the box.
// Many products filled in at once: a line for each, a column for each thing there is to know. A cell says what the product holds, or what it most
// likely is and where that was read, with the two answers beside it. Ticked products take a whole column, or all of it, in one go. Cells copied out
// of a spreadsheet are pasted where somebody stands.
import { useState, type ClipboardEvent } from 'react'
import { X } from 'lucide-react'
import { Button, SearchInput, SearchSelect, Select, StateNotice, Textarea, useToast } from '@siso-blocks/bos/ui'
import { Chips, ConfirmDialog, FilterMenu, PhoneCardList, PickBar, PickOne, Sheet, usePhone } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import type { Field } from '../base/model.ts'
import { count, go, to } from '../base/words.ts'
import { say } from '../fields/values.ts'
import { Bar } from '../base/page-bar.tsx'
import { columnsOf, heapsOf, picked, shopTables, says, sift, type Need, type Thing } from './list.ts'
import { Chosen, Filters } from './tools.tsx'
import { cellOf, cellsOf, emptyIn, fillFields, fillIn, fullness, keyOf, layOn, takeAll, type Edit, type Filled } from './many.ts'
import { useOfferT } from './offer-words.ts'
import { useManyT, type ManySaid } from './many-words.ts'
import { Picture } from '../base/picture.tsx'
import { guessesFor, type Guess } from './suggest.ts'
import { plainCodeOf } from './table.tsx'
import { setLeft, useGoodsUrlFilters, useKeep, useLeft, useMayChange, useThings, useWindow } from './use.ts'
import { useT } from './words.ts'
import './many.css'

type Done = Filled & { title: string; edits?: Edit[] }
const NEEDS: Need[] = ['price', 'group', 'brand', 'code', 'words']
export default function FillMany() {
  const box = useBox(), o = useOfferT(), m = useManyT(), t = useT(), phone = usePhone(), house = useHouse(), may = useMayChange(), { toast } = useToast(), all = useThings(), tables = shopTables(box), [dropped, setDropped] = useKeep<string[]>('dropped'), rights = useGoodsUrlFilters(), leftState = useLeft()
  const [words, setWords] = useState(''), [group, setGroup] = useState(''), [brand, setBrand] = useState(''), [lack, setLack] = useState(''), [only, setOnly] = useState<string[]>([]), [table, setTable] = useState(''), [ticked, setTicked] = useState<ReadonlySet<string>>(new Set()), [at, setAt] = useState<{ id: string; field: string }>(), [open, setOpen] = useState<'paste' | 'reject' | 'filter'>(), [done, setDone] = useState<Done>()
  const now = tables.find((one) => one.id === table) ?? tables[0], mine = all.filter((one) => one.table.id === now?.id), fromList = sift(mine, leftState.view, leftState.words, leftState.picks, rights), gone = new Set(dropped), guesses = new Map(fromList.map((one) => [one.id, guessesFor(all, one).filter((each) => !gone.has(keyOf(one.id, each)) && may(one.table, one.row, each.field))]))
  const kept = fromList.filter((one) => says(one, words) && (!group || one.group === group) && (!brand || one.brand === brand) && (!lack || one.missing.includes(lack as Need))), things = kept.filter((one) => (!only.includes('guessed') || guesses.get(one.id)!.length > 0) && (!only.includes('lacks') || one.missing.length > 0))
  const fields = now ? fillFields(now) : [], open1 = things[0] ?? mine[0], own = fields.filter((field) => open1 && may(open1.table, open1.row, field.id)), chosen = things.filter((one) => ticked.has(one.id)), undo = { label: m.undo, onClick: () => { box.undo() } }
  const clear = () => { setWords(''); setGroup(''); setBrand(''); setLack(''); setOnly([]); setLeft({ words: '', view: 'all', picks: {} }) }, told = (what: Filled) => `${count(what.cells, m.cells)} ${m.filled}, ${count(what.rows, m.products)}`
  const take = (some: Thing[], field?: string) => { const what = takeAll(box, some.flatMap((one) => guesses.get(one.id)!.filter((each) => !field || each.field === field).map((guess) => ({ id: one.id, guess })))); if (what.cells) toast({ type: 'success', title: told(what), action: undo }) }
  const drop = (some: { id: string; guess: Guess }[]) => setDropped([...(dropped ?? []), ...some.map((one) => keyOf(one.id, one.guess))].slice(-2000))
  const fill = (edits: Edit[], over = false) => { const what = fillIn(box, edits, house.currency, over, may); setDone({ ...what, title: what.cells ? told(what) : m.unfilled, edits }) }
  const pasteAt = (event: ClipboardEvent<HTMLDivElement>) => {
    const text = event.clipboardData.getData('text'); if (!at || !/[\t\n]/.test(text.replace(/\n$/, ''))) return
    event.preventDefault(); const { edits } = layOn(cellsOf(text), things.map((one) => one.id), own.map((one) => one.id), Math.max(0, things.findIndex((one) => one.id === at.id)), Math.max(0, own.findIndex((one) => one.id === at.field))); if (edits.length) fill(edits)
  }
  const percent = fullness(mine), start = Math.max(0, things.findIndex((one) => ticked.has(one.id)))
  return (
    <div className="ws-sheet gd-page gm-page">
      <Bar title={m.title} say={t.more} back={{ at: ['goods'], label: t.title }} more={[{id:'runs',label:t.runs,onSelect:()=>go('goods','runs')},phone && { id: 'paste', label: m.paste, onSelect: () => setOpen('paste') }]}>{phone ? null : <Button variant="outline" disabled={!things.length} onClick={() => setOpen('paste')}>{m.paste}</Button>}</Bar>
      <div className="dk-tools gm-tools">
        {now?.sell?.facts?.length || now?.sell?.specs ? <Button variant="outline" onClick={()=>go('goods','review')}>{o.review}</Button> : null}
        <SearchInput className="gm-search" label={t.find} placeholder={t.search} value={words} onValueChange={setWords} />
        <PickOne className="gm-group" label={t.group} value={group} onChange={setGroup} empty={m.group} options={heapsOf(mine, 'group').map((one) => ({ value: one.name, label: one.name }))} />
        <FilterMenu label={t.filter} count={[brand, lack, table].filter(Boolean).length + picked(leftState.picks)} onClear={clear}>
          <div className="gm-menu">
            <Button variant="outline" size="sm" onClick={() => setOpen('filter')}>{t.filters}</Button>
            {tables.length > 1 ? <div><span>{m.table}</span><PickOne label={m.table} plain value={now!.id} onChange={(next) => { setTable(next); setTicked(new Set()); setGroup(''); setBrand('') }} options={tables.map((one) => ({ value: one.id, label: one.name }))} /></div> : null}
            <div><span>{t.brand}</span><PickOne label={t.brand} value={brand} onChange={setBrand} empty={t.every} options={heapsOf(mine, 'brand').map((one) => ({ value: one.name, label: one.name }))} /></div>
            <div><span>{m.lacksOne}</span><PickOne label={m.lacksOne} plain value={lack} onChange={setLack} empty={t.every} options={NEEDS.map((one) => ({ value: one, label: t[one] }))} /></div>
          </div>
        </FilterMenu>
        <Chips multi label={m.only} value={only} onValueChange={(next) => setOnly(next)} options={[{ value: 'guessed', label: m.guessed, count: kept.filter((one) => guesses.get(one.id)!.length > 0).length }, { value: 'lacks', label: m.lacks, count: kept.filter((one) => one.missing.length > 0).length }]} />
        <span className="dk-tools-gap" />
        {ticked.size ? null : <span className="gm-far"><i aria-hidden="true"><i style={{ transform: `scaleX(${percent / 100})` }} /></i>{percent}% {m.full}</span>}
        <PickBar count={chosen.length} onNone={() => setTicked(new Set())} className="gm-picked"><Button variant="outline" onClick={() => setOpen('reject')} disabled={!chosen.some((one) => guesses.get(one.id)!.length)}>{m.reject}</Button><Button onClick={() => take(chosen)} disabled={!chosen.some((one) => guesses.get(one.id)!.length)}>{m.takeRight}</Button></PickBar>
      </div>
      <Chosen all={mine} />
      {done ? <Result key={`${done.title} ${done.kept.length}`} done={done} fields={fields} all={mine} m={m} onOver={(edits) => fill(edits, true)} onClose={() => setDone(undefined)} /> : null}
      {things.length ? (
        <PhoneCardList<Thing>
          items={things}
          label={m.grid}
          pageSize={20}
          table={<div className="gm-around" onPaste={pasteAt}><Grid things={things} fields={fields} guesses={guesses} ticked={ticked} onTick={setTicked} m={m} mark={`${words} ${group} ${brand} ${lack} ${only.join()} ${now?.id}`} onColumn={(field) => take(chosen, field)} onTake={(one, guess) => takeAll(box, [{ id: one.id, guess }])} onDrop={(one, guess) => drop([{ id: one.id, guess }])} onAt={(id, field) => setAt({ id, field })} /></div>}
          renderCard={(one, { eager }) => {
            const on = ticked.has(one.id)
            const toggleOne = (checked: boolean) => { const next = new Set(ticked); if (checked) next.add(one.id); else next.delete(one.id); setTicked(next) }
            return {
              key: one.id,
              selected: on,
              lead: <label className="gm-tick"><input type="checkbox" checked={on} aria-label={one.name} onChange={(event) => toggleOne(event.target.checked)} /></label>,
              media: <Picture src={one.pictures[0]} small soon={eager} className="gd-pic-row" />,
              title: <a href={to('goods', one.id)}>{one.name}</a>,
              subtitle: <><span translate="no" className="notranslate">{plainCodeOf(one)}</span>{one.missing.length ? <>{plainCodeOf(one) ? ' · ' : ''}<b>{m.missing} {one.missing.length}</b></> : null}</>,
              fields: fields.map((field) => ({
                id: field.id,
                label: field.name,
                value: <Cell one={one} field={field} guess={guesses.get(one.id)!.find((each) => each.field === field.id)} m={m} onTake={(item, guess) => takeAll(box, [{ id: item.id, guess }])} onDrop={(item, guess) => drop([{ id: item.id, guess }])} onAt={(id, f) => setAt({ id, field: f })} />,
              })),
            }
          }}
        />
      )
        : <StateNotice kind={mine.length ? 'no-results' : 'empty'} title={mine.length ? m.none : t.none} action={mine.length ? <Button variant="outline" onClick={clear}>{m.clear}</Button> : undefined} />}
      <p className="gd-total">{count(things.length, t.products)}</p>
      <Filters open={open === 'filter'} onClose={() => setOpen(undefined)} all={mine} shown={things.length} columns={columnsOf(tables, (each) => t[each as 'name'])} />
      {open === 'paste' ? <Paste fields={own} things={things} start={start} from={at?.field} m={m} onClose={() => setOpen(undefined)} onFill={(edits) => { setOpen(undefined); fill(edits) }} /> : null}
      <ConfirmDialog open={open === 'reject'} onOpenChange={(next) => { if (!next) setOpen(undefined) }} title={m.rejectTitle} description={m.rejectWhy} confirmLabel={m.rejectGo} cancelLabel={m.cancel} onConfirm={() => { drop(chosen.flatMap((one) => guesses.get(one.id)!.map((guess) => ({ id: one.id, guess })))); setOpen(undefined) }} />
    </div>
  )
}

// ---- the grid: every line has one height, and only the lines in sight are drawn

function Grid({ things, fields, guesses, ticked, onTick, m, mark, onColumn, ...on }: { things: Thing[]; fields: Field[]; guesses: Map<string, Guess[]>; ticked: ReadonlySet<string>; onTick: (next: Set<string>) => void; m: ManySaid; mark: string; onColumn: (field: string) => void } & CellOn) {
  const phone = usePhone(), high = phone ? 92 : 72, { at, from, to: until, onScroll } = useWindow(things.length, high, mark), every = things.every((one) => ticked.has(one.id)), wide = (field: Field) => (field.type === 'long' || things.some((one) => guesses.get(one.id)!.some((each) => each.field === field.id)) ? 'wide' : 'narrow'), widths = fields.map(wide)
  const turn = (ids: string[], tick: boolean) => { const next = new Set(ticked); for (const id of ids) if (tick) next.add(id); else next.delete(id); onTick(next) }
  return (
    <div ref={at} className="gm-frame" role="region" aria-label={m.grid} tabIndex={0} onScroll={onScroll}>
      <table className="gm-table">
        <thead><tr>
          <th scope="col"><label className="gm-all"><span className="gm-tick"><input type="checkbox" checked={every} onChange={(event) => turn(things.map((one) => one.id), event.target.checked)} /></span>{m.product}</label></th>
          {fields.map((field, n) => <th key={field.id} scope="col" data-wide={widths[n]}><span><span>{field.name}</span>{things.some((one) => ticked.has(one.id) && guesses.get(one.id)!.some((each) => each.field === field.id)) ? <Button size="sm" variant="outline" className="gm-small" title={m.columnTip} onClick={() => onColumn(field.id)}>{m.column}</Button> : null}</span></th>)}
        </tr></thead>
        <tbody>
          {from > 0 ? <tr aria-hidden="true" style={{ height: from * high }}><td colSpan={fields.length + 1} /></tr> : null}
          {things.slice(from, until).map((one) => (
            <tr key={one.id} style={{ height: high }} data-on={ticked.has(one.id) || undefined}>
              <td><div className="gm-who"><label className="gm-tick"><input type="checkbox" checked={ticked.has(one.id)} aria-label={one.name} onChange={(event) => turn([one.id], event.target.checked)} /></label><Picture src={one.pictures[0]} className="gd-pic-row" /><div><a href={to('goods', one.id)} title={one.name}>{one.name}</a><small><span translate="no" className="notranslate">{plainCodeOf(one)}</span>{one.missing.length ? <>{plainCodeOf(one) ? ' · ' : ''}<b>{m.missing} {one.missing.length}</b></> : null}</small></div></div></td>
              {fields.map((field, n) => <td key={field.id} data-wide={widths[n]}><Cell one={one} field={field} guess={guesses.get(one.id)!.find((each) => each.field === field.id)} m={m} {...on} /></td>)}
            </tr>
          ))}
          {until < things.length ? <tr aria-hidden="true" style={{ height: (things.length - until) * high }}><td colSpan={fields.length + 1} /></tr> : null}
        </tbody>
      </table>
    </div>
  )
}
interface CellOn { onTake: (one: Thing, guess: Guess) => void; onDrop: (one: Thing, guess: Guess) => void; /** Where somebody stands: a paste starts there. */ onAt: (id: string, field: string) => void }
function Cell({ one, field, guess, m, onTake, onDrop, onAt }: { one: Thing; field: Field; guess?: Guess; m: ManySaid } & CellOn) {
  const box = useBox(), house = useHouse(), may = useMayChange()(one.table, one.row, field.id), [typed, setTyped] = useState<string>(), [wrong, setWrong] = useState(false), blank = emptyIn(one.row, field.id), value = one.row.values[field.id], needed = NEEDS.some((need) => one.missing.includes(need) && one.table.sell![need as 'group'] === field.id)
  const shut = () => { setTyped(undefined); setWrong(false) }, write = (next: unknown) => { if (next === null) return setWrong(true); if (next !== value) box.patch('row', one.id, { values: { ...box.one('row', one.id)!.values, [field.id]: next }, at: Date.now(), by: box.me }); shut() }
  if (typed !== undefined) return (
    <div className="gm-cell">
      <form onSubmit={(event) => { event.preventDefault(); write(cellOf(field, typed, one.currency || house.currency)) }} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); shut() } }}>
        {field.type === 'choice' ? ((field.options?.length ?? 0) > 6
          ? <SearchSelect label={`${m.edit}: ${field.name}`} hideLabel placeholder={m.pick} options={[{ value: '', label: m.pick }, ...(field.options ?? []).map((each) => ({ value: each.id, label: each.label }))]} value={typed || null} onValueChange={(v) => write(v || undefined)} />
          : <Select autoFocus className="gm-box" aria-label={`${m.edit}: ${field.name}`} value={typed} onFocus={() => onAt(one.id, field.id)} onChange={(event) => write(event.target.value || undefined)}><option value="">{m.pick}</option>{field.options?.map((each) => <option key={each.id} value={each.id}>{each.label}</option>)}</Select>)
          : <input autoFocus className="gm-box" aria-label={`${m.edit}: ${field.name}`} aria-invalid={wrong || undefined} inputMode={['number', 'money', 'percent'].includes(field.type) ? 'decimal' : undefined} value={typed} onFocus={() => onAt(one.id, field.id)} onChange={(event) => { setTyped(event.target.value); setWrong(false) }} />}
        <Button type="submit" size="sm" className="gm-save">{m.save}</Button>
      </form>
      {wrong ? <p role="alert">{m.wrong}</p> : null}
    </div>
  )
  const shows = blank ? '' : say(box, one.table, one.row, field), offers = guess ? (guess.need === 'price' ? say(box, one.table, { ...one.row, values: { ...one.row.values, [field.id]: guess.value } }, field) : guess.says) : ''
  return (
    <div className="gm-cell">
      <button type="button" className="gm-value" disabled={!may} title={may ? shows || offers || undefined : m.viewOnly} aria-label={may ? `${m.edit}: ${field.name}, ${one.name}` : undefined} onClick={() => { setTyped(field.type === 'choice' ? String(value ?? '') : blank ? (guess ? String(guess.value) : '') : String(value)); onAt(one.id, field.id) }}>
        {blank ? guess ? <span data-new="">{offers}</span> : <span data-blank="" data-needed={needed || undefined}>{needed ? m.needed : m.empty}</span> : <span>{shows}</span>}
      </button>
      {guess ? <div><p title={guess.from}>{m[guess.why]}{guess.from && guess.why !== 'family' ? ` ${guess.from}${guess.why === 'usual' ? '%' : ''}` : ''}</p><Button size="icon-sm" variant="ghost" className="gm-small" aria-label={`${m.drop}: ${offers}`} title={m.drop} onClick={() => onDrop(one, guess)}><X aria-hidden="true" /></Button><Button size="sm" variant="outline" className="gm-small" aria-label={`${m.take}: ${offers}`} onClick={() => onTake(one, guess)}>{m.take}</Button></div> : null}
    </div>
  )
}

// ---- out of a spreadsheet

function Paste({ fields, things, start, from, m, onFill, onClose }: { fields: Field[]; things: Thing[]; start: number; from?: string; m: ManySaid; onFill: (edits: Edit[]) => void; onClose: () => void }) {
  const [text, setText] = useState(''), [into, setInto] = useState(fields.find((one) => one.id === from)?.id ?? fields[0]?.id ?? ''), cells = cellsOf(text), { edits, lost, rows } = layOn(cells, things.map((one) => one.id), fields.map((one) => one.id), start, Math.max(0, fields.findIndex((one) => one.id === into))), first = things[start]
  return (
    <Sheet open onClose={onClose} title={m.paste} footer={fields.length ? <><Button variant="outline" onClick={onClose}>{m.cancel}</Button><Button disabled={!edits.length} onClick={() => onFill(edits)}>{edits.length ? `${m.go} ${count(rows, m.products)}` : m.nothing}</Button></> : undefined}>
      {fields.length ? <div className="gm-paste">
        <label><span>{m.text}</span><Textarea rows={8} value={text} data-autofocus="" onChange={(event) => setText(event.target.value)} /></label>
        <div><span>{m.from}</span><PickOne label={m.from} plain value={into} onChange={setInto} options={fields.map((one) => ({ value: one.id, label: one.name }))} /></div>
        {first ? <p>{m.row} {first.name}{plainCodeOf(first) ? <> · <span translate="no" className="notranslate">{plainCodeOf(first)}</span></> : ''}</p> : null}
        {text.trim() ? <p role="status"><b>{count(rows, m.products)}, {count(edits.length, m.cells)}</b>{lost ? <span> · {count(lost, m.lost)}</span> : null}</p> : null}
      </div> : <p className="gd-quiet">{m.noColumns}</p>}
    </Sheet>
  )
}
/** What was written, and what was left alone and why. Where something stood already both are shown, and a tick replaces it. */
function Result({ done, fields, all, m, onOver, onClose }: { done: Done; fields: Field[]; all: Thing[]; m: ManySaid; onOver: (edits: Edit[]) => void; onClose: () => void }) {
  const [open, setOpen] = useState(false), [over, setOver] = useState<ReadonlySet<string>>(new Set()), key = (one: Edit) => `${one.id} ${one.field}`
  return (
    <section className="gm-result" role="status" aria-label={m.result}>
      <div><p>{done.title}{done.kept.length ? <span> {count(done.kept.length, m.kept)}</span> : null}</p>{open && over.size ? <Button size="sm" onClick={() => onOver(done.kept.filter((one) => over.has(key(one))))}>{m.replaceGo} {over.size}</Button> : null}{done.kept.length ? <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? m.hide : m.show}</Button> : null}<Button size="icon-sm" variant="ghost" aria-label={m.dismiss} title={m.dismiss} onClick={onClose}><X aria-hidden="true" /></Button></div>
      {open ? <ul>{done.kept.map((one) => <li key={key(one)}><b>{all.find((each) => each.id === one.id)?.name} · {fields.find((each) => each.id === one.field)?.name}</b>{one.now === undefined ? <span>{one.typed}</span> : <span>{one.now} → {one.typed}</span>}<small>{one.why === 'there' ? m.there : one.why === 'wrong' ? m.wrong : m.gone}</small>{one.why === 'there' ? <label><input type="checkbox" checked={over.has(key(one))} onChange={(event) => { const next = new Set(over); if (event.target.checked) next.add(key(one)); else next.delete(key(one)); setOver(next) }} />{m.replace}</label> : null}</li>)}</ul> : null}
    </section>
  )
}
