// origin: siso build (kit2-running). The control parts' entries in the bank's catalogue. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/control'
export const CONTROL_ENTRIES: BankEntry[] = [
  {
    id: 'health-page', name: 'HealthPage', job: 'control',
    summary: 'Plain-words status page ranking faults first, giving each business part its own last proof of life, never marking unknown as green, and naming who is fixing what.',
    use_when: ['Admin status page, morning operations check, integration health view'],
    avoid_when: ['A single inline job chip (use JobStatus)'],
    origin: 'siso build (kit2-running); isolated checks, unknown-never-green, and fault-first escalation ranking.',
    files: [`${dir}/health-page.tsx`, `${dir}/health-core.ts`, `${dir}/control.css`],
  },
  {
    id: 'offline-banner', name: 'OfflineBanner', job: 'control',
    summary: 'Non-overlapping banner for offline, reconnecting with exponential backoff, and back online with sent count, plus optional screen wake-lock notice.',
    use_when: ['Mobile and POS shells, live checklists, field apps'],
    avoid_when: ['A single failed section inside a page (use BosFrame offline status)'],
    origin: 'siso build (kit2-running); safe-area offset and grace-period backoff rules.',
    files: [`${dir}/offline-banner.tsx`, `${dir}/control-core.ts`, `${dir}/control.css`],
  },
  {
    id: 'alert-card', name: 'AlertCard', job: 'control',
    summary: 'One operational fault sorted into fixes itself, machine, assistant, or person, with one decisive action and a visible count when it comes back.',
    use_when: ['Alert queues, ops triage, staff escalation lists'],
    avoid_when: ['Marketing notices or passive tips'],
    origin: 'siso build (kit2-running); four-class alert remedy ownership (self-heals never pages humans).',
    files: [`${dir}/alert-card.tsx`, `${dir}/control-core.ts`, `${dir}/control.css`],
  },
  {
    id: 'timesheet', name: 'Timesheet', job: 'control',
    summary: 'One week per person refusing over 24 hours in any day, freezing the rate and total on submit, and requiring a reason when sent back.',
    use_when: ['Staff timesheets, weekly payroll review, contractor hours'],
    avoid_when: ['Single shift appointment calendars (use DayAgenda)'],
    origin: 'siso build (kit2-running); 24h daily cap and submit-time rate snapshot with unlock on reject.',
    files: [`${dir}/timesheet.tsx`, `${dir}/timesheet-core.ts`, `${dir}/control.css`],
  },
  {
    id: 'ledger', name: 'Ledger', job: 'control',
    summary: 'Append-only double-entry accounting book: never edited or deleted, only reversed, always balanced, showing the hash-chain verification seal.',
    use_when: ['Financial audit trails, journal books, settlement ledgers'],
    avoid_when: ['Mutable draft shopping carts or estimates'],
    origin: 'shape from siso:audit-chain (packages/ui/ours/audit-chain), written again on --sys roles.',
    files: [`${dir}/ledger.tsx`, `${dir}/ledger-core.ts`, `${dir}/control.css`],
  },
  {
    id: 'checks-panel', name: 'ChecksPanel', job: 'control',
    summary: 'Rule-driven pre-send checklist grouping blockers and warnings with rule sources and one-tap fixes.',
    use_when: ['Before sending an invoice, completing a sale, or approving a release'],
    avoid_when: ['Simple single-input validation errors'],
    origin: 'shape from siso:checks-panel (packages/ui/ours/checks-panel), MIT-style internal reuse, adapted with per-check fix actions.',
    files: [`${dir}/checks-panel.tsx`, `${dir}/checks-core.ts`, `${dir}/control.css`],
  },
  {
    id: 'spend-meter', name: 'SpendMeter', job: 'control',
    summary: 'Money or credits spent against a cap with a clear line stating what happens at the cap; a zero cap shows immediately blocked.',
    use_when: ['AI token budgets, SMS credit allowances, monthly spend limits'],
    avoid_when: ['Revenue goals without a hard stop'],
    origin: 'siso build (kit2-running); mid-turn spend cap guard.',
    files: [`${dir}/spend-meter.tsx`, `${dir}/control-core.ts`, `${dir}/control.css`],
  },
]
