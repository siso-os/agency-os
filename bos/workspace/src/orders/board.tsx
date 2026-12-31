// origin: siso build. Sales as a board: existing quotes and enquiries as cards in the owner's columns, with value, certainty, amber rotting, and monthly forecast.
import { useState } from 'react'
import { Clock, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { Button, getLocale, intlLocale, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Board } from '../base/board.tsx'
import { isOwner } from '../base/line.ts'
import { PAGE_SIZE, pageControls, Top } from '../base/list.tsx'
import { newId, type Order, type PipeCol } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { boardCols, cardWorth, colOf, isStale, monthForecast, moveCard, staleDays, sureOf } from '../order-rules/board.ts'
import { isAsked } from '../order-rules/api.ts'
import { stopSays } from '../order-rules/door.ts'
import { exact, fill, numbered } from '../till/said.ts'

const useT = words(
  { mayBring: 'this month may bring', won: 'won this month', openPipe: 'likely from what is open', later: '{v} more is likely in {month}', amber: '{n} standing too long', cols: 'Columns', colName: 'Column name', colSure: '% sure', colStale: 'Amber after (days)', addCol: 'Add column', dropCol: 'Remove column', save: 'Save', move: 'Move to', sure: '{n}% sure', days: '{n}d', stale: '{n}d waiting', noSum: 'No price yet', empty: 'No cards here', lostWhy: 'Reason it was lost' },
  { mayBring: 'tháng này có thể thu về', won: 'đã chốt tháng này', openPipe: 'có thể chốt từ báo giá đang mở', later: 'thêm {v} có thể về trong {month}', amber: '{n} báo giá chờ quá lâu', cols: 'Các cột', colName: 'Tên cột', colSure: '% chắc chắn', colStale: 'Chuyển vàng sau (ngày)', addCol: 'Thêm cột', dropCol: 'Bỏ cột', save: 'Lưu', move: 'Chuyển sang', sure: 'chắc {n}%', days: '{n} ngày', stale: 'chờ {n} ngày', noSum: 'Chưa có giá', empty: 'Chưa có thẻ nào', lostWhy: 'Lý do không chốt' },
)

export function SalesBoard({ orders, now, onOpen }: { orders: Order[]; now: number; onOpen: (id: string) => void }) {
  const box = useBox(), house = useHouse(), me = useMe(), owner = isOwner(me), t = useT(), { toast } = useToast()
  const cols = boardCols(house), month = dayKey(now).slice(0, 7), fc = monthForecast(orders, cols, house.currency, month, now)
  const day = new Date(now), first = new Date(day.getFullYear(), day.getMonth() + 1, 1), next = monthForecast(orders, cols, house.currency, dayKey(first.getTime()).slice(0, 7), now).openWeighted
  const line = [next ? fill(t.later, { v: exact(next, house.currency), month: new Intl.DateTimeFormat(intlLocale(getLocale()), { month: 'long' }).format(first) }) : '', fc.amber ? fill(t.amber, { n: numbered(fc.amber) }) : ''].filter(Boolean).join(' · ')
  const [pages, setPages] = useState<Record<string, number>>({})
  const byCol = new Map<string, Order[]>(cols.map((c) => [c.id, []]))
  for (const one of orders) {
    const col = colOf(one, cols)
    byCol.get(col.id)?.push(one)
  }

  const move = (orderId: string, colId: string) => {
    const target = cols.find((c) => c.id === colId)
    const why = target?.step === 'no' ? t.lostWhy : ''
    const stop = moveCard(box, orderId, colId, cols, why)
    if (stop) toast({ type: 'error', title: stopSays(stop, house.lang) })
  }

  return (
    <div className="ws-sboard-wrap">
      <div className="ws-sboard-top">
        <Top
          figure={exact(fc.mayBring, house.currency)}
          says={t.mayBring}
          parts={[
            { id: 'won', sum: fc.won, shown: exact(fc.won, house.currency), says: t.won, tone: 'ok' },
            { id: 'open', sum: fc.openWeighted, shown: exact(fc.openWeighted, house.currency), says: t.openPipe, tone: 'action' },
          ]}
          line={line || undefined}
        />
        {owner ? (
          <Pop label={t.cols} align="end" trigger={<Button variant="outline" size="sm"><SlidersHorizontal aria-hidden="true" />{t.cols}</Button>}>
            {(close) => <EditCols cols={cols} onSave={(next) => { box.patch('house', 'house', { boardCols: next }); close() }} />}
          </Pop>
        ) : null}
      </div>

      <Board label={t.mayBring} move={t.move} empty={t.empty} onOpen={onOpen} onMove={move} cols={cols.map((col) => {
        const cards = byCol.get(col.id) ?? [], colSum = cards.filter((o) => o.currency === house.currency).reduce((n, o) => n + cardWorth(o), 0)
        const count = Math.ceil(cards.length / PAGE_SIZE), page = Math.min(pages[col.id] ?? 1, count)
        return {
          total: cards.length,
          controls: pageControls(page, count, next => setPages(old => ({ ...old, [col.id]: next }))),
          id: col.id, name: col.name, line: [colSum ? exact(colSum, house.currency) : '', col.step === 'yes' || col.step === 'no' ? '' : fill(t.sure, { n: numbered(col.sure) })].filter(Boolean).join(' · '),
          cards: cards.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((one) => {
            const worth = cardWorth(one), sure = sureOf(one, col), stale = isStale(one, col, now), days = staleDays(one, now), open = isAsked(one), active = open && col.step !== 'no'
            return { id: one.id, stale, still: !open, shows: <>
              <b>{one.who || one.number}</b>
              <small>{one.quote?.title || one.number}</small>
              <div className="ws-sboard-meta">
                <strong>{worth ? exact(worth, one.currency) : t.noSum}</strong>
                {stale ? <em><Clock aria-hidden="true" />{fill(t.stale, { n: numbered(days) })}</em> : active && days > 0 ? <span>{fill(t.days, { n: numbered(days) })}</span> : null}
              </div>
              {active && sure !== col.sure ? <small>{fill(t.sure, { n: numbered(sure) })}</small> : null}
            </> }
          }),
        }
      })} />
    </div>
  )
}

function EditCols({ cols, onSave }: { cols: PipeCol[]; onSave: (next: PipeCol[]) => void }) {
  const t = useT(), [list, setList] = useState<PipeCol[]>(cols)
  const set = (id: string, part: Partial<PipeCol>) => setList((cur) => cur.map((one) => (one.id === id ? { ...one, ...part } : one)))
  const add = () => setList((cur) => [...cur, { id: newId(), name: '', sure: 50, stale: 5 }])
  return (
    <form className="ws-field-form ws-sboard-edit" onSubmit={(event) => { event.preventDefault(); onSave(list.filter((c) => c.name.trim())) }}>
      {list.map((col) => (
        <div key={col.id} className="ws-sboard-edit-row">
          <input className="ws-box" aria-label={t.colName} placeholder={t.colName} value={col.name} onChange={(event) => set(col.id, { name: event.target.value })} />
          <input type="number" min={0} max={100} className="ws-box" aria-label={t.colSure} title={t.colSure} value={col.sure} onChange={(event) => set(col.id, { sure: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })} />
          <input type="number" min={0} max={90} className="ws-box" aria-label={t.colStale} title={t.colStale} value={col.stale ?? ''} placeholder="–" onChange={(event) => set(col.id, { stale: Number(event.target.value) > 0 ? Number(event.target.value) : undefined })} />
          {!col.step && list.length > 2 ? <button type="button" className="ws-quiet" aria-label={t.dropCol} onClick={() => setList((cur) => cur.filter((one) => one.id !== col.id))}><Trash2 aria-hidden="true" /></button> : <span />}
        </div>
      ))}
      <footer>
        <Button type="button" variant="outline" size="sm" onClick={add}><Plus aria-hidden="true" />{t.addCol}</Button>
        <Button type="submit" size="sm">{t.save}</Button>
      </footer>
    </form>
  )
}
