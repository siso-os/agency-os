// origin: siso build. On a product's own page: what it is made of, what that costs, and what it goes into itself.
import { useContext, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { rowName } from '../base/links.ts'
import type { MakePart, Row } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { Keep, Says } from '../base/says.tsx'
import { TypedNumber, exact } from '../base/type-over.tsx'
import { go, to } from '../base/words.ts'
import type { Thing } from '../goods/list.ts'
import { EveryModule } from '../modules.tsx'
import { minor } from '../money/sums.ts'
import { isOn, turned } from '../own/block.ts'
import { Piece } from '../store/life.tsx'
import { Parts, listed, placeOf } from './bits.tsx'
import { marginOf, unitCostOf } from './cost.ts'
import { maySeeCost } from './hand.ts'
import { needQty, setFree, setMake, whereUsed } from './recipe.ts'
import { useMakeT } from './words.ts'

export function OnThing({ one, may }: { one: Thing; may: boolean }) {
  const box = useBox(), house = useHouse(), t = useMakeT(), { toast } = useToast(), every = useContext(EveryModule), rows = useAll('row'), tables = useAll('table'), [adding, setAdding] = useState(false)
  useAll('batch'); useAll('trip'); useAll('order')
  const now = box.one('row', one.id) ?? one.row, make = now.make?.parts.length ? now.make : undefined, into = whereUsed(box, one.id), costs = maySeeCost(box, now), cents = (sum: number) => minor(sum, one.currency, one.currency === house.currency, true)
  const save = (next: Row['make']) => { const stop = setMake(box, one.id, next); if (stop) toast({ type: 'error', title: t.loop }); return !stop }
  const change = (row: string, part: Partial<MakePart>) => { if (make) save({ ...make, parts: make.parts.map((each) => (each.row === row ? { ...each, ...part } : each)) }) }
  const clear = () => { if (save(undefined)) { setAdding(false); toast({ title: t.cleared, action: { label: t.undo, onClick: () => { box.undo() } } }) } }
  const without = (row: string) => { const parts = make!.parts.filter((each) => each.row !== row); if (parts.length) save({ ...make!, parts }); else clear() }
  // Whoever says that a thing is made here wants the page where it is made; a set needs none.
  const works = isOn(house, 'making'), owner = box.one('person', box.me)?.access === 'owner'
  const asA = (how: 'set' | 'made') => box.together(() => { if (save({ ...make!, as: how }) && how === 'made' && !works && owner) box.patch('house', 'house', { places: turned(every, house, 'making', true) }) })
  const add = (row: string) => { if (save({ as: works ? 'made' : 'set', ...make, parts: [...(make?.parts ?? []), { row, n: 1 }] })) setAdding(false) }
  const usedIn = into.length ? <p className="mk-into"><span>{t.usedIn}</span>{into.map((each) => <a key={each.id} href={to(...placeOf(box, each.id))}>{rowName(box, each.id)}</a>)}</p> : null
  if (!make && !adding) return <Piece title={t.madeOf} aside={may ? <button type="button" onClick={() => setAdding(true)}>{t.addParts}</button> : undefined}><p className="mk-note">{t.notMade}</p>{usedIn}</Piece>
  // Anything that lies on a shelf or is sold can go into it, but never the thing itself.
  const lies = new Set(tables.filter((table) => table.sell || table.stock).map((table) => table.id)), there = new Set(make?.parts.map((each) => each.row))
  const could = adding || may ? rows.filter((row) => !row.bin && row.id !== one.id && lies.has(row.table) && !there.has(row.id)).map((row) => ({ id: row.id, label: rowName(box, row.id) })).sort((a, z) => a.label.localeCompare(z.label)) : []
  const sum = costs && make ? marginOf(box, now) : undefined, free = make?.as === 'set' ? setFree(box, now) : undefined
  return (
    <Piece title={t.madeOf} aside={may && make ? <button type="button" onClick={clear}>{t.clear}</button> : undefined}>
      {make ? <Says small>{t.one1} {one.name} {t.one2}{' '}
        {may ? <Fill label={t.how} said={make.as === 'set' ? t.isSet : t.isAhead} items={[{ id: 'made', label: t.isAhead }, { id: 'set', label: t.isSet }]} chosen={[make.as]} onPick={(how) => asA(how as 'set' | 'made')} /> : make.as === 'set' ? t.isSet : t.isAhead}
        {make.as === 'made' && (may || make.minutes) ? <> {t.takes} <Keep>{may ? <TypedNumber label={t.takes} value={make.minutes} holder={t.takesNo} whole onSave={(minutes) => { const { minutes: _was, ...rest } = make; save(minutes > 0 ? { ...rest, minutes } : rest) }} /> : exact(make.minutes!)} {t.minutes}.</Keep></> : '.'}</Says> : null}
      {make ? <Parts label={t.madeOf} lines={make.parts.map((part) => {
        const name = rowName(box, part.row), row = box.one('row', part.row), each = costs && row ? unitCostOf(box, row) : undefined
        return { row: part.row, n: may ? <TypedNumber label={fill(t.qty, { name })} value={part.n} least={0.001} onSave={(n) => change(part.row, { n })} /> : exact(part.n),
          end: <>{may ? <span className="mk-waste" data-none={part.loss ? undefined : ''}><TypedNumber label={fill(t.wasteOf, { name })} value={part.loss ?? 0} most={99} onSave={(loss) => save({ ...make, parts: make.parts.map(({ loss: was, ...kept }) => (kept.row !== part.row ? (was ? { ...kept, loss: was } : kept) : loss > 0 ? { ...kept, loss } : kept)) })} />{t.wasteWord}</span> : part.loss ? <span>{fill(t.waste, { n: exact(part.loss) })}</span> : null}{each ? <span className="mk-cost">{each.known ? cents(Math.round(each.total * needQty(part.n, part.loss))) : t.noCost}</span> : null}{may ? <button type="button" className="ws-tool" aria-label={fill(t.drop, { name })} title={fill(t.drop, { name })} onClick={() => without(part.row)}><X aria-hidden="true" /></button> : null}</> }
      })} /> : null}
      {may ? <p className="mk-add"><Fill label={t.pickPart} said={<><Plus aria-hidden="true" />{t.addPart}</>} items={could} chosen={[]} onPick={add} />{make?.as === 'made' ? <button type="button" className="ws-quiet" onClick={() => go('making', 'new', one.id)}>{t.makeSome}</button> : null}</p> : null}
      {make?.as === 'set' && !free ? <p className="mk-note">{free === undefined ? t.setFree : t.setNone}</p> : null}
      {sum && !sum.known ? <p className="mk-note">{t.noCost}. {fill(t.noCostOf, { list: listed(sum.missing.map((id) => rowName(box, id)), t.and) })}.</p>
        : sum?.cost !== undefined ? <p className="mk-says" data-bad={sum.underwater || undefined}>{fill(sum.left === undefined ? t.sumsNoPrice : sum.underwater ? t.loses : sum.labour ? t.sumsWork : t.sums, { cost: cents(sum.cost), work: cents(sum.labour ?? 0), price: cents(sum.price ?? 0), left: cents(Math.abs(sum.left ?? 0)) })}{sum.net !== sum.price ? ` ${t.noTax}` : ''}</p> : null}
      {usedIn}
    </Piece>
  )
}
