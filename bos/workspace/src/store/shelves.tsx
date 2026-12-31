// origin: siso build. The selected age, a catalogue search or the supplier queue share the same product records.
import { useMemo, useState, type ReactNode } from 'react'
import { LayoutGrid, List, Table2 } from 'lucide-react'
import { Button, NumberBand, Thing, formatNumber, type NumberSelection, type ThingSize } from '@siso-blocks/bos/ui'
import { ClaySpot } from '../base/art.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Make } from '../base/make.tsx'
import type { Buy } from '../base/model.ts'
import { ThingPicture } from '../base/thing-picture.tsx'
import { count, go, to } from '../base/words.ts'
import { useMayBuy, usePlans } from '../buying/use.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { minor } from '../money/sums.ts'
import { useHas } from '../modules.tsx'
import type { Lying } from './lying.ts'
import { statusOf, displayed, groupsOf, promised, shelfOf, soldInMonth } from './shelf.ts'
import { OrderMore, useDrafts, useShelf } from './reorder.tsx'
import { useT } from './words.ts'

export type Layout = ThingSize | 'table'
function Facts({ one, name, orders }: { one: Lying; name: string; orders: Buy[] }) {
  const box = useBox(), t = useShelf(), today = dayKey(Date.now()), sold = soldInMonth(box, one, today)
  return <>
    <span>{t.sold}<b>{sold === undefined ? '—' : formatNumber(sold)}</b></span>
    <span>{t.supplier}<b>{name || '—'}</b></span>
    {orders.map(b => {
      const day = b.placed?.for, late = day && day < today
      return <span key={b.id}>{b.who && b.who !== name ? b.who : t.promised}<b className={late ? 'text-crit' : undefined}>{late && t.late + ' · '}{day ? dayWords(day) : '—'}</b></span>
    })}
  </>
}

interface Props {
  all: Lying[]; filtered?: Lying[]; scope: string; reset: () => void
  tools: ReactNode; table: ReactNode; layout: Layout; show: (layout: Layout) => void
}

export function Shelves({ all, filtered, scope, reset, tools, table, layout, show }: Props) {
  const t = useShelf(), w = useT(), { currency } = useHouse(), buying = useHas()('buying'), may = useMayBuy()
  const box = useBox(), plans = usePlans(), buys = useAll('buy')
  const orders = useMemo(() => promised(buying ? buys : []), [buys, buying])
  const [selection, select] = useState<NumberSelection>({}), [focus, setFocus] = useState(''), [limit, more] = useState(24)
  const { parts, series, here, total, money } = useMemo(() => shelfOf(all, may.money, t), [all, may.money, t])
  const chosen = !filtered && parts.find(one => one.id === selection.part)
  const amount = chosen ? chosen.pieces : total.pieces
  const source = filtered ?? (chosen ? chosen.rows : all)
  const { list, need, way, rest } = useMemo(() => groupsOf(box, source, buying ? plans : [], !filtered && !chosen, may.money), [box, source, plans, buying, filtered, chosen, may.money])
  const context = chosen ? chosen.id : scope
  const { saved, save } = useDrafts(context)
  const queue = !filtered && !chosen
  const shown = displayed(list, saved, context, limit, buys, source)
  const title = chosen ? chosen.label : scope || t.needs
  const summary = statusOf(need, way, rest, shown.active, t)
  const byId = new Map(plans.map(one => [one.row.id, one]))
  const today = dayKey(Date.now())
  const mode = (size: Layout) => { show(size); setFocus('') }
  return <>
    {here.length > 0 && <NumberBand series={series} selection={chosen ? selection : {}} onSelect={next => {
      reset(); select(next); more(24); mode('row')
    }} label={money ? t.shelf : t.units} axis={t.shelf} date={dayWords} art={<ClaySpot name="parcel" size={112} />}
      format={n => money ? minor(n, currency, true) : formatNumber(n)}
      count={() => [money ? count(amount, w.pieces) : may.money ? t.missing : '', count(chosen ? chosen.rows.length : here.length, w.things)].filter(Boolean).join(' · ')} />}
    <div className="so-toolbar">{tools}
      <div className="so-mode" role="group" aria-label={w.views}>
        {([['row', List], ['card', LayoutGrid], ['table', Table2]] as const).map(([id, Icon]) =>
          <Button key={id} size="icon" variant="ghost" aria-label={t[id]} title={t[id]} aria-pressed={layout === id || id === 'card' && layout === 'open'} onClick={() => mode(id)}><Icon aria-hidden="true" /></Button>)}
      </div>
    </div>
    {layout === 'table' ? table : <section className="so-queue">
      <header><h2>{title}</h2><span>{queue ? summary : count(source.length, w.things)}</span></header>
      {shown.groups.map(group => {
        const pending = shown.active.get(group.key), draft = pending?.draft
        const single = group.wants.length === 1
        const can = group.wants.length > 0 && may.write
        const label = group.name || t.unspecified
        const sizeFor = (one: Lying) => layout === 'open' && one.id !== focus ? 'card' : layout
        return <section className="so-supplier" key={group.key}>
          <header><h3>{label}<small>{draft ? <a className="so-link" href={to('buying', draft.id)}>{t.saved} {draft.number}</a> : group.wants.length ? group.wants.length + ' ' + t.due : count(group.rows.length, w.things)}</small></h3>
            {can && !single && !pending?.product && <OrderMore group={group} saved={draft} save={save} strong />}
          </header>
          <div className="kit-things" role="group" aria-label={label}>{group.rows.map(one => {
            const size = sizeFor(one), plan = byId.get(one.id), arrivals = orders.get(one.id) ?? []
            const day = arrivals[0]?.placed?.for, late = day && day < today
            const n = group.wants.length ? group.wants.find(p => p.row.id === one.id)?.n : undefined
            const state = n ? !may.write ? t.read : n + ' ' + t.due : one.coming ? formatNumber(one.coming) + ' ' + t.coming : plan?.stage === 'slow' ? t.slowItem : plan?.stage === 'early' ? t.early : one.low || !one.level ? t.other : t.enough
            const inDraft = draft && (!pending?.product || pending.product === one.id)
            const note = <span>{inDraft ? n + ' ' + t.inDraft : state}{!inDraft && day && <span className={late ? 'text-crit' : undefined}> · {n && one.coming ? formatNumber(one.coming) + ' ' + t.coming + ', ' : ''}{late && t.late + ' '}{dayWords(day)}</span>}</span>
            const left = one.level === undefined ? '—' : formatNumber(one.level) + ' ' + t.left
            return <Thing name={one.name} key={one.id} size={size} layout={layout + focus}
              onSize={next => { setFocus(one.id); show(next) }} onVisit={() => go('stock', 'thing', one.id)}
              picture={<ThingPicture first src={one.thing.pictures[0]} name={one.name} />}
              sum={<span className={one.level !== undefined && one.level <= 0 ? 'text-crit' : undefined}>{left}</span>}
              state={note} compactLine={note}
              line={size === 'row' ? <Make name={one.brand} after={one.code} /> : t.reserved + ' ' + formatNumber(one.held) + ' · ' + formatNumber(one.coming) + ' ' + t.coming}
              facts={<Facts one={one} name={group.name} orders={arrivals} />}
              menu={can && (pending ? pending.product === one.id : single || size === 'open') ? <OrderMore group={group} product={one.id} saved={draft} save={save} strong={size === 'open'} /> : null} />
          })}</div>
        </section>
      })}
      {!shown.groups.length && <p>{queue ? t.clear : w.noMatch}</p>}
      {shown.more && <Button variant="ghost" onClick={() => more(limit + 24)}>{t.more}</Button>}
    </section>}
  </>
}
