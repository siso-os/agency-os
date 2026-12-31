// origin: siso build (handover). Bank catalogue entries for the five handover parts. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

const css = 'bos/src/handover/handover.css'
const files = (id: string) => [`bos/src/handover/${id}.tsx`, 'bos/src/handover/engine.ts', css]

export const HANDOVER_ENTRIES: BankEntry[] = [
  {
    id: 'owner-queue',
    name: 'OwnerQueue',
    job: 'ai',
    summary: 'Everything stuck on the owner, oldest and dearest first, answered in place with J/K/Y/N and an 8-second undo window. Never claims all clear while a source failed.',
    use_when: ['An owner home screen showing only what they must unblock.', 'Pairing pending decisions with a weekly manual-vs-helper meter.'],
    avoid_when: ['General dated team tasks: WorkQueue.'],
    origin: 'siso build (handover): ranked owner queue with blind-spot honesty and keyboard triage',
    files: files('owner-queue'),
  },
  {
    id: 'dry-run',
    name: 'DryRun',
    job: 'ai',
    summary: 'Replays a pure judge(row, limits) over real past rows before switching an automation on, showing finished alone, grouped ask reasons, and mismatches with what people did.',
    use_when: ['Before turning on any auto-approve, auto-match, or refund rule.'],
    avoid_when: ['Live logs of actions already executed: HelperLog.'],
    origin: 'siso build (handover): zero-side-effect dry-run preview with live limit slider',
    files: files('dry-run'),
  },
  {
    id: 'ai-limits',
    name: 'AiLimits',
    job: 'ai',
    summary: 'One line per kind of work with three places to put it (helper alone, manager, owner only), money bounds, live plain-word impact preview, and locked kinds with reasons.',
    use_when: ['Governance screen where an owner sets what AI helpers may do alone.'],
    avoid_when: ['Single one-off proposal approval: ActionCard.'],
    origin: 'siso build (handover): three-tier delegation matrix with plain-word diff preview',
    files: files('ai-limits'),
  },
  {
    id: 'action-card',
    name: 'ActionCard',
    job: 'ai',
    summary: 'A helper asks to do one thing in plain business words with unmatched numbers marked, before/after diff via ChangeApproval, visible expiry countdown, and partial-undo reporting.',
    use_when: ['Any single AI action waiting on human confirmation with expiring validity and undo window.'],
    avoid_when: ['Full multi-step run traces: AgentPlan.'],
    origin: 'siso build (handover): expiring action card with deterministic checkNumbers and partial undo',
    files: files('action-card'),
  },
  {
    id: 'helper-log',
    name: 'HelperLog',
    job: 'ai',
    summary: 'Day-grouped log of what helpers did with cost, confidence, who allowed it, live undo buttons, filters, and a stale-proposals band with one-key close-all.',
    use_when: ['Reviewing autonomous helper activity over the last days and clearing dead proposals.'],
    avoid_when: ['Choosing automation limits: AiLimits.'],
    origin: 'siso build (handover): daily helper audit log with stale-proposal cleanup band',
    files: files('helper-log'),
  },
]
