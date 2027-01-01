// origin: siso build. Every bill in one list, whichever way it came in, and on top what is still owed of them. Paid is said quietly, only what is not has a
// colour. One opens beside the list.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice } from '@siso-blocks/bos/ui'
import { best, DataTable, FilterGroup, FilterMenu, HelpNote, usePageBar, type DeskColumn } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { PAGE_SIZE, pageControls, Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { go, words } from '../base/words.ts'
import { parseEnum, readHashQuery, writeHashQuery } from '../base/url-state.ts'
import { Opened } from '../base/opened.tsx'
import { day } from '../base/money-say.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { BillOpen } from './bill.tsx'
import { channelWords, useDesk } from './desk-words.ts'
import { returned } from '../order-rules/api.ts'
import { owedNetOf, tillOf } from '../order-rules/index.ts'
import { CHANNELS, linesOf, paidOf, salesOf, type Channel, type Sale } from '../order-rules/door.ts'
import { OWED, useClosed } from '../roles/sees.ts'
import { SlipOpen } from './slip.tsx'
import { Things, usePictures, Whom } from './things.tsx'

export function useSales(): Sale[] { const box = useBox(), orders = useAll('order'), bills = useAll('bill'), payments = useAll('payment'); return useMemo(() => salesOf(box), [box, orders, bills, payments]) }
const DAYS = { today: 0, week: 6, month: 29 } as const
export function Paying({ sale: { pot, due }, today }: { sale: Sale; today: string }) {
  const t = useDesk(), is = paidOf(pot)
  return is === 'all' ? <span className="ws-sale-soft">{t.paid}</span> : <span className="ws-sale-owe" data-late={(pot.owes && due && due < today) || undefined}>{is === 'none' ? t.none : fill(is === 'part' ? t.part : t.spare, { sum: exact(is === 'part' ? pot.owes : pot.spare, pot.currency) })}</span>
}
const VIEWS = ['all', 'open'] as const
const useBillsNote = words(
  { note: 'Paid bills stay muted while unpaid and overdue bills stand out in amber or red. Click any row to record a payment or credit note beside the list.' },
  { note: 'Hoá đơn đã thu đủ hiển thị dịu mắt, còn khoản chưa thu hoặc quá hạn nổi bật màu vàng/đỏ. Bấm vào từng dòng để thu tiền hoặc xem chi tiết ngay bên cạnh.' },
)
export function Bills({ id, slip }: { id?: string; slip: boolean }) {
  const box = useBox(), t = useDesk(), bar = usePageBar(), billsNote = useBillsNote(), { lang, currency } = useHouse(), sales = useSales(), ways = useAll('transit'), now = useNow(60_000), today = dayKey(now), pictures = usePictures()
  const urlInit = useMemo(() => readHashQuery(), [])
  const [q, setQ] = useState(() => urlInit.get('q') ?? '')
  const [view, setView] = useState<(typeof VIEWS)[number]>(() => parseEnum(urlInit.get('view'), VIEWS, 'all'))
  const [channel, setChannel] = useState(() => urlInit.get('channel') ?? ''), closed = useClosed(OWED, true)
  const [since, setSince] = useState(() => parseEnum(urlInit.get('since'), ['', 'today', 'week', 'month'] as const, ''))
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    writeHashQuery({ q, view: view === 'all' ? '' : view, channel, since })
  }, [q, view, channel, since])
  const one = sales.find((each) => each.id === id || each.pot.bills.some((bill) => bill.id === id)), [last, setLast] = useState(one)
  if (one && one !== last) setLast(one)
  const from = since ? dayAt(today) - DAYS[since as keyof typeof DAYS] * 86_400_000 : 0, found = useMemo(() => (q.trim() ? best(q.trim(), sales, (each) => ({ label: each.who || t.walkIn, codes: [each.number, ...each.pot.bills.map((bill) => bill.number)] })) : sales), [q, sales, t])
  // Each number says how many would be seen: it counts what the other choices leave.
  const fits = (each: Sale, but?: 'channel' | 'view') => (but === 'channel' || !channel || each.channel === channel) && (but === 'view' || view === 'all' || paidOf(each.pot) !== 'all') && each.at >= from
  const rows = found.filter((each) => fits(each)), many = (of: Channel) => found.filter((each) => each.channel === of && fits(each, 'channel')).length, has = CHANNELS.filter((each) => each === channel || sales.some((sale) => sale.channel === each)), reset = () => { setQ(''); setChannel(''); setView('all'); setSince('') }
  // What is owed, of the bills in our money: late and not yet.
  const owed = useMemo(() => owedNetOf(box, currency, today, tillOf(box)), [box, sales, ways, currency, today]), sum = (some: Sale[], of: 'owes' | 'worth') => some.reduce((n, each) => n + each.pot[of], 0), month = sales.filter((each) => each.pot.currency === currency && each.at >= dayAt(today) - 29 * 86_400_000), open = () => { reset(); setView('open') }
  const columns: DeskColumn<Sale>[] = [
    { id: 'who', header: t.who, value: (each) => each.who, cell: (each) => <Whom who={each.who} none={t.walkIn} under={<>{each.number} · {channelWords(each.channel, lang)}<span className="md:hidden"> · {day(dayKey(each.at))}</span></>} /> },
    { id: 'what', header: t.what, priority: 3, sortable: false, cell: (each) => <Things lines={linesOf(each)} pictures={pictures} /> },
    { id: 'day', header: t.day, priority: 2, value: (each) => each.at, cell: (each) => <span className="ws-sale-soft">{day(dayKey(each.at))}</span> },
    { id: 'paying', header: t.paying, priority: 2, value: (each) => paidOf(each.pot), cell: (each) => <Paying sale={each} today={today} /> },
    { id: 'due', header: t.total, numeric: true, phone: 'end', value: (each) => each.pot.worth, cell: (each) => { const back = each.pot.order ? returned(each.pot.order).all : 0; return <span className="ws-sale-sum"><b className="ws-sale-n">{exact(each.pot.worth, each.pot.currency)}</b><span className="md:hidden"><Paying sale={each} today={today} /></span>{back ? <small>{fill(t.backs, { sum: exact(back, each.pot.currency) })}</small> : null}</span> } },
  ]
  if (!sales.length) return <Nothing under scene="payday" title={t.noBills} line={t.noBillsWhy} />
  return (
    <div className="ws-sale-part">
      {bar ? <HelpNote>{billsNote.note}</HelpNote> : null}
      {closed ? <ClosedTop says={t.owedAll} of={closed} /> : owed.total ? <Top figure={exact(owed.total, currency)} says={t.owedAll} parts={[{ id: 'late', sum: owed.late, shown: exact(owed.late, currency), says: t.tooLate, tone: 'crit', go: open }, { id: 'soon', sum: owed.soon, shown: exact(owed.soon, currency), says: t.inTime, tone: 'action', go: open }]} line={<><b>{exact(sum(month, 'worth'), currency)}</b> {t.soldMonth}</>} /> : <Top figure={exact(sum(month, 'worth'), currency)} says={t.soldMonth} />}
      <div className="dk-tools" role="group" aria-label={t.bills}>
        <SearchInput value={q} onValueChange={setQ} label={t.findBill} placeholder={t.findBill} />
        <div className="ws-sale-views"><SegmentedControl label={t.paying} value={view} onValueChange={(next) => setView(next as typeof view)} options={VIEWS.map((value) => ({ value, label: `${value === 'all' ? t.all : t.none} ${numbered(found.filter((each) => fits(each, 'view') && (value === 'all' || paidOf(each.pot) !== 'all')).length)}` }))} /></div>
        <FilterMenu count={Number(!!channel) + Number(!!since)} onClear={() => { setChannel(''); setSince('') }}>
          <FilterGroup name={t.channel} value={channel} onValueChange={setChannel} options={has.map((value) => ({ value, label: channelWords(value, lang), count: many(value) }))} />
          <FilterGroup name={t.when} value={since} onValueChange={(value) => setSince(value as typeof since)} options={(['today', 'week', 'month'] as const).map((value) => ({ value, label: t[value] }))} />
        </FilterMenu>
      </div>
      {!rows.length ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={reset}>{t.clear}</Button>} />
        : <DataTable<Sale> key={JSON.stringify([q, view, channel, since])} pageSize={PAGE_SIZE} pageControls={pageControls} label={t.bills} columns={columns} rows={rows} rowKey={(each) => each.id} columnFilters={false} state="ready" onOpen={(each) => go('orders', 'bills', each.id)} activeKey={one?.id ?? null} />}
      <Opened open={!!one} onClose={() => go('orders', 'bills')} title={last ? fill(slip ? t.slip : t.bill, { n: last.number }) : ''}>{one ? slip && one.of === 'order' ? <SlipOpen key={`${one.id} back`} sale={one} /> : <BillOpen key={one.id} sale={one} /> : last ? <BillOpen key={last.id} sale={last} /> : null}</Opened>
    </div>
  )
}
