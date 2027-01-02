// origin: a partner's screen, taken over as code and set on the box.
// The products on a phone: find it, see whether it is there, say the price. Whoever only sells has the brand and the group at hand above them.
import { GroupRow, RemoveVariant, useVariantRows } from './group-row.tsx'
import { minorDigits, useNow } from '@siso-blocks/bos'
import { Check } from 'lucide-react'
import { SearchInput, formatNumber, getLocale } from '@siso-blocks/bos/ui'
import { Make } from '../base/make.tsx'
import { useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { money } from '../fields/values.ts'
import { picked, supplierSummaryOf, type Thing } from './list.ts'
import { Picture } from '../base/picture.tsx'
import { leftSays } from './tiles.tsx'
import { FEW, downTo, setLeft, useLeft, useMore } from './use.ts'
import { colourPhotoOf, kindSays } from './kinds.ts'
import { useT } from './words.ts'

/** In the order somebody asks: is it there, how many, which one, what does it cost. */
export const SALE = ['picture', 'state', 'level', 'theirs', 'name', 'code', 'brand', 'price']
export function SaleTools({ onFilter }: { onFilter: () => void }) {
  const t = useT(), { words, view, picks } = useLeft(), chip = (label: string, on: boolean, run: () => void) => <button type="button" className="gd-pill" aria-pressed={on} onClick={run}>{label}</button>
  return <div className="gd-sale-tools"><SearchInput label={t.find} placeholder={t.searchAll} value={words} onValueChange={(next) => setLeft({ words: next })} /><div>{chip(picks.brand?.[0] ?? t.brand, !!picks.brand?.length, onFilter)}{chip(picks.group?.[0] ?? t.group, !!picks.group?.length, onFilter)}{chip(t.onlyHere, view === 'sell', () => setLeft({ view: view === 'sell' ? 'all' : 'sell' }))}{picked(picks) ? chip(t.clear, false, () => setLeft({ picks: {} })) : null}<a className="gd-pill" href={to('goods', 'left')}>{t.whatLeft}</a></div></div>
}
/** A phone holds one line for each: what it looks like, its name, what it costs and whether it is there. `ticked` while somebody chooses several. */
export function Rows({ things, onOpen, ticked, onTick }: { things: Thing[]; onOpen: (id: string) => void; ticked?: ReadonlySet<string>; onTick: (next: Set<string>) => void }) {
  const {rows,toggle,members}=useVariantRows(things)
  const t = useT(), house = useHouse(), now = useNow(600_000), vi = getLocale() === 'vi', { to: until, end } = useMore<HTMLLIElement>(rows.length, things.length, Math.ceil(downTo('goods') / 76), FEW)
  const turn = (id: string) => { const next = new Set(ticked); if (!next.delete(id)) next.add(id); onTick(next) }
  return (
    <ul className="gd-rows">
      {rows.slice(0, until).map((one, n) => {
        if ('members' in one) return <li key={one.key}><GroupRow group={one} toggle={toggle}/></li>
        const sup = supplierSummaryOf(one.theirs, now, vi, formatNumber)
        const fam = members.get(one.id), pic = fam ? colourPhotoOf(one, fam) : undefined
        return (
        <li key={one.id} className={members.has(one.id)?'gd-variant':undefined} data-on={ticked?.has(one.id) || undefined}><button type="button" aria-pressed={ticked ? ticked.has(one.id) : undefined} onClick={() => (ticked ? turn(one.id) : onOpen(one.id))}>
          {ticked ? <i aria-hidden="true">{ticked.has(one.id) ? <Check /> : null}</i> : null}{pic?.fallback ? <span className="gd-pic-fallback" data-fallback="true"><Picture src={pic.primary} small soon={n < 9} /></span> : <Picture src={pic?.primary ?? one.pictures[0]} small soon={n < 9} />}<span><b>{members.has(one.id) ? kindSays(one, members.get(one.id)) : one.name}</b><small><Make name={one.brand || one.group} after={one.missing.length ? `${t.lacks}: ${one.missing.map((need) => t[need]).join(', ')}` : undefined} /></small>{sup.kind !== 'none' ? <small className="gd-theirs-inline" data-stale={sup.stale || undefined}>{`${t.theirs}: ${sup.label}${sup.detail ? ` (${sup.detail})` : ''}`}</small> : null}</span>
          <span><b>{one.price === undefined ? t.ask : money(one.price / 10 ** minorDigits(one.currency), one.currency, one.currency === house.currency, true)}</b><small data-state={one.state}>{leftSays(one, t)}</small></span>
        </button>{members.has(one.id) && !ticked && <RemoveVariant one={one}/>}</li>
      )})}
      {until < rows.length ? <li ref={end} aria-hidden="true" data-more="" /> : null}
    </ul>
  )
}
