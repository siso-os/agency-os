// origin: siso build. The orders by what has to happen next: on top what still has to go out and what it is worth, then those orders, the longest waiting
// first. Each row has the letters of who it is for, the pictures of what is in it and the button for its next step.
import { ListEnd } from '../base/work-ends.tsx'
import { Button, Live, SearchInput } from '@siso-blocks/bos/ui'
import { FilterGroup, FilterMenu, HelpNote, RowMenu, usePageBar, type DeskColumn } from '@siso-blocks/bos/desk'
import { Queue, QueueTools } from '../yours/queue.tsx'
import { Top } from '../base/list.tsx'
import { Views } from '../base/views.tsx'
import { count, go, words } from '../base/words.ts'
import { useMayOrder } from '../order-rules/door.ts'
import { OrderRecords } from './records.tsx'
import { Things, Whom } from './things.tsx'
import { useOrdersList, type Heap, type OrdersLine, type Pin, type Show } from './use-orders-list.ts'

const useOrdersNote = words(
  { sent: 'All orders handed over', note: 'Orders are sorted longest-waiting first. The button at the end of a row runs its next step without leaving the list.' },
  { sent: 'Đã giao tất cả đơn hàng', note: 'Đơn chờ lâu nhất luôn đứng trên cùng. Nút ở cuối mỗi dòng chạy ngay bước tiếp theo mà không cần rời danh sách.' },
)

export function List({ pin }: { pin?: Pin }) {
  const model = useOrdersList(pin), may = useMayOrder()
  const {
    phone, t, zone, now, today, pictures, money,
    q, setQ, show, setPicked, heap, setHeap, all, rows, pageKey, handed,
    out, outWorthText, unpaid, parts, does, wants, under, credit, limits, selection, filters,
    whoUnder, stateRank, stateLabel, totalText, pays, otherLabel, viewOptions, heapOptions,
  } = model
  const bar = usePageBar(), ordersNote = useOrdersNote()

  const limitCount = rows.reduce((n, { order }) => n + Number(limits.has(order.id)), 0)
  const limitCol = !phone && rows.length > 0 && limitCount * 2 >= rows.length
  const columns: DeskColumn<OrdersLine>[] = [
    { id: 'who', header: t.who, value: ({ order }) => order.who, cell: ({ order }) => <Whom who={order.who} none={t.walkIn} under={whoUnder(order)} /> },
    { id: 'what', header: t.what, priority: 3, sortable: false, cell: ({ order }) => <Things lines={order.lines} pictures={pictures} /> },
    { id: 'state', header: t.state, phone: 'sub', value: stateRank, cell: (one) => { const said = under(one), lack = wants(one); return <span className="ws-sale-at">{!limitCol && limits.has(one.order.id) ? <small data-tone={limits.get(one.order.id) !== credit.within ? 'late' : undefined}>{limits.get(one.order.id)}</small> : null}<Live>{stateLabel(one.order)}</Live>{lack ? <small data-tone="warn">{lack}</small> : said ? <small data-tone={said.tone}>{said.says}</small> : null}</span> } },
    { id: 'due', header: t.total, numeric: true, phone: 'end', value: ({ pot }) => pot.worth, cell: ({ pot }) => { const { is, says } = pays(pot); return <span className="ws-sale-sum"><b className="ws-sale-n">{totalText(pot)}</b>{says ? <small data-pays={is}>{says}</small> : null}</span> } },
    { id: 'do', header: <span className="sr-only">{t.acts}</span>, sortable: false, cell: (one) => { const next = does(one); return <span className="ws-sale-do">{next ? <Button variant="outline" size="sm" onClick={next[1]}>{next[0]}</Button> : null}<RowMenu label={otherLabel(one.order)} items={[{ id: 'open', label: t.openIt, onSelect: () => go('orders', one.order.id) }, { id: 'print', label: t.papers, onSelect: () => go('print', 'order', one.order.id) }, !!one.order.row && { id: 'page', label: t.page, onSelect: () => go('customers', one.order.row) }]} /></span> } },
  ]
  if (limitCol) columns.splice(3, 0, { id: 'limit', header: credit.limit, width: '1%', value: ({ order }) => limits.get(order.id) ?? '', cell: ({ order }) => <span className="ws-sale-at"><small data-tone={limits.get(order.id) !== credit.within ? 'late' : undefined}>{limits.get(order.id)}</small></span> })
  const queue = <Queue key={pageKey} records={(shown, view, pick) => <OrderRecords model={model} rows={shown} view={view} pick={pick} />} now={now} zone={zone} selection={selection} rows={rows} columns={columns} today={today} pin={pin} money={money} empty={q.trim() ? t.noMatch : t.nothing} filters={filters} inlineTools={!pin} />
  if (pin) return queue
  if (!all.length) return <ListEnd place="orders" state="new" line={t.noOrders} action={may ? <button type="button" onClick={() => go('orders', 'chat')}>{t.new}</button> : null} />
  const clear = handed && show === 'todo' && !rows.length && !heap && !q.trim()
  return (
    <div className="ws-sale-part ws-order-page">
      {bar ? <HelpNote>{ordersNote.note}</HelpNote> : null}
      {!money ? null : out.length ? <Top figure={outWorthText} says={count(out.length, t.goOut)} parts={parts} {...(unpaid.length ? { line: <button type="button" className="ws-sale-say" onClick={() => { setPicked('owe'); setHeap('') }}>{unpaid.map((one, n) => <span key={one.is} data-owes={one.is}>{n ? ' · ' : ''}<b>{one.sum}</b> {one.says}</span>)}</button> } : {})} /> : unpaid.length ? <Top figure={unpaid[0]!.sum} says={unpaid[0]!.says} {...(unpaid[1] ? { line: <span data-owes={unpaid[1].is}><b>{unpaid[1].sum}</b> {unpaid[1].says}</span> } : {})} /> : null}
      <div className="dk-tools" role="group" aria-label={t.orders}>
        <SearchInput value={q} onValueChange={setQ} label={t.findOrder} placeholder={t.findOrder} />
        <div className="ws-sale-views"><Views label={t.state} value={show} onValueChange={(next) => { setPicked(next as Show); setHeap('') }} options={viewOptions} /></div>
        <FilterMenu count={Number(!!heap)} onClear={() => setHeap('')}><QueueTools phone filters={filters} {...selection} /><FilterGroup name={t.state} value={heap} onValueChange={(next) => setHeap(next as Heap | '')} options={heapOptions} /></FilterMenu>
        <QueueTools inline filters={filters} {...selection} />
      </div>
      {clear ? <ListEnd place="orders" state="done" line={ordersNote.sent} action={may ? <button type="button" onClick={() => go('orders', 'chat')}>{t.new}</button> : null} /> : queue}
    </div>
  )
}
