// origin: siso build. What moves a shelf: which number it is, where its line stands, and which tables take from it or add to it.
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import { newId, type Field, type FieldType, type Move, type Stock, type Table } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { letGo, linksTo, mind, movesFor, onceIs } from './shelf.ts'
import { useStockWords } from './stock-words.ts'
import './stock.css'
import { Select } from '@siso-blocks/bos/ui'

const PARTS: [keyof Stock & ('low' | 'full' | 'pack' | 'unit' | 'place' | 'from' | 'until'), 'at' | 'full' | 'pack' | 'howUnit' | 'where_' | 'from' | 'good', FieldType[]][] = [['low', 'at', ['number', 'sum']], ['full', 'full', ['number', 'sum']], ['pack', 'pack', ['number']], ['unit', 'howUnit', ['choice', 'text']], ['place', 'where_', ['choice', 'text', 'link']], ['from', 'from', ['link', 'text', 'choice']], ['until', 'good', ['date', 'sum']]]
export default function WhatMoves({ table, onStop }: { table: Table; onStop: () => void }) {
  const box = useBox(), t = useStockWords(), stock = table.stock, tables = linksTo(box, table); useAll('table')
  if (!stock) return null
  const set = (part: Partial<Stock>) => box.patch('table', table.id, { stock: { ...stock, ...part } }), of = (types: FieldType[]) => table.fields.slice(1).filter((one) => types.includes(one.type) && one.id !== stock.field)
  const change = (move: Move, part: Partial<Move>) => set({ moves: stock.moves.map((one) => (one.id === move.id ? { ...one, ...part } : one)) })
  return (
    <div className="ws-stock-up">
      <Row label={t.number}><Choose label={t.number} value={stock.field} from={table.fields.slice(1).filter((one) => one.type === 'number')} onPick={(field) => { if (!field || field === stock.field) return; box.together(() => { letGo(box, table); mind(box, box.one('table', table.id)!, { ...stock, field, ...(stock.low === field ? { low: undefined } : {}) }) }) }} /></Row>
      {PARTS.map(([part, label, types]) => { const from = of(types); return from.length ? <Row key={part} label={t[label]}><Choose label={t[label]} value={stock[part]} none={t.no} from={from} onPick={(id) => set({ [part]: id })} /></Row> : null })}
      {tables.length ? tables.map((there) => { const move = stock.moves.find((one) => one.table === there.id), when = move?.when && there.fields.find((one) => one.id === move.when!.field), states = there.fields.filter((one) => one.type === 'choice' || one.type === 'check'), days = there.fields.filter((one) => one.type === 'date'); return (
        <section key={there.id}>
          <header><Glyph icon={there.icon} size={16} /><b>{there.name}</b><div role="radiogroup" aria-label={there.name}>
            <button type="button" role="radio" aria-checked={!move} onClick={() => { if (move) set({ moves: stock.moves.filter((one) => one !== move) }) }}>{t.nothing_}</button>
            {([false, true] as const).map((up) => <button key={String(up)} type="button" role="radio" aria-checked={!!move && !!move.up === up} aria-label={up ? t.in : t.out} title={up ? t.in : t.out} onClick={() => { if (move) change(move, { up: up || undefined }); else set({ moves: [...stock.moves, { ...(movesFor(box, table).find((one) => one.table === there.id) ?? { id: newId(), table: there.id, link: there.fields.find((one) => one.type === 'link' && one.to === table.id)!.id }), up: up || undefined }] }) }}>{up ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}</button>)}
          </div></header>
          {move ? <div>
            <Choose label={t.howMany} value={move.count} none={t.each} from={there.fields.filter((one) => one.type === 'number' || one.type === 'sum')} onPick={(count) => change(move, { count })} />
            <Select aria-label={t.when} value={when ? (when.type === 'check' ? when.id : `${when.id} ${move.when!.any[0]}`) : ''} onChange={(event) => { const [field, id] = event.target.value.split(' '), one = there.fields.find((each) => each.id === field); change(move, { when: one ? onceIs(one, id) : undefined }) }}><option value="">{t.any}</option>{states.flatMap((one) => (one.type === 'check' ? [<option key={one.id} value={one.id}>{t.when} {one.name}</option>] : (one.options ?? []).map((choice) => <option key={choice.id} value={`${one.id} ${choice.id}`}>{t.when} {choice.label}</option>)))}</Select>
            {days.length && !(when && when.type === 'check') ? <Choose label={t.day} value={move.day} none={`${t.day}: ${t.no.toLowerCase()}`} from={days} onPick={(day) => change(move, { day })} /> : null}
          </div> : null}
        </section>) }) : <p>{t.noLinks}</p>}
      <footer><button type="button" className="ws-quiet" onClick={() => { letGo(box, table); onStop() }}>{t.stop}</button></footer>
    </div>
  )
}
const Row = ({ label, children }: { label: string; children: ReactNode }) => <label className="ws-stock-row"><span>{label}</span>{children}</label>
const Choose = ({ label, value, none, from, onPick }: { label: string; value?: string; none?: string; from: Field[]; onPick: (id: string | undefined) => void }) => <Select aria-label={label} value={value ?? ''} onChange={(event) => onPick(event.target.value || undefined)}>{none === undefined ? null : <option value="">{none}</option>}{from.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select>
