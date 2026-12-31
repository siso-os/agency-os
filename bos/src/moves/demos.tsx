// origin: siso build. Every edge case of the board and the ordered list, from made-up work.
import { Boxes, Leaf, PackageCheck, Truck } from 'lucide-react'
import { useState } from 'react'
import { formatMoney } from '@siso-blocks/ui'
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { PEOPLE } from '../pictures/index.ts'
import { SortList, type SortListProps, type SortRow } from './sort-list.tsx'
import { StageBoard, type StageBoardProps, type StageCard } from './stage-board.tsx'
import { placed } from './lift.ts'

const nothing = () => {}, face = (name: string) => PEOPLE.find((one) => one.name === name)?.url
const stages = () => [{ id: 'new', label: w('Mới hỏi', 'New'), tone: 'quiet' as const }, { id: 'quote', label: w('Đã báo giá', 'Quoted'), tone: 'info' as const, limit: 3 }, { id: 'making', label: w('Đang làm', 'Making'), tone: 'warn' as const }, { id: 'done', label: w('Đã giao', 'Delivered'), tone: 'ok' as const, folded: true }]
const cards = (): StageCard[] => [
  { id: 'a', stage: 'new', title: w('Hoa cưới, 12 bàn', 'Wedding flowers, 12 tables'), line: 'Priya Nair', who: 'Hana Le', photo: face('florist'), value: 18_400_000, due: { text: w('16 thg 1', '16 Jan') }, tags: [w('Cưới', 'Wedding')] }, { id: 'b', stage: 'new', title: w('Vòng hoa cửa hàng', 'Shopfront garland'), line: 'North Quay Hotel', who: 'Tom Ito', photo: face('driver'), value: 4_200_000, due: { text: w('Mai', 'Tomorrow'), tone: 'warn' } }, { id: 'c', stage: 'new', title: w('Giỏ quà cuối năm', 'Year-end hampers'), line: 'Lantern Books', who: 'Sam Osei', value: 9_600_000 },
  { id: 'd', stage: 'quote', title: w('Hoa sảnh, mỗi thứ Hai', 'Lobby flowers, every Monday'), line: 'Harbour Goods', who: 'Hana Le', photo: face('florist'), value: 26_000_000, due: { text: w('Trễ 2 ngày', '2 days late'), tone: 'crit' } }, { id: 'e', stage: 'quote', title: w('Bó hoa khai trương', 'Opening day bouquets'), line: 'Pine Hill Nursery', who: 'Zoe Okafor', value: 6_800_000, due: { text: w('28 thg 12', '28 Dec') } },
  { id: 'f', stage: 'making', title: w('Hoa bàn tiệc công ty', 'Company dinner centrepieces'), line: 'Quay Street Studio', who: 'Tom Ito', photo: face('driver'), value: 12_300_000, locked: w('Chờ duyệt giảm giá', 'Waiting for a discount to be approved') },
  ...['g', 'h', 'i'].map((id, i): StageCard => ({ id, stage: 'done', title: `${w('Đơn', 'Order')} ${1040 + i}`, value: 3_100_000 })),
]
const board = defineDemo<StageBoardProps>({ id: 'stage-board', Component: StageBoard,
  Live: function Live({ base }) { const [all, setAll] = useState(base.cards); return <StageBoard {...base} cards={all} onMove={(card, to, before) => setAll((now) => { const ids = placed(now.map((one) => one.id), card.id, before); return ids.map((id) => { const one = now.find((x) => x.id === id)!; return id === card.id ? { ...one, stage: to } : one }) })} /> },
  cases: () => around<StageBoardProps>({ stages: stages(), cards: cards(), sum: (value) => formatMoney(value), onMove: nothing, onOpen: nothing, onAdd: nothing, mayMove: (card, to) => (card.stage === 'new' && to === 'done' ? w('Báo giá trước đã', 'It needs a quote first') : true) }, {
    longText: { stages: stages().map((stage) => ({ ...stage, label: LONG_NAME })), cards: cards().map((card) => ({ ...card, title: LONG_NAME, line: LONG_PERSON, tags: [LONG_NAME] })) }, huge: { cards: cards().map((card) => ({ ...card, value: HUGE })) }, negative: { cards: cards().map((card) => ({ ...card, value: NEGATIVE })) }, zero: { cards: [] },
    manyItems: { cards: many(10_000, (i) => ({ id: `c${i}`, stage: ['new', 'quote', 'making', 'done'][i % 4]!, title: `${w('Đơn', 'Order')} ${i + 1}`, value: i * 1000 })) }, rtl: { cards: cards().map((card) => ({ ...card, title: RTL_NAME, line: RTL_NAME })) },
  }) })
const rows = (): SortRow[] => [
  { id: '1', icon: <Leaf />, title: w('Cắm hoa bàn tiệc', 'Make the centrepieces'), line: w('12 bàn, trước 10:00', '12 tables, before 10:00'), mark: { text: w('Gấp', 'Urgent'), tone: 'crit' } }, { id: '2', icon: <PackageCheck />, title: w('Đóng giỏ quà', 'Pack the hampers'), line: 'Lantern Books', mark: { text: w('Hôm nay', 'Today'), tone: 'info' } }, { id: '3', icon: <Truck />, title: w('Giao vòng hoa', 'Deliver the garland'), line: 'North Quay Hotel' }, { id: '4', icon: <Boxes />, title: w('Đếm kho giấy gói', 'Count the wrapping paper'), line: w('Kho sau', 'Back room') },
]
const sort = defineDemo<SortListProps>({ id: 'sort-list', Component: SortList, cases: () => around<SortListProps>({ rows: rows(), onSort: nothing, numbered: true, toTop: true }, {
  empty: { rows: [], status: undefined }, longText: { rows: [{ id: 'x', who: LONG_PERSON, title: LONG_NAME, line: LONG_NAME, mark: { text: LONG_NAME } }, ...rows()] }, huge: { rows: rows().map((row) => ({ ...row, value: formatMoney(HUGE), mark: undefined })) }, negative: { rows: rows().map((row) => ({ ...row, value: formatMoney(NEGATIVE), mark: undefined })) }, zero: { rows: rows().slice(0, 1) }, manyItems: { rows: many(10_000, (i) => ({ id: `r${i}`, title: `${w('Việc', 'Job')} ${i + 1}` })) }, rtl: { rows: rows().map((row) => ({ ...row, title: RTL_NAME })) },
}) })
export const MOVES_DEMOS: BankDemo<any>[] = [board, sort]
