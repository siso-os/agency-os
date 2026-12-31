// origin: siso build. Every edge case of the page parts, on made-up work.
import { Check, FileText, KeyRound, Trash2, Truck, Users, Wallet } from 'lucide-react'
import { Button, StatusBadge, formatMoney, formatMoneyShort, type Column } from '@siso-blocks/ui'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, HUGER, LONG_NAME, LONG_PRODUCT, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { StageMark } from '../frame/stage-flow.tsx'
import { around } from '../game/demos.tsx'
import { DayHero, type DayHeroProps } from './day-hero.tsx'
import { FigureRow, type FigureCell, type FigureRowProps } from './figure-row.tsx'
import { WorkQueue, type WorkQueueProps, type WorkRow } from './work-queue.tsx'
import { WorkList, type WorkListProps } from './work-list.tsx'

const hero = defineDemo<DayHeroProps>({ id: 'day-hero', Component: DayHero, cases: () => around<DayHeroProps>({
  title: w('Chào buổi sáng, An', 'Good morning, An'), date: w('Thứ Tư, 23 tháng 12', 'Wednesday 23 December'),
  lines: [{ id: 'late', count: 2, label: w('việc trễ', 'late'), tone: 'crit', href: '#late' }, { id: 'yes', count: 3, label: w('chờ bạn duyệt', 'wait for your yes'), href: '#yes' }, { id: 'due', count: 5, label: w('đến hạn tuần này', 'due this week'), href: '#due' }],
}, {
  readOnly: { actions: <Button>{w('Tạo mới', 'New')}</Button> }, longText: { title: w(`Chào buổi sáng, ${LONG_NAME}`, `Good morning, ${LONG_NAME}`) }, huge: { lines: [{ id: 'late', count: 1_234_567, label: w('việc trễ', 'late'), tone: 'crit' }] },
  zero: { lines: [{ id: 'late', count: 0, label: 'late' }] }, manyItems: { lines: many(12, (i) => ({ id: `${i}`, count: i, label: w(`loại ${i}`, `kind ${i}`) })) }, rtl: { title: RTL_NAME },
}) })

const cells = (): FigureCell[] => [
  { id: 'owed', label: w('Khách còn nợ', 'Customers owe'), value: formatMoneyShort(52_400_00), icon: <Wallet />, note: w('trên 11 đơn', 'across 11 rentals'), part: { have: 11, of: 14 }, href: '#owed' },
  { id: 'out', label: w('Đang ở ngoài', 'Out now'), value: '4', icon: <Truck />, note: w('trên 11 xe', 'of 11 vehicles'), part: { have: 4, of: 11 }, href: '#out' },
  { id: 'ready', label: w('Sẵn sàng', 'Ready to go'), value: '3', icon: <KeyRound />, note: w('trên 11 xe', 'of 11 vehicles'), part: { have: 3, of: 11 }, tone: 'ok' },
  { id: 'late', label: w('Quá hạn trả', 'Overdue back'), value: '2', icon: <FileText />, note: w('trên 14 đơn', 'of 14 rentals'), part: { have: 2, of: 14 }, tone: 'crit' },
]
const figures = defineDemo<FigureRowProps>({ id: 'figure-row', Component: FigureRow, cases: () => around<FigureRowProps>({ figures: cells() }, {
  longText: { figures: cells().map((c) => ({ ...c, label: LONG_PRODUCT, note: LONG_NAME })) }, huge: { figures: cells().map((c) => ({ ...c, value: formatMoney(HUGER) })) }, negative: { figures: [{ ...cells()[0]!, value: formatMoney(NEGATIVE) }, ...cells().slice(1)] },
  zero: { figures: cells().map((c) => ({ ...c, value: '0', part: { have: 0, of: 0 } })) }, manyItems: { figures: many(8, (i) => ({ ...cells()[i % 4]!, id: `f${i}` })) }, rtl: { figures: [{ ...cells()[0]!, label: RTL_NAME }] },
}) })

const rows = (): WorkRow[] => [
  { id: '1', title: 'Harbour Cafe', note: w('DT-0012 · Trả xe', 'R-0012 · Return'), icon: <KeyRound />, day: '2026-12-21', days: -2, state: <StageMark name={w('Đang thuê', 'Out')} share={.5} />, href: '#1' },
  { id: '2', title: 'Marcus Bell', note: w('DT-0014 · Giao xe', 'R-0014 · Hand over'), icon: <Truck />, day: '2026-12-23', days: 0, time: '14:30', state: <StageMark name={w('Đã chốt', 'Booked')} share={.25} />, href: '#2' },
  { id: '3', title: 'Priya Nair', note: w('DT-0015 · Giao xe', 'R-0015 · Hand over'), icon: <Truck />, day: '2026-12-23', days: 0, time: '09:00', late: true, state: <StageMark name={w('Đã chốt', 'Booked')} share={.25} />, href: '#3' },
  { id: '4', title: 'Oakwood School', note: w('HD-0031 · Hạn trả tiền', 'INV-0031 · Payment due'), icon: <Wallet />, day: '2026-12-24', days: 1, state: <StageMark name={w('Đã gửi', 'Sent')} share={.6} />, href: '#4' },
  { id: '5', title: 'Lucia Marin', note: w('DT-0016 · Trả xe', 'R-0016 · Return'), icon: <KeyRound />, day: '2026-12-28', days: 5, state: <StageMark name={w('Đang thuê', 'Out')} share={.5} />, href: '#5' },
]
const queue = defineDemo<WorkQueueProps>({ id: 'work-queue', Component: WorkQueue, cases: () => around<WorkQueueProps>({ rows: rows() }, {
  readOnly: { rows: rows().map((r) => ({ ...r, action: <Button size="sm">{w('Xong', 'Done')}</Button> })) }, longText: { rows: rows().map((r) => ({ ...r, title: LONG_NAME, note: LONG_PRODUCT })) }, huge: { rows: rows().map((r) => ({ ...r, days: -12_345 })) }, zero: { rows: [] },
  manyItems: { rows: ((base) => many(10_000, (i) => ({ ...base[i % 5]!, id: `r${i}` })))(rows()) }, rtl: { rows: rows().map((r) => ({ ...r, title: RTL_NAME })) },
}) })

interface Rental { id: string; who: string; stage: string; owed: number; branch: string }
const NAMES = ['Harbour Cafe', 'Marcus Bell', 'Priya Nair', 'Oakwood School', 'Lucia Marin', 'Sam Osei', 'North Pier Hotel', 'Tom Ito']
const rentals = (n = 24): Rental[] => many(n, (i) => ({ id: `R-${String(1000 + i)}`, who: NAMES[i % NAMES.length]!, stage: [w('Đang thuê', 'Out'), w('Đã chốt', 'Booked'), w('Đã trả', 'Returned')][i % 3]!, owed: (i % 5) * 1250_00, branch: [w('Bến cảng', 'Harbour'), w('Ga tàu', 'Station')][i % 2]! }))
const columns = (): Column<Rental>[] => [
  { id: 'who', header: w('Khách', 'Customer'), sortable: true, cell: (r) => <b>{r.who}</b> }, { id: 'id', header: w('Mã', 'Code'), sortable: true, phone: 'sub' },
  { id: 'stage', header: w('Trạng thái', 'Stage'), sortable: true, cell: (r) => <StageMark name={r.stage} />, phone: 'sub' }, { id: 'branch', header: w('Chi nhánh', 'Branch'), sortable: true, priority: 2 },
  { id: 'owed', header: w('Còn nợ', 'Owes'), numeric: true, sortable: true, phone: 'end', cell: (r) => (r.owed ? formatMoney(r.owed) : <StatusBadge tone="ok">{w('Đủ', 'Paid')}</StatusBadge>) },
]
const list = defineDemo<WorkListProps<Rental>>({ id: 'work-list', Component: WorkList, cases: () => around<WorkListProps<Rental>>({
  rows: rentals(), columns: columns(), rowKey: (r) => r.id, label: w('Đơn thuê', 'Rentals'), pageSize: 8,
  facets: [{ id: 'stage', name: w('Trạng thái', 'Stage'), of: (r) => r.stage }, { id: 'branch', name: w('Chi nhánh', 'Branch'), of: (r) => r.branch }],
  bulk: [{ id: 'close', label: w('Đóng đơn', 'Close'), icon: <Check />, run: () => {} }, { id: 'give', label: w('Giao cho', 'Assign'), icon: <Users />, run: () => {} }, { id: 'drop', label: w('Xoá', 'Delete'), icon: <Trash2 />, danger: true, run: () => {} }],
}, {
  longText: { rows: rentals(6).map((r) => ({ ...r, who: LONG_NAME })) }, huge: { rows: rentals(6).map((r) => ({ ...r, owed: HUGE })) }, negative: { rows: rentals(6).map((r) => ({ ...r, owed: NEGATIVE })) }, zero: { rows: [], none: { title: w('Chưa có đơn nào', 'No rentals yet') } },
  manyItems: { rows: rentals(10_000) }, rtl: { rows: rentals(6).map((r) => ({ ...r, who: RTL_NAME })) },
}) })
export const PAGES_DEMOS: import('../core/types.ts').BankDemo<any>[] = [hero, figures, queue, list]
