// origin: a partner's screen, taken over as code and set on the box.
// The products as a list, on the page itself: the columns that have room, or the chosen ones, then with the name held at the left while the rest goes
// sideways. A head sorts: up, down, and back to how it stood.
import { GroupLine } from './group-line.tsx'
import { RemoveVariant, useVariantRows } from './group-row.tsx'
import { colourPhotoOf, kindSays } from './kinds.ts'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { minorDigits, useNow } from '@siso-blocks/bos'
import { StatusBadge, formatNumber, getLocale, onRowItself } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Make } from '../base/make.tsx'
import { day } from '../deliver/say.ts'
import { sayShelf } from '../stock/word.ts'
import { money as formatMoney, say } from '../fields/values.ts'
import { supplierSummaryOf } from './list.ts'
import { canSell, fitting, mayStand, nextSort, type Column, type Need, type Sort, type Thing } from './list.ts'
import { Picture } from '../base/picture.tsx'
import { downTo, useMore, useRoom } from './use.ts'
import { useT, type Said } from './words.ts'

export function Stand({ one, t }: { one: Pick<Thing, 'state'>; t: Said }) { return one.state === 'out' ? <StatusBadge tone="crit">{t.out}</StatusBadge> : one.state === 'low' ? <StatusBadge tone="warn">{t.low}</StatusBadge> : <span className={one.state === 'blank' ? 'gd-quiet' : undefined}>{t[one.state]}</span> }
export const plainCodeOf = (one: Pick<Thing, 'code'>) => one.code.split(/[,;]/)[0]!.trim()
/** How many are left, and under it the one thing to know about it. */
export function Level({ one, t }: { one: Pick<Thing, 'level' | 'state' | 'word'>; t: Said }) { return one.level === undefined ? NONE : <span className="gd-level" data-state={one.state}><b>{formatNumber(one.level)}</b>{one.state === 'out' ? <small>{one.word?.is === 'coming' ? sayShelf(one.word, getLocale() === 'vi', day) : t.isOut}</small> : one.state === 'low' ? <small>{t.runsLow}</small> : one.word && one.word.is !== 'here' && one.word.is !== 'out' ? <small>{sayShelf(one.word, getLocale() === 'vi', day)}</small> : null}</span> }
/** Supplier stock reading ("NCC còn"): fresh count + age, stale warning (never certain), or orderable-only when supplier names are hidden. */
export function TheirsCell({ one, now }: { one: Pick<Thing, 'theirs'>; now?: number }) {
  const clock = useNow(600_000), summary = supplierSummaryOf(one.theirs, now ?? clock, getLocale() === 'vi', formatNumber)
  if (summary.kind === 'none') return NONE
  return <span className="gd-theirs" data-kind={summary.kind} data-stale={summary.stale || undefined}>{summary.stale ? <StatusBadge tone="warn">{summary.label}</StatusBadge> : <b>{summary.label}</b>}{summary.detail ? <small>{summary.detail}</small> : null}</span>
}
const NONE = <span className="gd-quiet">—</span>

export function Goods({ things, columns: asked, fixed, sort, onSort, onOpen, ticked, onTick }: {
  things: Thing[]; columns: Column[]; /** Somebody chose these: all of them stand there, whether or not they have room. */ fixed: boolean; sort: Sort; onSort: (sort: Sort) => void
  /** With what is missing: the product opens with the cursor in that box. */ onOpen: (id: string, need?: Need) => void
  ticked: ReadonlySet<string>; onTick: (next: Set<string>) => void
}) {
  const {rows,toggle,members}=useVariantRows(things)
  const box = useBox(), t = useT(), house = useHouse(), [at, room] = useRoom(), fits = room ? fitting(asked, room) : asked, columns = fixed ? asked : fits, wide = fixed && fits.length < asked.length, { to, end } = useMore(rows.length, things.length && sort, Math.ceil(downTo('goods') / 62)), every = things.length > 0 && things.every((one) => ticked.has(one.id))
  const turn = (ids: string[], on: boolean) => { const next = new Set(ticked); for (const id of ids) if (on) next.add(id); else next.delete(id); onTick(next) }
  /** The brand and the code stand under the name until they have a column of their own. */
  const under = (['brand', 'code'] as const).filter((id) => !columns.some((column) => column.id === id))
  const money = (one: Thing, cents: number | undefined) => (cents === undefined ? NONE : formatMoney(cents / 10 ** minorDigits(one.currency), one.currency, one.currency === house.currency, true))
  const cell = (column: Column, one: Thing, n: number): ReactNode => {
    switch (column.id) {
      case 'picture': {
        const fam = members.get(one.id), pic = fam ? colourPhotoOf(one, fam) : undefined
        return pic?.fallback
          ? <span className="gd-pic-fallback" data-fallback="true"><Picture src={pic.primary} small soon={n < 10} className="gd-pic-row" /></span>
          : <Picture src={pic?.primary ?? one.pictures[0]} small soon={n < 10} className="gd-pic-row" />
      }
      case 'name': return <><button type="button" className="gd-name" title={one.name} onClick={() => onOpen(one.id)}><span>{members.has(one.id) ? kindSays(one, members.get(one.id)) : one.name}</span></button>{under.length ? <small translate="no" className="gd-under notranslate">{<Make name={under.includes('brand') ? one.brand : undefined} after={under.includes('code') ? plainCodeOf(one) : undefined} />}</small> : null}</>
      case 'code': return plainCodeOf(one) ? <button type="button" translate="no" className="gd-code notranslate" onClick={() => onOpen(one.id)}>{plainCodeOf(one)}</button> : NONE
      case 'state': return <Stand one={one} t={t} />
      case 'level': return <Level one={one} t={t} />
      case 'theirs': return <TheirsCell one={one} />
      case 'brand': return one.brand ? <Make name={one.brand} /> : NONE
      case 'group': return one.group ? <span className="gd-line" title={one.group}>{one.group}</span> : NONE
      case 'price': return money(one, one.price)
      case 'full': return one.missing.length ? <span className="gd-lacks">{one.missing.map((need) => <button key={need} type="button" onClick={() => onOpen(one.id, need)}>{t[need]}</button>)}</span> : null
      case 'online': return one.online && mayStand(one) ? t.on : <span className="gd-quiet">{t.offWhy}</span>
      case 'pace': return one.item?.pace ? formatNumber(Math.round(one.item.pace * 30)) : NONE
    }
    if (column.channel) { const price = one.prices.find((each) => each.id === column.channel); return <span className={price?.own ? undefined : 'gd-ruled'}>{money(one, price?.cents)}</span> }
    return (column.field && one.table.fields.some((each) => each.id === column.field!.id) && say(box, one.table, one.row, column.field)) || NONE
  }
  const head = (column: Column) => { const on = sort?.by === column.id, Arrow = !on ? ArrowUpDown : sort.down ? ArrowDown : ArrowUp; return column.id === 'picture' ? <th key={column.id} data-col={column.id}><span className="sr-only">{column.name}</span></th> : <th key={column.id} data-col={column.id} data-number={column.number} aria-sort={!on ? 'none' : sort.down ? 'descending' : 'ascending'}><button type="button" data-on={on || undefined} onClick={() => onSort(nextSort(sort, column.id))}>{column.name}<Arrow aria-hidden="true" /></button></th> }
  return (
    <div ref={at} className="gd-frame" data-wide={wide || undefined} title={wide ? t.scroll : undefined}>
      <table className="gd-table">
        <thead><tr><th data-col="tick"><label><input type="checkbox" aria-label={t.pickAll} checked={every} onChange={(event) => turn(things.map((one) => one.id), event.target.checked)} /></label></th>{columns.map(head)}</tr></thead>
        <tbody>
          {rows.slice(0, to).map((one, n) => 'members' in one ?
            <GroupLine key={one.key} group={one} columns={columns} soon={n < 10} toggle={toggle} ticked={ticked} turn={turn} onOpen={onOpen}/> : (
            <tr key={one.id} className={members.has(one.id)?'gd-variant':undefined} data-on={ticked.has(one.id) || undefined} data-sells={canSell(one) || undefined} onClick={(event) => { if (onRowItself(event)) onOpen(one.id) }}>
              <td data-col="tick"><label><input type="checkbox" aria-label={`${t.pick}: ${one.name}`} checked={ticked.has(one.id)} onChange={(event) => turn([one.id], event.target.checked)} /></label></td>
              {columns.map((column) => <td key={column.id} data-col={column.id} data-number={column.number}>{column.id==='name' && members.has(one.id)?
                <div className="gd-variant-name"><span>{cell(column,one,n)}</span><RemoveVariant one={one}/></div>:cell(column, one, n)}</td>)}
            </tr>
          ))}
          {to < rows.length ? <tr ref={end} aria-hidden="true" data-more=""><td colSpan={columns.length + 1} /></tr> : null}
        </tbody>
      </table>
    </div>
  )
}
