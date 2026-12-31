// origin: siso build (x50-bank). The operations components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/ops'
export const OPERATIONS_ENTRIES: BankEntry[] = [
  {
    id: 'sla-timer', name: 'SlaTimer', job: 'operations',
    summary: 'Time left on a promise as one chip: ok while there is time, warn in the last quarter, crit once late; paused says so and stops ticking.',
    use_when: ['Warranty and repair tickets, quote replies, delivery windows, approvals waiting'],
    avoid_when: ['A date with no promise behind it (use formatVnDate)'],
    origin: 'No hub hit for "sla timer"; component library TaskLater.tsx (due and moved-from, pattern only); built on the kit.',
    files: [`${dir}/sla-timer.tsx`, `${dir}/ops.css`],
  },
  {
    id: 'job-status', name: 'JobStatus', job: 'operations',
    summary: 'One outbox job as a chip: queued, sending (the only one that moves), sent, failed with the next retry, or given up; the last error on hover and Gửi lại.',
    use_when: ['Anything that leaves the system: Zalo messages, e-invoices, emails, webhooks'],
    avoid_when: ['a partner\'s document states (use the kit\'s StateChip)'],
    origin: 'AGENTS.md rule 2 (the outbox); component library task-completion.ts (delayed queue, pattern only); the kit\'s StatusBadge ladder.',
    files: [`${dir}/job-status.tsx`, `${dir}/ops.css`],
  },
  {
    id: 'outbox-list', name: 'OutboxList', job: 'operations',
    summary: 'Every job waiting to leave the system, one row each (channel, recipient, time, JobStatus), filtered by state, 10.000 a page at a time.',
    use_when: ['An admin view of the outbox, a module\'s "sent" tab, a customer\'s message history'],
    avoid_when: ['Chat (use the kit\'s ChatThread)'],
    origin: 'component library SubmissionsTable.tsx (queue table, pattern only); the kit\'s SegmentedControl.',
    files: [`${dir}/outbox-list.tsx`, `${dir}/ops.css`],
  },
  {
    id: 'day-agenda', name: 'DayAgenda', job: 'operations',
    summary: 'One day\'s appointments in time order with a now line, overlaps marked, who and where under each.',
    use_when: ['Showroom visits, installs, warranty pick-ups, a staff member\'s day'],
    avoid_when: ['A month at a glance (use the kit\'s CalendarHeat or a calendar)'],
    origin: 'component library TaskViews.tsx (TaskCalendar, pattern only); hub calendars are rung 3 (rated), idea only.',
    files: [`${dir}/day-agenda.tsx`, `${dir}/ops.css`],
  },
  {
    id: 'route-stops', name: 'RouteStops', job: 'operations',
    summary: 'A delivery route as numbered stops (address, ETA, cash to collect, done/next/not yet/failed) with progress and the total to collect.',
    use_when: ['Driver\'s phone, dispatcher\'s drawer, end-of-day COD reconciliation'],
    avoid_when: ['Planning routes on a map (no map library in the bank)'],
    origin: 'No hub or library route component; built on the kit (Money, StatusBadge tones).',
    files: [`${dir}/route-stops.tsx`, `${dir}/ops.css`],
  },
  {
    id: 'plan-timeline', name: 'PlanTimeline', job: 'operations',
    summary: 'Gantt timeline with milestones, undated work, zoom, keyboard and touch edits, dependency lines and explicit conflict fixes.',
    use_when: ['Project schedules, hiring steps or show production with linked dates'],
    avoid_when: ['One day of timed appointments (use DayAgenda)'],
    origin: 'SISO calendar hold gesture. Interaction reference https://www.kibo-ui.com/components/gantt (MIT), original implementation.',
    files: [`${dir}/plan-timeline.tsx`, `${dir}/plan-days.ts`, `${dir}/plan-tools.tsx`, `${dir}/use-plan-grip.ts`, `${dir}/plan-timeline.css`],
  },
]
