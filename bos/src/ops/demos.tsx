// origin: siso build (x50-bank). Every edge case of the operations components (made-up data, core/fixtures.ts).
import { useState } from 'react'
import { moveMilestones, travel } from './plan-days.ts'
import { PlanTimeline, type PlanTimelineProps } from './plan-timeline.tsx'
import { around } from '../game/demos.tsx'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, NEGATIVE, NOW, RTL_NAME, DAY, PEOPLE, many } from '../core/fixtures.ts'
import { SlaTimer, type SlaTimerProps } from './sla-timer.tsx'
import { JobStatus, type JobStatusProps } from './job-status.tsx'
import { OutboxList, type OutboxJob, type OutboxListProps } from './outbox-list.tsx'
import { DayAgenda, type AgendaEvent, type DayAgendaProps } from './day-agenda.tsx'
import { RouteStops, type RouteStop, type RouteStopsProps } from './route-stops.tsx'

const retry = () => {}

const sla: SlaTimerProps = { due: '2026-11-09T12:45:00+07:00', startedAt: '2026-11-08T12:45:00+07:00', now: NOW, onRetry: retry }
const slaTimer = defineDemo<SlaTimerProps>({
  id: 'sla-timer',
  Component: SlaTimer,
  cases: () => ({
    ready: { ...sla, due: '2026-11-10T09:00:00+07:00' },
    loading: { ...sla, status: 'loading' },
    empty: { ...sla, status: 'empty', why: w('Phiếu chưa có hạn xử lý.', 'The ticket has no deadline yet.') },
    error: { ...sla, status: 'error' },
    stale: { ...sla, status: 'stale', why: w('Đồng hồ máy chưa khớp giờ máy chủ.', 'The device clock is not in sync with the server.') },
    offline: { ...sla, status: 'offline' },
    forbidden: { ...sla, status: 'forbidden' },
    readOnly: { ...sla, readOnly: true, paused: true },
    longText: { ...sla, due: '2027-02-14T09:00:00+07:00' },
    huge: { ...sla, due: '2029-11-09T10:30:00+07:00' },
    negative: { ...sla, due: '2026-11-06T08:00:00+07:00' },
    zero: { ...sla, due: NOW },
    manyItems: sla,
    rtl: sla,
    narrow: { ...sla, due: '2026-11-09T11:00:00+07:00' },
  }),
})

const job: JobStatusProps = { state: 'failed', attempts: 2, maxAttempts: 5, nextAt: '2026-11-09T10:45:00+07:00', error: 'Zalo OA: 429 Too Many Requests', onResend: retry, onRetry: retry }
const jobStatus = defineDemo<JobStatusProps>({
  id: 'job-status',
  Component: JobStatus,
  cases: () => ({
    ready: job,
    loading: { ...job, status: 'loading' },
    empty: { ...job, status: 'empty', why: w('Chưa gửi lần nào.', 'Not sent yet.') },
    error: { ...job, status: 'error' },
    stale: { ...job, state: 'sending', status: 'stale', why: w('Trạng thái 2 phút trước.', 'State from 2 minutes ago.') },
    offline: { ...job, status: 'offline' },
    forbidden: { ...job, status: 'forbidden' },
    readOnly: { ...job, readOnly: true },
    longText: { ...job, error: `${LONG_NAME}: ${w('mã số thuế không khớp với cơ quan thuế', 'tax code does not match the tax office')}` },
    huge: { ...job, state: 'dead', attempts: 9_999, maxAttempts: 9_999 },
    negative: { ...job, state: 'dead', attempts: 5, maxAttempts: 5 },
    zero: { ...job, state: 'queued', attempts: 0, maxAttempts: 5 },
    manyItems: { ...job, state: 'sending', attempts: 1, maxAttempts: 5 },
    rtl: { ...job, state: 'sent', attempts: 1, maxAttempts: 5 },
    narrow: job,
  }),
})

const STATES = ['sent', 'queued', 'sending', 'failed', 'dead'] as const
const CHANNELS = ['zalo', 'email', 'sms', 'einvoice'] as const
const makeJob = (i: number, target?: string): OutboxJob => ({
  id: `j${i}`, channel: CHANNELS[i % 4]!, target: target ?? `${PEOPLE[i % PEOPLE.length]} · 09${String(10_000_000 + i).slice(-8)}`,
  createdAt: new Date(Date.parse(NOW) - i * 60_000).toISOString(), state: STATES[i % 5]!, attempts: i % 5 === 3 ? 2 : 1, maxAttempts: 5,
  nextAt: i % 5 === 3 ? '2026-11-09T10:45:00+07:00' : undefined, error: i % 5 >= 3 ? w('Bên nhận đang bận', 'The other side was busy') : undefined,
})
const JOBS = [
  ...many(6, (i) => makeJob(i)),
  { id: 'j-unclear', channel: 'einvoice' as const, target: 'lan.tran@harbourcafe.example', createdAt: new Date(Date.parse(NOW) - 420_000).toISOString(), state: 'unclear' as const, attempts: 1, maxAttempts: 3, lookupSupported: true, idempotent: false, error: w('Quá thời gian chờ phản hồi từ nhà cung cấp', 'No answer came back in time') },
  { id: 'j-refused', channel: 'email' as const, target: 'billing@oakwood-school.example', createdAt: new Date(Date.parse(NOW) - 600_000).toISOString(), state: 'dead' as const, attempts: 1, maxAttempts: 1, refused: true, refusalReason: w('Địa chỉ email này không tồn tại', 'This email address does not exist') },
]
const outbox: OutboxListProps = { jobs: JOBS, onResend: retry, onRetry: retry }
const outboxList = defineDemo<OutboxListProps>({
  id: 'outbox-list',
  Component: OutboxList,
  cases: () => ({
    ready: outbox,
    loading: { ...outbox, status: 'loading' },
    empty: { ...outbox, jobs: [], why: w('Mọi tin đã gửi xong. Tin mới sẽ hiện ở đây.', 'Everything has been sent. New messages show here.') },
    error: { ...outbox, status: 'error' },
    stale: { ...outbox, status: 'stale', why: w('Bộ gửi tin không trả lời 3 phút.', 'The sender has not answered for 3 minutes.') },
    offline: { ...outbox, status: 'offline' },
    forbidden: { ...outbox, status: 'forbidden' },
    readOnly: { ...outbox, readOnly: true },
    longText: { ...outbox, jobs: [makeJob(3, LONG_NAME), makeJob(4, LONG_PERSON), ...JOBS.slice(0, 3)] },
    huge: { ...outbox, jobs: many(60, (i) => makeJob(i)) },
    negative: { ...outbox, jobs: JOBS.filter((item) => item.state === 'failed' || item.state === 'dead') },
    zero: { ...outbox, jobs: JOBS.filter((item) => item.state === 'sent') },
    manyItems: { ...outbox, jobs: many(10_000, (i) => makeJob(i)) },
    rtl: { ...outbox, jobs: [makeJob(1, RTL_NAME), ...JOBS.slice(2, 5)] },
    narrow: outbox,
  }),
})

const EVENTS = (): AgendaEvent[] => [
  { id: 'e1', start: '08:30', end: '09:30', title: w('Khách xem bếp từ ở showroom', 'Customer views induction hobs in the showroom'), who: PEOPLE[1], place: 'Showroom Quận 3' },
  { id: 'e2', start: '09:00', end: '10:00', title: w('Lắp máy rửa bát', 'Install a dishwasher'), who: PEOPLE[2], place: '12 Nguyễn Trãi, Quận 1' },
  { id: 'e3', start: '11:00', end: '11:30', title: w('Nhận hàng bảo hành', 'Warranty pick-up'), who: PEOPLE[3] },
  { id: 'e4', start: '14:00', end: '15:30', title: w('Họp nhà cung cấp', 'Supplier meeting'), place: w('Phòng họp tầng 2', 'Meeting room, 2nd floor') },
]
const agenda = (): DayAgendaProps => ({ date: DAY, events: EVENTS(), now: '10:30', onOpen: retry, onRetry: retry })
const dayAgenda = defineDemo<DayAgendaProps>({
  id: 'day-agenda',
  Component: DayAgenda,
  cases: () => ({
    ready: agenda(),
    loading: { ...agenda(), status: 'loading' },
    empty: { ...agenda(), events: [], why: w('Hôm nay chưa có lịch hẹn. Khách đặt qua Zalo sẽ hiện ở đây.', 'No appointments today. Bookings from Zalo show here.') },
    error: { ...agenda(), status: 'error' },
    stale: { ...agenda(), status: 'stale', why: w('Lịch đồng bộ lúc 08:00.', 'Calendar synced at 08:00.') },
    offline: { ...agenda(), status: 'offline' },
    forbidden: { ...agenda(), status: 'forbidden' },
    readOnly: { ...agenda(), onOpen: undefined, readOnly: true },
    longText: { ...agenda(), events: [{ id: 'l1', start: '09:00', end: '10:00', title: LONG_NAME, who: LONG_PERSON, place: LONG_NAME }, ...EVENTS().slice(2)] },
    huge: { ...agenda(), events: many(40, (i) => ({ id: `h${i}`, start: `${String(7 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`, end: `${String(8 + Math.floor(i / 4)).padStart(2, '0')}:00`, title: `${w('Giao hàng', 'Delivery')} #${i + 1}`, who: PEOPLE[i % PEOPLE.length] })) },
    negative: { ...agenda(), now: '23:00' },
    zero: { ...agenda(), now: '00:00' },
    manyItems: { ...agenda(), events: many(10_000, (i) => ({ id: `m${i}`, start: `${String(Math.floor(i / 420) % 24).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`, end: `${String(Math.floor(i / 420) % 24).padStart(2, '0')}:59`, title: `${w('Cuộc gọi', 'Call')} #${i + 1}` })) },
    rtl: { ...agenda(), events: [{ id: 'r1', start: '09:00', end: '10:00', title: RTL_NAME, who: RTL_NAME }, ...EVENTS().slice(2)] },
    narrow: agenda(),
  }),
})

const STOPS = (): RouteStop[] => [
  { id: 's1', name: 'Nguyễn Văn An', address: '45 Lê Lợi, Phường Bến Nghé, Quận 1', eta: '08:40', state: 'done', cod: 1_250_000 },
  { id: 's2', name: 'Lê Thị Hồng', address: '210 Võ Văn Tần, Quận 3', eta: '09:15', state: 'failed', cod: 3_400_000 },
  { id: 's3', name: 'Phạm Minh Khoa', address: '8 Phan Xích Long, Phú Nhuận', eta: '10:05', state: 'next', cod: 780_000 },
  { id: 's4', name: 'Võ Thanh Hà', address: '17 Nguyễn Thị Thập, Quận 7', eta: '11:20', state: 'todo' },
]
const route = (): RouteStopsProps => ({ stops: STOPS(), onOpen: retry, onRetry: retry })
const routeStops = defineDemo<RouteStopsProps>({
  id: 'route-stops',
  Component: RouteStops,
  cases: () => ({
    ready: route(),
    loading: { ...route(), status: 'loading' },
    empty: { ...route(), stops: [], why: w('Chưa xếp đơn nào vào tuyến này.', 'No order is on this route yet.') },
    error: { ...route(), status: 'error' },
    stale: { ...route(), status: 'stale', why: w('Tài xế gửi vị trí 15 phút trước.', 'The driver last reported 15 minutes ago.') },
    offline: { ...route(), status: 'offline' },
    forbidden: { ...route(), status: 'forbidden' },
    readOnly: { ...route(), onOpen: undefined, readOnly: true },
    longText: { ...route(), stops: [{ ...STOPS()[0]!, name: LONG_NAME, address: LONG_NAME }, ...STOPS().slice(1)] },
    huge: { ...route(), stops: STOPS().map((stop) => ({ ...stop, cod: HUGE })) },
    negative: { ...route(), stops: STOPS().map((stop, i) => ({ ...stop, cod: i === 0 ? NEGATIVE : stop.cod })) },
    zero: { ...route(), stops: STOPS().map((stop) => ({ ...stop, cod: 0, state: 'todo' as const })) },
    manyItems: { ...route(), stops: many(10_000, (i) => ({ id: `m${i}`, name: PEOPLE[i % PEOPLE.length]!, address: `${i + 1} ${w('đường số', 'street no.')} ${i % 30}`, state: i < 120 ? 'done' as const : i === 120 ? 'next' as const : 'todo' as const, cod: (i % 7) * 150_000 })) },
    rtl: { ...route(), stops: [{ ...STOPS()[0]!, name: RTL_NAME, address: RTL_NAME }, ...STOPS().slice(1)] },
    narrow: route(),
  }),
})

const planTimeline = defineDemo<PlanTimelineProps>({
  id: 'plan-timeline', Component: PlanTimeline,
  cases: () => {
    const today = Date.parse(DAY) / 86_400_000
    const first = { id: 'photos', name: w('Chụp ảnh', 'Photography'), span: { from: today - 4, until: today + 3 }, progress: 55, milestones: [{ id: 'edit', day: DAY, name: w('Chọn ảnh', 'Select photos') }] }
    const next = { id: 'print', name: w('In thiệp', 'Print invitations'), span: { from: today + 1, until: today + 8 }, waitsFor: ['photos'] }
    return around<PlanTimelineProps>({ today, items: [first, next, { id: 'send', name: w('Gửi thiệp', 'Send invitations') }], onDates: retry, onLink: retry, onMilestones: retry }, {
      empty: { items: [] }, longText: { items: [{ ...first, name: LONG_NAME }, next] },
      zero: { items: [{ ...first, progress: 0 }] }, rtl: { items: [{ ...first, name: RTL_NAME }, next] },
      manyItems: { items: many(50, i => ({ ...first, id: String(i), name: PEOPLE[i % PEOPLE.length]! })) },
    })
  },
  Live: function Live({ base }) {
    const [items, set] = useState(base.items)
    return <PlanTimeline {...base} items={items} onDates={(id, span) => set(items.map(item => item.id === id ? { ...item, span, milestones: moveMilestones(item.milestones ?? [], travel(item.span, span)) } : item))}
      onMilestones={(id, milestones) => set(items.map(item => item.id === id ? { ...item, milestones } : item))}
      onLink={(id, source, remove) => set(items.map(item => item.id === id ? { ...item, waitsFor: remove ? item.waitsFor?.filter(key => key !== source) : [...item.waitsFor ?? [], source] } : item))} />
  },
})

export const OPERATIONS_DEMOS = [slaTimer, jobStatus, outboxList, dayAgenda, routeStops, planTimeline]
