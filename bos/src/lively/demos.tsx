// origin: siso build. Every edge case of the lively parts, from made-up work.
import { MessageCircle, Phone, Users } from 'lucide-react'
import { useState } from 'react'
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { GROUNDS, PEOPLE } from '../pictures/index.ts'
import { Arrival, type ArrivalProps } from './arrival.tsx'
import { DaySwitch, type DaySwitchProps } from './day-switch.tsx'
import { FolderCard, type FolderCardProps } from './folder-card.tsx'
import { LightSheet, type LightSheetProps } from './light-sheet.tsx'
import { Orb, type OrbProps } from './orb.tsx'
import { Showcase, type ShowcaseProps } from './showcase.tsx'
import { Stories, type StoriesProps } from './stories.tsx'

const nothing = () => {}, NOW = new Date('2026-12-23T14:05:00+07:00')
const face = (name: string) => PEOPLE.find((one) => one.name === name)?.url, ground = (name: string) => GROUNDS.find((one) => one.name === name)?.url
const orb = defineDemo<OrbProps>({ id: 'orb', Component: Orb,
  Live: function Live({ base }) { const order = ['idle', 'listening', 'thinking', 'speaking'] as const, [at, setAt] = useState(0); return <Orb {...base} state={order[at % 4]} level={at % 4 === 1 ? .5 : 0} onPress={() => setAt(at + 1)} /> },
  cases: () => around<OrbProps>({ state: 'idle', size: 96, words: true, onPress: nothing }, { longText: { words: LONG_NAME }, huge: { size: 260, state: 'speaking', level: 9 }, negative: { state: 'off', level: -3 }, zero: { size: 28, words: undefined, state: 'thinking' }, manyItems: { state: 'listening', level: .7 }, rtl: { words: RTL_NAME }, readOnly: { onPress: undefined } }) })
const day = defineDemo<DaySwitchProps>({ id: 'day-switch', Component: DaySwitch,
  Live: function Live({ base }) { const [dark, setDark] = useState(base.dark); return <DaySwitch {...base} dark={dark} onDark={setDark} /> },
  cases: () => around<DaySwitchProps>({ dark: false, onDark: nothing }, { huge: { size: 'lg', dark: true }, negative: { dark: true }, zero: { size: 'sm' } }) })
const arrival = defineDemo<ArrivalProps>({ id: 'arrival', Component: Arrival, cases: () => around<ArrivalProps>({
  title: w('Hoa cưới, 12 bàn', 'Wedding flowers, 12 tables'), left: '2026-12-23T13:20:00+07:00', due: '2026-12-23T14:35:00+07:00', now: NOW, timeZone: 'Asia/Ho_Chi_Minh', from: w('Tiệm hoa', 'The shop'), to: 'North Quay Hotel', stops: [{ id: 'a', label: 'Lantern Books' }, { id: 'b', label: 'Harbour Goods' }], who: { name: 'Tom Ito', photo: face('driver'), line: w('Xe van trắng', 'White van') }, actions: [{ id: 'call', label: w('Gọi Tom', 'Call Tom'), icon: <Phone />, onPick: nothing }, { id: 'say', label: w('Nhắn Tom', 'Message Tom'), icon: <MessageCircle />, onPick: nothing }],
}, {
  longText: { title: LONG_NAME, from: LONG_NAME, to: LONG_NAME, who: { name: LONG_PERSON, line: LONG_NAME } }, huge: { due: '2027-02-01T14:35:00+07:00' }, negative: { promised: '2026-12-23T14:10:00+07:00' }, zero: { arrived: '2026-12-23T14:02:00+07:00', stops: [], who: undefined, actions: [] }, manyItems: { stops: many(10_000, (i) => ({ id: `s${i}`, label: `${w('Điểm', 'Stop')} ${i + 1}` })) }, rtl: { title: RTL_NAME, from: RTL_NAME, to: RTL_NAME }, narrow: { due: '2026-12-23T13:50:00+07:00' },
}) })
const folder = defineDemo<FolderCardProps>({ id: 'folder-card', Component: FolderCard, cases: () => around<FolderCardProps>({ name: w('Hồ sơ khách hàng', 'Customer papers'), count: 48, note: w('sửa hôm qua', 'changed yesterday'), icon: <Users />, onOpen: nothing, inside: [{ id: 'a', label: 'Quote 1042' }, { id: 'b', picture: ground('plant nursery') }, { id: 'c', label: 'Invoice' }] }, {
  longText: { name: LONG_NAME, note: LONG_NAME, inside: [{ id: 'a', label: LONG_NAME }] }, huge: { count: HUGE, tone: 'warm' }, negative: { tone: 'grey', inside: [] }, zero: { count: 0, inside: [], tone: 'green' }, manyItems: { count: 10_000, inside: many(10_000, (i) => ({ id: `f${i}`, label: `F${i}` })) }, rtl: { name: RTL_NAME },
}) })
const show = defineDemo<ShowcaseProps>({ id: 'showcase', Component: Showcase, cases: () => around<ShowcaseProps>({ onOpen: nothing, items: [{ id: 'a', name: 'Hana Le', line: w('Cắm hoa, mười hai năm', 'Florist, twelve years'), picture: face('florist') }, { id: 'b', name: 'Tom Ito', line: w('Giao hàng', 'Deliveries'), picture: face('driver'), tag: w('Mới', 'New') }, { id: 'c', name: 'Priya Nair', line: w('Hợp đồng', 'Contracts'), picture: face('lawyer') }, { id: 'd', name: 'Marcus Bell', line: w('Sổ sách', 'The books'), picture: face('accountant') }, { id: 'e', name: 'Zoe Okafor', line: w('Thiết kế', 'Design'), picture: face('designer') }] }, {
  empty: { items: [], status: undefined }, longText: { items: [{ id: 'a', name: LONG_PERSON, line: `${LONG_NAME} ${LONG_NAME}`, picture: face('florist') }, { id: 'b', name: LONG_NAME }] }, zero: { items: [{ id: 'a', name: 'Hana Le', picture: face('florist') }] }, manyItems: { items: many(10_000, (i) => ({ id: `p${i}`, name: `${w('Món', 'Item')} ${i + 1}` })), current: 'p5000' }, rtl: { items: [{ id: 'a', name: RTL_NAME, line: RTL_NAME }, { id: 'b', name: RTL_NAME }, { id: 'c', name: RTL_NAME }] },
}) })
const pages = () => [{ id: '1', picture: ground('plant nursery'), title: w('Cây mới về sáng nay', 'New plants in this morning'), text: w('Ba mươi chậu trầu bà, còn đủ mọi cỡ.', 'Thirty pothos, every size still here.'), action: { label: w('Xem kho', 'See the stock'), href: '#stock' } }, { id: '2', picture: ground('harbour'), title: w('Giao xong trước chín giờ', 'All delivered before nine') }]
const stories = defineDemo<StoriesProps>({ id: 'stories', Component: Stories, cases: () => around<StoriesProps>({ stories: [{ id: 'a', name: w('Tiệm Bến Nghé', 'Quay Street'), photo: face('florist'), when: w('2 giờ trước', '2 hours ago'), pages: pages() }, { id: 'b', name: 'Tom Ito', photo: face('driver'), pages: pages() }, { id: 'c', name: 'Pine Hill', photo: face('mechanic'), pages: pages() }, { id: 'd', name: 'Sam Osei', seen: true, pages: pages() }] }, {
  empty: { stories: [], status: undefined }, longText: { stories: [{ id: 'a', name: LONG_NAME, pages: [{ id: '1', title: LONG_NAME, text: LONG_NAME }] }] }, zero: { stories: [{ id: 'a', name: 'Sam Osei', pages: [] }], status: undefined }, manyItems: { stories: many(10_000, (i) => ({ id: `s${i}`, name: `${w('Tiệm', 'Shop')} ${i + 1}`, pages: pages() })) }, rtl: { stories: [{ id: 'a', name: RTL_NAME, pages: pages() }] },
}) })
const light = defineDemo<LightSheetProps>({ id: 'light-sheet', Component: LightSheet, cases: () => around<LightSheetProps>({ title: w('Tiệm Bến Nghé', 'Quay Street') }, { longText: { title: LONG_NAME }, zero: { title: undefined }, rtl: { title: RTL_NAME } }) })
export const LIVELY_DEMOS: BankDemo<any>[] = [orb, day, arrival, folder, show, stories, light]
