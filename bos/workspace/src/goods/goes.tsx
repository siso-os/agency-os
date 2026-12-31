// origin: a partner's screen, taken over as code and drawn in our own hand.
// What goes with a product: what somebody here said, then what people took along most often. The till offers the same, in the same order.
import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { SearchPick, best, type PickAnswer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { go } from '../base/words.ts'
import { Piece } from '../store/life.tsx'
import { fill } from '../store/words.ts'
import { boughtWith, ruleOf } from '../till/along.ts'
import { useGoesT } from './goes-words.ts'
import type { Thing } from './list.ts'
import { Picture } from '../base/picture.tsx'
import './goes.css'

const FEW = 4, MOST = 12
export function Goes({ one, all, may }: { one: Thing; all: Thing[]; may: boolean }) {
  const box = useBox(), t = useGoesT(), house = useHouse(), orders = useAll('order'), [adds, setAdds] = useState(false), byId = useMemo(() => new Map(all.map((each) => [each.id, each])), [all]), ids = one.row.goes ?? [], said = ids.flatMap((id) => byId.get(id) ?? [])
  const often = useMemo(() => boughtWith(orders, new Set([one.id]), ruleOf(house)), [orders, one.id, house]).flatMap(({ id, n }) => { const thing = byId.get(id); return thing && !ids.includes(id) ? [{ thing, n }] : [] }).slice(0, FEW)
  if (!said.length && !often.length && !may) return null
  const set = (next: string[]) => box.patch('row', one.id, { goes: next.length ? next : undefined, at: Date.now(), by: box.me }), add = (id: string) => { const now = box.one('row', one.id)?.goes ?? []; if (id !== one.id && !now.includes(id) && now.length < MOST) set([...now, id]) }
  const find = (words: string): PickAnswer[] => best(words, all.filter((each) => each.id !== one.id && !ids.includes(each.id)), (each) => ({ label: each.name, codes: [...each.codes], more: [each.brand] })).slice(0, 20).map((each) => ({ value: each.id, label: each.name, hint: [each.code, each.brand].filter(Boolean).join(' · '), ...(each.pictures[0] ? { image: <Picture src={each.pictures[0]} /> } : {}) }))
  return (
    <Piece title={t.title} aside={may && ids.length < MOST ? <button type="button" onClick={() => setAdds(!adds)}>{adds ? t.done : t.add}</button> : undefined}>
      {adds ? <SearchPick label={t.find} hideLabel placeholder={t.find} find={find} onPick={(each) => add(each.value)} none={() => t.none} /> : null}
      {said.length || often.length ? <ul className="gq-list">
        {said.map((each) => <li key={each.id}><Way one={each} under={t.said} />{may ? <Button size="icon" variant="ghost" aria-label={fill(t.drop, { n: each.name })} onClick={() => set(ids.filter((id) => id !== each.id))}><X aria-hidden="true" /></Button> : null}</li>)}
        {often.map(({ thing, n }) => <li key={thing.id}><Way one={thing} under={fill(t.times, { n: formatNumber(n) })} />{may ? <Button size="sm" variant="outline" aria-label={`${t.always}: ${thing.name}`} onClick={() => add(thing.id)}>{t.always}</Button> : null}</li>)}
      </ul> : adds ? null : <p className="gq-none">{t.empty}</p>}
    </Piece>
  )
}
const Way = ({ one, under }: { one: Thing; under: string }) => <button type="button" className="gq-way" onClick={() => go('goods', one.id)}><Picture src={one.pictures[0]} /><span><b>{one.name}</b><small>{under}</small></span></button>
