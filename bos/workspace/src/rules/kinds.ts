// origin: siso build. The kinds of data Automations keeps (`rule`, `ran`) and the tiny facts the first page needs.
import type { Repeat } from '@siso-blocks/bos'
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { Test } from '../base/model.ts'

/** Closed vocabulary shared with the factory. Only field bindings travel, never examples or executable text. */
export function rulePlan(ruleId: unknown) {
  const header = { schema: 'agency-os.compiled-rule/1', opVersion: 1, schemaVersion: 1, policyVersion: 1 } as const
  const save = { do: 'set', field: 'note' } as const
  if (ruleId === 'status-note') return {
    ...header, ruleId, inputSchema: { name: 'text', state: 'choice' },
    branches: ['todo', 'doing', 'done'],
    ops: [{ do: 'status', name: 'name', state: 'state' }, save],
  } as const
  if (ruleId === 'cash-invoice-delta') return {
    ...header, ruleId, inputSchema: { cashMinor: 'number', invoiceMinor: 'number' },
    branches: ['short', 'matched', 'over'],
    ops: [{ do: 'subtract', left: 'cashMinor', right: 'invoiceMinor' }, save],
  } as const
  return null
}
export type RulePlan = NonNullable<ReturnType<typeof rulePlan>>
export type CompiledRule = RulePlan & { readonly sealSha256: string }
export type CompiledResult = { status: 'done'; branch: string } | { status: 'rejected' | 'denied' | 'needs_decision' | 'already_ran' }

/** Same pure operation at review and at replay. Reconciliation uses nonnegative integer minor units. */
export function draftNote(plan: RulePlan, input: Record<string, unknown>) {
  const op = plan.ops[0]
  if (op.do === 'status') {
    const name = input[op.name], state = input[op.state]
    if (typeof name !== 'string' || !name.trim() || typeof state !== 'string' || !plan.branches.some(one => one === state)) return
    return { branch: state, note: `${name.trim()} — ${state}` }
  }
  const cash = input[op.left], invoice = input[op.right]
  if (typeof cash !== 'number' || !Number.isSafeInteger(cash) || cash < 0
    || typeof invoice !== 'number' || !Number.isSafeInteger(invoice) || invoice < 0) return
  const delta = cash - invoice
  return { branch: delta < 0 ? 'short' : delta > 0 ? 'over' : 'matched', note: `Cash − invoice = ${delta} minor units` }
}

/** One inbound or outbound webhook call kept on the rule (last 20 only, no secrets). */
export interface HookCall { id: string; dir: 'in' | 'out'; at: number; ok: boolean; status?: number; why?: string; tries?: number; /** Tried again then. */ next?: number; url?: string; /** What the fields of it were called, never what stood in them. */ names?: string[] }
/** When something happens, do something. `rules/run.ts` says what follows; it runs in the page, or on your server. */
export interface Rule { id: string; name?: string; on: boolean; when: When; /** Only if the row is so. */ tests: Test[]; any?: boolean; then: Act[]; by: string; at: number
  /** A compiled row rule has no legacy actions. Never fall through to them on failed admission. */
  compiled?: CompiledRule
  /** It counts from here: what was there before it was switched on stays as it is. */
  since: number
  /** Last twenty webhook calls (inbound or outbound), newest first. Written by the server. */
  calls?: HookCall[]
  /** Consecutive outbound webhook failures; stops the rule when it keeps failing. */
  fails?: number }
export type When =
  | { is: 'added'; table: string }
  /** `value` left out: whatever it becomes. */
  | { is: 'becomes'; table: string; field: string; value?: unknown }
  /** So many days after a date in a row (before it: less than 0), as long as the row is not finished. */
  | { is: 'day'; table: string; field: string; days: number }
  | { is: 'round'; repeat: Repeat; start: string; time: string }
  /** Any of these words, with commas between; in one room, or in any. */
  | { is: 'said'; room?: string; words: string }
  /** Somebody asks for days off; an invoice is not paid on its day; somebody joins. */
  | { is: 'off' } | { is: 'late' } | { is: 'joins' }
  /** A customer writes. Without words: whatever they write. `only`: the first time ever, or while we are closed. */
  | { is: 'writes'; words: string; only?: 'first' | 'closed' }
  /** Another program writes to `/in/hook/<key>`: signed, or `open`, where whoever knows the address may. */
  | { is: 'hook'; key: string; open?: boolean }
  /** A quote goes out to a customer (`order` with `quote.step === 'sent'`). */
  | { is: 'quote' }
  /** A customer answers "how was it?" (`order.asked.score` or `thread.asked.score`). */
  | { is: 'asked' }
  /** A product drops under its minimum stock level in a stock table. */
  | { is: 'low'; table: string }

/** How long a wait lasts. */
export type WaitUnit = 'minutes' | 'hours' | 'days'
/** What a wait can listen for before its time is up. */
export type WaitEvent =
  | { is: 'answer' }
  | { is: 'becomes'; field: string; value?: unknown }
  | { is: 'paid' }
  | { is: 'done' }
/** Three kinds of wait: a fixed stretch, until a date field of the row, or until an event or timeout (whichever is first). */
export type WaitFor =
  | { is: 'for'; count: number; unit: WaitUnit }
  | { is: 'day'; field: string; days?: number }
  | { is: 'until'; event: WaitEvent; count: number; unit: WaitUnit; met?: Act[]; else?: Act[] }

export type CheckOp = 'is' | 'not' | 'has' | 'over' | 'under' | 'empty' | 'filled'
export type StepOp = CheckOp | 'ok' | 'failed'
/** A test inside an "Only if / otherwise" step: on the row, on what came in, or on the answer of an earlier step. */
export type Check =
  | ({ on?: 'row' } & Test)
  | { on: 'fact'; key: string; is: CheckOp; value?: unknown }
  | { on: 'step'; step: string; is: StepOp; value?: unknown }

/** What a "For each" step walks through: rows found by a filter (at most 200), or every line of an order. */
export type EachOver =
  | { is: 'rows'; table: string; tests: Test[]; any?: boolean }
  | { is: 'lines' }

/** What happens when a step fails: try again so often, go on without it, or stop and tell somebody. Never silently. */
export type OnFail =
  | { is: 'retry'; times: number; wait?: number; then?: 'stop' | 'skip'; who?: string[] }
  | { is: 'skip'; who?: string[] }
  | { is: 'stop'; who?: string[] }

/** `who` are people, `@<field>` whoever stands in that field of the row, `*owners`, `*about` the one it is about. In words, {Due} is that
 *  field of the row, {Name} what the row is called whatever its first field is, and {Today} the day. */
export type Act = { id: string; onFail?: OnFail } & (
  | { do: 'tell'; who: string[]; words: string }
  | { do: 'say'; room: string; words: string }
  | { do: 'set'; field: string; value: unknown }
  | { do: 'add'; table: string; words: string }
  | { do: 'job'; agent: string; words: string }
  | { do: 'list'; list: string }
  | { do: 'page'; words: string; template?: string }
  /** To the customer who wrote, or whom the row is for ({Who}, {When}, {House}); `ready` is what goes out where only a message WhatsApp agreed to may.
   *  And whose they are from now on: these in turn, or everybody who works here. */
  | { do: 'write'; words: string; ready?: { id: string; blanks: string[] } }
  | { do: 'give'; who: string[] }
  /** Send a signed JSON POST to an outside web address (`server/hooks.ts`). */
  | { do: 'send'; url: string; words: string }
  /** Wait for a duration, a date field on the row, or until an event or timeout. */
  | { do: 'wait'; for: WaitFor }
  /** Branch up to three deep on the row, what came in, or an earlier step. */
  | { do: 'if'; checks: Check[]; any?: boolean; yes: Act[]; no?: Act[] }
  /** Run steps for every matching row (up to 200) or every line of an order. */
  | { do: 'each'; over: EachOver; then: Act[] })
export type Doing = Act['do']

export type RunState = 'running' | 'waiting' | 'done' | 'stopped' | 'failed'
/** Frozen item snapshot inside a persisted `each` loop so restarts never skip or repeat items. */
export interface EachItem { id: string; kind: 'row' | 'line'; row?: string; label?: string; facts?: Record<string, string> }
/** Where a run stands, from the outermost list of steps to the one it is in: whoever picks it up goes on from here. */
export type RunFrame =
  | { kind: 'seq'; path: string; acts: Act[]; at: number; /** Whom a list's steps are about, when that is a row of it. */ on?: Ran['on']; row?: string; label?: string; facts?: Record<string, string> }
  | { kind: 'each'; path: string; over: EachOver; then: Act[]; items: EachItem[]; at: number; total: number; on?: Ran['on'] }
/** Persisted wait state when a run is paused for time, an event, quiet hours, or a retry backoff. */
export interface RunWait { step: string; until: number; is: 'time' | 'event' | 'quiet' | 'retry'; event?: WaitEvent | { is: 'job'; id: string }; since: number; tries?: number; why?: string }
/** Frozen trigger context carried across waits, branches, and lists. */
export interface RunFire { who?: string; facts: Record<string, string>; outside?: boolean; chain?: string[]; by?: string; waited?: boolean }

/** One time it ran. `id` says what for, so the same thing never happens twice, whoever's page did it. */
export interface Ran {
  id: string; rule: string; at: number
  on?: { of: 'row' | 'room' | 'bill' | 'person' | 'thread' | 'order'; id: string }
  did: Did[]
  /** Present on multi-step flow runs; absent on legacy flat runs (treated as 'done'). */
  state?: RunState
  /** Frozen steps the run began with, unaffected by later edits to the rule. */
  steps?: Act[]
  /** Frozen trigger facts, outside taint, and rule chain for loop prevention. */
  fire?: RunFire
  /** Where it stands. */
  cursor?: RunFrame[]
  /** Active wait metadata while `state === 'waiting'`. */
  wait?: RunWait
  /** Increases even when a retry returns to the same step. */
  generation?: number
  /** Plain reason code when stopped or failed. */
  why?: string
  /** Path of the failed step so "try again from here" resumes at that exact step. */
  failedAt?: string
  /** Last state change timestamp. */
  updated?: number
}
/** What one act came to: the words it used, whom it told, what it made. `wrong`: what it needed is not there any more. */
export interface Did {
  id: string; do: Doing; words?: string; who?: string[]
  /** The exact delivery IDs, including fan-out to multiple contacts. */
  deliveries?: { thread: string; turn: string }[]
  made?: { of: 'doc' | 'row' | 'room' | 'job' | 'round' | 'thread'; id: string }
  wrong?: boolean
  /** Customers it may not write to by itself: somebody has to. */
  hand?: string[]
  /** Hierarchical step path inside a flow run. */
  path?: string
  /** When this step finished or changed state. */
  at?: number
  /** Step outcome inside a flow run. */
  state?: 'done' | 'waiting' | 'failed' | 'skipped' | 'stopped'
  /** Plain reason when failed, waiting, skipped, or stopped. */
  why?: string
  /** How many times this step has been tried. */
  tries?: number
  /** Timestamp waited until (for waits, retries, or quiet hours). */
  until?: number
  /** Which road was taken for a branch or wait-until. */
  outcome?: 'met' | 'timeout' | 'yes' | 'no'
  /** For `each`: how many ran, how many matched, and whether the 200 cap applied. */
  count?: number; total?: number; capped?: boolean
  /** Current item name when run inside `each`. */
  item?: string
}

export const rules = defineModuleKinds({
  id: 'rules',
  page: { group: 'self', after: 'agents' },
  finds: true,
  kinds: {
    rule: kind<Rule>(null),
    ran: kind<Ran>(null),
  },
})
