// origin: siso build. Pure flow helpers for Automations: checks, waits, loops, quiet hours, stop list, auto-stop, and fork previews.
import { validDecision } from '../agents/jobs.ts'
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Act, Change, Did, Job, Order, Ran, Row, Table, Test, Turn } from '../base/model.ts'
import type { Check, EachItem, EachOver, RunWait, WaitUnit } from './kinds.ts'
import { samePhone } from '../base/phones.ts'
import { fold } from '../base/words.ts'
import { DAY, dayAfter, dayIn, fromWall, HOUR, MINUTE, wall, wallOf, zoneOf } from '../calendar/times.ts'
import { dayAt, empty, fits, isDone, list, num, say, timeIn } from '../fields/values.ts'
import { minor, open as unpaid } from '../money/sums.ts'
import { reachOf, waysTo } from '../remind/remind.ts'
import { USUAL as USUAL_SEND, type SendRules } from '../send/names.ts'

/** Maximum nesting depth of "Only if / otherwise" steps. */
export const MAX_IF_DEPTH = 3
/** Maximum number of items processed by a single "For each" step. */
export const MAX_EACH = 200
/** Maximum number of chained rules allowed to prevent cycles across waits and lists. */
export const MAX_CHAIN = 8

/** Vietnamese aliases for trigger facts used in placeholders and checks. */
export const FACT_SAME: Record<string, string> = {
  ai: 'who', luc: 'when', nha: 'house', tu: 'from', den: 'until', 'ghi chu': 'note',
  so: 'number', 'so tien': 'amount', han: 'due', 'vai tro': 'role', loi: 'words',
  'hom nay': 'today', diem: 'score', 'so lan': 'times', mon: 'item', hang: 'item',
  'so luong': 'count', gia: 'price', tong: 'total', 'tieu de': 'title',
}

/** Optional server-backed sending gate; browser/tests default to house quiet hours and thread stop flags. */
export interface SendGate {
  /** Timestamp when quiet hours end, or 0 if sending is allowed right now. */
  quietEnd(now: number): number
  /** Whether the customer/address/thread has asked to stop. */
  isStopped(target: { thread?: string; phone?: string; email?: string; row?: string }): boolean
}

const minutesOf = (hour: string) => Number(hour.slice(0, 2)) * 60 + Number(hour.slice(3))

/** When quiet hours end in the given timezone, or 0 if `now` is outside quiet hours. */
export function quietEndAt(now: number, quiet: SendRules['quiet'], zone: string): number {
  const shown = wall(now, zone), at = Math.floor((shown % DAY) / MINUTE), a = minutesOf(quiet.from), z = minutesOf(quiet.until), day = dayIn(now, zone)
  if (a === z || !(a < z ? at >= a && at < z : at >= a || at < z)) return 0
  return fromWall(wallOf(at < z ? day : dayAfter(day)) + z * MINUTE, zone)
}

/** Default sending gate using house timezone, default quiet hours, and thread stop flags in the box. */
export function defaultGate(box: Box, quiet: SendRules['quiet'] = USUAL_SEND.quiet): SendGate {
  return {
    quietEnd: (now) => quietEndAt(now, quiet, zoneOf(box)),
    isStopped: ({ thread, phone, email, row }) => {
      if (thread && box.one('thread', thread)?.stop) return true
      const mail = email?.trim().toLowerCase()
      return box.all('thread').some((one) => {
        if (!one.stop) return false
        if (row && one.row === row) return true
        if (phone && one.who.phone && samePhone(one.who.phone, phone)) return true
        if (mail && one.who.handle?.toLowerCase() === mail) return true
        return false
      })
    },
  }
}

export const unitMs = (count: number, unit: WaitUnit): number => Math.max(0, count) * (unit === 'minutes' ? MINUTE : unit === 'hours' ? HOUR : DAY)

/** Nobody is told of a day in the middle of the night. */
export const MORNING = 8
/** When a date is reached: at its own hour when it has one, else that morning; `days` later or earlier, in the morning too. Nothing where there is no date. */
export function morningOf(value: unknown, days = 0): number | undefined {
  const day = new Date(dayAt(value)), [h = MORNING, m = 0] = days || !timeIn(value) ? [] : timeIn(value).split(':').map(Number)
  if (Number.isNaN(day.getTime())) return undefined
  day.setDate(day.getDate() + days)
  return day.setHours(h, m)
}

/** Flatten every step inside nested branches, wait-until roads, and loops. */
export function allActs(acts: readonly Act[]): Act[] {
  const out: Act[] = []
  for (const act of acts) {
    out.push(act)
    if (act.do === 'if') { out.push(...allActs(act.yes)); if (act.no?.length) out.push(...allActs(act.no)) }
    else if (act.do === 'each') out.push(...allActs(act.then))
    else if (act.do === 'wait' && act.for.is === 'until') { if (act.for.met?.length) out.push(...allActs(act.for.met)); if (act.for.else?.length) out.push(...allActs(act.for.else)) }
  }
  return out
}

/** Whether a rule uses any flow control (wait, if, each) or explicit per-step failure handling. */
export const hasFlow = (acts: readonly Act[]): boolean => allActs(acts).some((act) => act.do === 'wait' || act.do === 'if' || act.do === 'each' || !!act.onFail)

/** Deepest nesting level of `if` steps (top-level `if` is 1; must be <= MAX_IF_DEPTH). */
export function maxIfDepth(acts: readonly Act[], depth = 0): number {
  let most = depth
  for (const act of acts) {
    if (act.do === 'if') most = Math.max(most, maxIfDepth(act.yes, depth + 1), maxIfDepth(act.no ?? [], depth + 1))
    else if (act.do === 'each') most = Math.max(most, maxIfDepth(act.then, depth))
    else if (act.do === 'wait' && act.for.is === 'until') most = Math.max(most, maxIfDepth(act.for.met ?? [], depth), maxIfDepth(act.for.else ?? [], depth))
  }
  return most
}

/** Deep-clone steps so a running instance keeps the exact steps it started with even if the rule is edited. */
export function cloneActs(acts: readonly Act[]): Act[] { return JSON.parse(JSON.stringify(acts)) as Act[] }

/** Compare a plain string/number value against a check operator. */
function comparePlain(raw: string | undefined, op: Check['is'], wanted: unknown): boolean {
  const value = raw ?? '', blank = empty(value)
  switch (op) {
    case 'empty': return blank
    case 'filled': return !blank
    case 'has': return fold(value).includes(fold(String(wanted ?? '')))
    case 'over': return !blank && num(value) > num(wanted)
    case 'under': return !blank && num(value) < num(wanted)
    case 'is': return empty(wanted) ? true : fold(value) === fold(String(wanted))
    case 'not': return empty(wanted) ? true : fold(value) !== fold(String(wanted))
    default: return false
  }
}

// A job's chat and the words that requested it are never decision inputs. Missing evidence
// fails closed even for negative and empty checks. Other steps retain their ordinary output.
function stepMatches(box: Box, did: Did | undefined, check: Extract<Check, { on: 'step' }>): boolean {
  if (did?.made?.of !== 'job') return did?.do !== 'job' && comparePlain(did?.words, check.is, check.value)
  const job = box.one('job', did.made.id)
  if (job?.state !== 'done' || !validDecision(box, job, job.decision)) return false
  const value = job.decision.value
  const answer = typeof value === 'boolean' && typeof check.value !== 'boolean' ? (value ? 'yes' : 'no') : String(value)
  return comparePlain(answer, check.is, check.value)
}

/** The agent's job a check asks about, while it is still at work. */
export function busyJob(box: Box, checks: readonly Check[], did: readonly Did[]): Job | undefined {
  for (const check of checks) {
    const made = check.on === 'step' ? did.findLast((one) => one.id === check.step || one.path === check.step)?.made : undefined, job = made?.of === 'job' ? box.one('job', made.id) : undefined
    if (job && atWork(job)) return job
  }
  return undefined
}
const atWork = (job: Job) => job.state !== 'done' && job.state !== 'stopped'

/** Evaluate a list of `Check` conditions against the current row, trigger facts, or earlier step results. */
export function evalChecks(box: Box, checks: readonly Check[], any: boolean | undefined, ctx: { row?: Row; facts: Record<string, string>; did: readonly Did[] }): boolean {
  if (!checks.length) return true
  const testOne = (check: Check): boolean => {
    if (check.on === 'fact') {
      const key = fold(check.key.trim()), mapped = FACT_SAME[key] ?? key
      const raw = ctx.facts[key] ?? ctx.facts[mapped]
      return comparePlain(raw, check.is, check.value)
    }
    if (check.on === 'step') {
      const found = [...ctx.did].reverse().find((one) => one.id === check.step || one.path === check.step)
      if (check.is === 'ok') return !!found && !found.wrong && found.state !== 'failed' && found.state !== 'stopped'
      if (check.is === 'failed') return !found || !!found.wrong || found.state === 'failed'
      return stepMatches(box, found, check)
    }
    const row = ctx.row, table = row && box.one('table', row.table)
    if (!row || !table) return false
    return fits(box, table, row, [check as Test], false)
  }
  return any ? checks.some(testOne) : checks.every(testOne)
}

/** Resolve the `Order` associated with a run target, if any. */
export function orderOf(box: Box, on?: Ran['on']): Order | undefined {
  if (!on) return undefined
  if (on.of === 'order') return box.one('order', on.id)
  if (on.of === 'bill') { const id = box.one('bill', on.id)?.order; return id ? box.one('order', id) : undefined }
  if (on.of === 'row') return box.all('order').filter((one) => one.row === on.id).sort((a, z) => z.at - a.at)[0]
  return undefined
}

/** Snapshot items for a `For each` step, capped at `MAX_EACH` (200) and reporting total matches. */
export function resolveEach(box: Box, over: EachOver, on?: Ran['on']): { items: EachItem[]; total: number; wrong?: string } {
  if (over.is === 'rows') {
    const table = box.one('table', over.table)
    if (!table) return { items: [], total: 0, wrong: 'table_gone' }
    const matching = box.all('row')
      .filter((row) => row.table === table.id && !row.bin && fits(box, table, row, over.tests, over.any))
      .sort((a, z) => a.order - z.order || (a.id < z.id ? -1 : 1))
    const items: EachItem[] = matching.slice(0, MAX_EACH).map((row) => ({
      id: row.id, kind: 'row', row: row.id, label: rowName(box, row.id) || row.id,
    }))
    return { items, total: matching.length }
  }
  const order = orderOf(box, on)
  if (!order) return { items: [], total: 0, wrong: 'order_gone' }
  const items: EachItem[] = order.lines.slice(0, MAX_EACH).map((line) => ({
    id: line.id, kind: 'line', ...(line.stock ? { row: line.stock } : {}), label: line.words,
    facts: {
      item: line.words, words: line.words, count: String(line.count),
      price: minor(line.price, order.currency), total: minor(line.price * line.count, order.currency),
      note: line.note ?? '',
    },
  }))
  return { items, total: order.lines.length }
}

/** Check whether a target customer/person on a run has opted out (thread stop flag or `send/` stop list). */
export function targetStopped(box: Box, on: Ran['on'] | undefined, gate: SendGate): boolean {
  if (!on) return false
  if (on.of === 'thread') {
    const thread = box.one('thread', on.id)
    if (!thread) return false
    return !!thread.stop || gate.isStopped({ thread: thread.id, phone: thread.who.phone, email: thread.who.handle, row: thread.row })
  }
  if (on.of === 'row') {
    const row = box.one('row', on.id), table = row && box.one('table', row.table)
    if (!row || !table) return false
    if (gate.isStopped({ row: row.id })) return true
    const ways = waysTo(box, table), all = reachOf(box, row, ways)
    return all.some((who) => !!who.thread?.stop || gate.isStopped({ thread: who.thread?.id, phone: who.number ?? who.phone, email: who.email, row: who.id }))
  }
  if (on.of === 'order') {
    const order = box.one('order', on.id)
    if (!order) return false
    const threadId = order.thread ?? order.placed?.thread
    if (threadId && targetStopped(box, { of: 'thread', id: threadId }, gate)) return true
    if (order.placed && gate.isStopped({ phone: order.placed.phone, email: order.placed.email, row: order.row })) return true
    if (order.row && targetStopped(box, { of: 'row', id: order.row }, gate)) return true
  }
  return false
}

/** Auto-stop checks for a waiting run: rule off, row gone, bill paid, or customer said stop. */
export function cancelReason(box: Box, ran: Ran, gate: SendGate): string | undefined {
  const rule = box.one('rule', ran.rule)
  if (!rule || !rule.on) return 'rule_off'
  const { on } = ran
  if (on?.of === 'row') {
    const row = box.one('row', on.id)
    if (!row || row.bin) return 'row_gone'
  }
  if (on?.of === 'order') {
    const order = box.one('order', on.id)
    if (!order || order.state === 'cancelled') return 'row_gone'
  }
  const waitsPaid = ran.wait?.is === 'event' && ran.wait.event?.is === 'paid'
  if (on?.of === 'bill' && !waitsPaid) {
    const bill = box.one('bill', on.id)
    if (!bill || bill.state === 'paid' || !unpaid(bill)) return 'bill_paid'
  }
  const billId = ran.fire?.facts.bill_id
  if (billId && !waitsPaid) {
    const bill = box.one('bill', billId)
    if (!bill || bill.state === 'paid' || !unpaid(bill)) return 'bill_paid'
  }
  // A run that only tells our own people goes on: the customer asked not to be written to, not to be forgotten.
  if (targetStopped(box, on, gate) && allActs(ran.steps ?? []).some((act) => act.do === 'write')) return 'stopped'
  return undefined
}
/** Whether the row of a list a run waits at is still there, and may still be written to. */
export function itemStands(box: Box, on: NonNullable<Ran['on']>, ran: Ran, gate: SendGate): boolean {
  const row = on.of === 'row' ? box.one('row', on.id) : undefined
  return on.of !== 'row' || (!!row && !row.bin && !(targetStopped(box, on, gate) && allActs(ran.steps ?? []).some((act) => act.do === 'write')))
}

/** When whoever a run is about last wrote to us. All that was said is read once, however many runs wait for an answer. */
export function lastHeard(box: Box): (on?: Ran['on']) => number {
  let by: Map<string, number> | undefined
  const read = () => {
    const all = new Map<string, number>(), later = (key: string, at: number) => { if (at > (all.get(key) ?? 0)) all.set(key, at) }
    for (const turn of box.all('turn')) if (turn.way === 'in') later(turn.thread, turn.at)
    for (const thread of box.all('thread')) if (thread.row && all.has(thread.id)) later(`row/${thread.row}`, all.get(thread.id)!)
    return all
  }
  return (on) => {
    by ??= read()
    if (on?.of === 'thread') return by.get(on.id) ?? 0
    if (on?.of === 'row') return by.get(`row/${on.id}`) ?? 0
    const order = on?.of === 'order' ? box.one('order', on.id) : undefined
    return order ? Math.max(by.get(order.thread ?? '') ?? 0, by.get(order.placed?.thread ?? '') ?? 0, by.get(`row/${order.row}`) ?? 0) : 0
  }
}

/** Whether what a run waits for has happened: with an edit that just came, or, after a restart, as things stand. */
export function eventMet(box: Box, on: Ran['on'], event: NonNullable<RunWait['event']>, since: number, heard: ReturnType<typeof lastHeard>, change?: Change): boolean {
  switch (event.is) {
    case 'job': { const job = box.one('job', event.id); return !job || !atWork(job) }
    case 'answer': {
      if (change?.of === 'turn') return turnMatches(box, (change.now as Turn).thread, on)
      const order = on?.of === 'order' ? box.one('order', on.id) : undefined
      return order?.quote?.step === 'yes' || order?.quote?.step === 'no' || order?.state === 'confirmed' || (!change && heard(on) >= since)
    }
    case 'becomes': {
      if (on?.of !== 'row' || (change && (change.of !== 'row' || change.item !== on.id || !change.now))) return false
      const wanted = list(event.value), next = list(((change?.now ?? box.one('row', on.id)) as Row | undefined)?.values[event.field])
      if (!change) return wanted.some((one) => next.includes(one))
      const had = list((change.was as Row | null)?.values[event.field])
      return wanted.length ? wanted.some((one) => next.includes(one) && !had.includes(one)) : !!change.was && next.join('\n') !== had.join('\n')
    }
    case 'paid':
      if (on?.of === 'bill') { const bill = box.one('bill', on.id); return !!bill && (bill.state === 'paid' || !unpaid(bill)) }
      return on?.of === 'order' && box.all('bill').some((bill) => bill.order === on.id && (bill.state === 'paid' || !unpaid(bill)))
    case 'done': {
      if (on?.of === 'order') return box.one('order', on.id)?.state === 'over'
      const row = on?.of === 'row' ? box.one('row', on.id) : undefined, table = row && box.one('table', row.table)
      return !!table && isDone(table, row!)
    }
  }
}

function turnMatches(box: Box, threadId: string, on?: Ran['on']): boolean {
  if (on?.of === 'thread') return threadId === on.id
  const thread = box.one('thread', threadId)
  if (on?.of === 'row') return !!thread && thread.row === on.id
  const order = on?.of === 'order' ? box.one('order', on.id) : undefined
  return !!order && !!thread && (order.thread === threadId || order.placed?.thread === threadId || (!!order.row && thread.row === order.row))
}

/** Preview tree for "Try it": shows both roads of every fork and wait-until with a real row, sending nothing. */
export type PreviewNode =
  | { kind: 'act'; act: Act; did: Did }
  | { kind: 'wait'; act: Extract<Act, { do: 'wait' }>; until?: number; wrong?: boolean; met?: PreviewNode[]; else?: PreviewNode[] }
  | { kind: 'if'; act: Extract<Act, { do: 'if' }>; matched: boolean; yes: PreviewNode[]; no: PreviewNode[] }
  | { kind: 'each'; act: Extract<Act, { do: 'each' }>; count: number; total: number; capped: boolean; wrong?: boolean; sample: { label: string; nodes: PreviewNode[] }[] }

export function previewSteps<F extends { row?: Row; facts: Record<string, string>; on?: Ran['on'] }>(
  box: Box,
  acts: readonly Act[],
  fire: F,
  wouldOne: (act: Act, f: F) => Did,
  now = Date.now(),
  prior: Did[] = [],
): PreviewNode[] {
  const out: PreviewNode[] = [], dids = [...prior]
  for (const act of acts) {
    if (act.do === 'wait') {
      let until: number | undefined, wrong = false
      if (act.for.is === 'for') until = now + unitMs(act.for.count, act.for.unit)
      else if (act.for.is === 'day') {
        const table = fire.row && box.one('table', fire.row.table), field = table?.fields.find((one) => one.id === (act.for as { field: string }).field)
        until = morningOf(fire.row && field ? fire.row.values[field.id] : undefined, act.for.days)
        wrong = until === undefined
      } else {
        until = now + unitMs(act.for.count, act.for.unit)
      }
      const met = act.for.is === 'until' && act.for.met?.length ? previewSteps(box, act.for.met, fire, wouldOne, until ?? now, dids) : undefined
      const elseRoad = act.for.is === 'until' && act.for.else?.length ? previewSteps(box, act.for.else, fire, wouldOne, until ?? now, dids) : undefined
      out.push({ kind: 'wait', act, ...(until !== undefined ? { until } : {}), ...(wrong ? { wrong } : {}), ...(met ? { met } : {}), ...(elseRoad ? { else: elseRoad } : {}) })
      continue
    }
    if (act.do === 'if') {
      const matched = evalChecks(box, act.checks, act.any, { row: fire.row, facts: fire.facts, did: dids })
      const yes = previewSteps(box, act.yes, fire, wouldOne, now, dids)
      const no = previewSteps(box, act.no ?? [], fire, wouldOne, now, dids)
      out.push({ kind: 'if', act, matched, yes, no })
      continue
    }
    if (act.do === 'each') {
      const got = resolveEach(box, act.over, fire.on)
      const sample = got.items.slice(0, 3).map((item) => {
        const itemRow = item.row ? box.one('row', item.row) : fire.row
        const nextFire = { ...fire, row: itemRow, ...(item.kind === 'row' ? { on: { of: 'row' as const, id: item.id } } : {}), facts: { ...fire.facts, ...(item.facts ?? {}) } }
        return { label: item.label ?? item.id, nodes: previewSteps(box, act.then, nextFire, wouldOne, now, dids) }
      })
      out.push({ kind: 'each', act, count: got.items.length, total: got.total, capped: got.total > MAX_EACH, ...(got.wrong ? { wrong: true } : {}), sample })
      continue
    }
    const did = wouldOne(act, fire)
    dids.push(did)
    out.push({ kind: 'act', act, did })
  }
  return out
}

/** Rename field placeholders `{Old}` -> `{New}` recursively inside nested flow steps. */
export function renameInActs(acts: readonly Act[], matches: (name: string) => boolean, nextName: string): Act[] {
  const swap = (words: string) => words.replace(/\{([^{}]+)\}/g, (all, said: string) => (matches(said.trim()) ? `{${nextName}}` : all))
  return acts.map((act): Act => {
    if (act.do === 'if') return { ...act, yes: renameInActs(act.yes, matches, nextName), ...(act.no ? { no: renameInActs(act.no, matches, nextName) } : {}) }
    if (act.do === 'each') return { ...act, then: renameInActs(act.then, matches, nextName) }
    if (act.do === 'wait' && act.for.is === 'until') return { ...act, for: { ...act.for, ...(act.for.met ? { met: renameInActs(act.for.met, matches, nextName) } : {}), ...(act.for.else ? { else: renameInActs(act.for.else, matches, nextName) } : {}) } }
    return 'words' in act ? { ...act, words: swap(act.words) } : act
  })
}

/** Readable text of a `Check` on a row field (used for diagnostics and UI). */
export const rowCheckValue = (box: Box, table: Table | undefined, row: Row | undefined, fieldId: string) => {
  const field = table?.fields.find((one) => one.id === fieldId)
  return table && row && field ? say(box, table, row, field) : ''
}
