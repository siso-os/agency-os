// origin: siso build. In the till's settings: what is taken in as part of a payment, and for how much. Only an owner writes it.
import { useId, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, Input, Switch } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { Amount } from './fold.tsx'
import type { TradeInKind } from './kinds.ts'
import { tradeInCatalogOf } from './trade-in.ts'
import { useTradeT } from './trade-in-say.ts'
import { useOld } from './use-old.ts'
import './pos.css'
import './trade-in.css'

export function OldThings() {
  const box = useBox(), t = useTradeT(), owner = isOwner(useMe()), { currency } = useHouse(), list = tradeInCatalogOf(box)
  return owner ? <section className="ws-trin-list"><h2>{t.list}<small>{t.listWhy}</small></h2>
    {list.length ? <ul>{list.map((one) => <li key={`${one.id} ${one.at}`}><OldThing one={one} currency={currency} /></li>)}</ul> : <p>{t.empty}</p>}
    <OldThing key={list.length} currency={currency} />
  </section> : null
}
function OldThing({ one, currency }: { one?: TradeInKind; currency: string }) {
  const t = useTradeT(), at = useId(), { busy, wrong, setWrong, say } = useOld(), [name, setName] = useState(one?.name ?? ''), [worth, setWorth] = useState(one?.cents ?? 0), ready = !!name.trim() && worth > 0, dirty = name.trim() !== (one?.name ?? '') || worth !== (one?.cents ?? 0)
  const keep = (now: Partial<TradeInKind>) => void say({ action: 'catalog', ...(one ? { id: one.id } : {}), name: one?.name ?? name, cents: one?.cents ?? worth, active: one?.active ?? true, ...now }, one ? t.saved : t.added)
  return <form data-off={one && !one.active ? '' : undefined} onSubmit={(event) => { event.preventDefault(); keep({ name, cents: worth }) }}>
    <div className="ws-pos-field"><label htmlFor={at}>{t.listName}</label><Input id={at} autoComplete="off" maxLength={120} value={name} onChange={(event) => { setName(event.target.value); setWrong('') }} /></div>
    <Amount label={t.listWorth} value={worth} currency={currency} empty onValue={(n) => { setWorth(n); setWrong('') }} />
    {one ? <span className="ws-trin-on"><Switch hideLabel label={`${t.on}: ${one.name}`} checked={one.active} disabled={busy} onCheckedChange={(active) => keep({ active })} /></span> : null}
    {!one || dirty ? <Button type="submit" variant="outline" disabled={busy || !ready || !dirty}>{one ? t.save : <><Plus aria-hidden="true" />{t.add}</>}</Button> : null}
    {wrong ? <p role="alert">{wrong}</p> : null}
  </form>
}
