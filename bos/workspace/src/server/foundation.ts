// origin: workspace. One instance per house. A borrowed transaction can never escape its synchronous callback.
import type { Budget, Events, RecordOfWork, SendAsk, SendConsent, SendResult, SpendAsk } from '../../packages/foundation.js'
import type { Keep, Run, Written } from './sql.ts'

// Keep the last released guards available during a partial update. The variable import
// also lets a browser build enumerate the files that are actually installed.
type Runtime = typeof import('../../packages/foundation.js')
const load = (name: string): Promise<Runtime> => import(`../../packages/${name}.js`)
const installed = await load('foundation').catch(() => undefined)
const required = ['schema', 'createFoundation', 'checkFoundation', 'ApprovalError', 'createApprovals', 'digestOf', 'runSync',
  'doOnce', 'forgetOnce', 'onceHere', 'sqliteOnceStore', 'findSecrets', 'emptyLedger', 'postEntry', 'trialBalance'] as const
const runtime = installed && Array.isArray(installed.catalog) && required.every(key => typeof installed[key] === 'function')
  ? installed : await load('reserve')
const optionalRuntime = runtime as Partial<Runtime>
const { catalog, checkFoundation, createFoundation } = runtime
export const { ApprovalError, createApprovals, digestOf, runSync, doOnce, forgetOnce, onceHere, sqliteOnceStore, schema, findSecrets, emptyLedger, postEntry, trialBalance } = runtime
class FallbackRefused extends Error {
  override readonly name = 'Refused'
  readonly reasons: readonly string[]
  constructor(what: string, reasons: readonly string[]) {
    super(`${what} stopped: ${reasons.join(', ')}`)
    this.reasons = reasons
  }
}
export const Refused: Runtime['Refused'] = optionalRuntime.Refused ?? (FallbackRefused as unknown as Runtime['Refused'])
export const hasSendWall = () => typeof optionalRuntime.grantSendConsent === 'function'
export const hasSpendBreaker = () => typeof optionalRuntime.setBudget === 'function'
// Rebuild the allowance from the durable rolling hour, including after a restart.
// A previous runtime can enforce the same ceiling by direct comparison.
export function withinCap(verb: string, cap: number, used: number, targets: number) {
  if (targets < 1 || !Number.isSafeInteger(cap) || cap < 1) return false
  if (!runtime.WriteCaps) return used + targets <= cap
  const guard = new runtime.WriteCaps([{ verb, cap, kind: verb === 'delete' ? 'destroy' : 'write', perMs: 3_600_000 }], () => 0)
  return (!used || guard.authorize(verb, used).ok) && guard.authorize(verb, targets).ok
}
export const looksLikeOrder = (text: string) => optionalRuntime.looksLikeOrder?.(text) ?? true
export type { Actor, Ask, Budget, Json, Row, Steps, OnceRun, OnceStore, JournalEntry, Ledger, RecordOfWork, SendAsk, SendConsent, SendResult, SpendAsk } from '../../packages/foundation.js'

const ports = { now: Date.now, random: () => crypto.randomUUID(), report: (id: string, socket: string) => console.error('Foundation', id, socket) }
const local = createFoundation(ports)
export function version(phase: Events['version']['phase'], version: string, keep?: Store) {
  return keep ? notify(keep, 'version', { phase, version }) : local.run('version', { phase, version })
}
export const activityTable = runtime.activityTable
export function jobResult(keep: Store, run: Run, name: string, outcome: string, label?: readonly [string, string]) {
  const event = { name, outcome, ...(label ? { label: { en: label[0], vi: label[1] } } : {}) }
  house(keep).inside(run, app => app.run('job', event))
}
const availability = (rows: RecordOfWork[]): RecordOfWork[] =>
  typeof optionalRuntime.retryWindow === 'function' && hasSendWall() && hasSpendBreaker() ? rows : [{
    id: 'foundation-update', unavailable: true, evidence: [],
    does: installed
      ? { en: 'An older version of Bedrock is installed. Some protections are unavailable.', vi: 'Đang dùng phiên bản Bedrock cũ. Một số biện pháp bảo vệ chưa khả dụng.' }
      : { en: 'Bedrock is missing. The app is using its backup protections.', vi: 'Thiếu Bedrock. Ứng dụng đang dùng các biện pháp bảo vệ dự phòng.' },
  }, ...rows]
export const descriptions = (): RecordOfWork[] => availability(catalog.map(({ id, does }) => ({ id, does, evidence: [], unavailable: false })))

function open() {
  let current: Run | undefined
  let clock: (() => number) | undefined
  const app = createFoundation({ ...ports, now: () => (clock ?? ports.now)(), sql(statement, ...args) {
    if (!current) throw new Error('No active transaction')
    return [...current(statement, ...args)]
  } })
  const passed = checkFoundation(), at = Date.now()
  function inside<T>(run: Run, work: (app: typeof local) => T, now?: number): T {
    const previous = current, previousClock = clock
    current = run
    clock = now === undefined ? undefined : () => now
    try { return work(app) } finally { current = previous; clock = previousClock }
  }
  return { inside, passed, at }
}
const houses = new WeakMap<object, ReturnType<typeof open>>()
function house(keep: object) {
  let app = houses.get(keep)
  if (!app) { app = open(); houses.set(keep, app) }
  return app
}
type Store = Pick<Keep, 'beside'>
export function evidence(keep: Store) {
  const { inside, passed, at } = house(keep)
  return keep.beside((run) => inside(run, (app) => ({ rows: availability(app.describe()), passed, at })))
}
// The sign-in module installs this per store. Run it inside the transaction and
// call its returned function only after commit. The standalone adapter has no auth dependencies.
type PersonWrite = (run: Run, changes: Written[]) => () => void
const personWrites = new WeakMap<Keep, PersonWrite>()
export function onPersonWrite(keep: Keep, work: PersonWrite) { personWrites.set(keep, work) }
export function write(keep: Keep, step: Written[], also?: (run: Run) => void) {
  const { inside } = house(keep), kinds = [...new Set(step.map(({ of }) => of))]
  let committed: (() => void) | undefined
  return keep.write(step, (run) => inside(run, (app) => {
    let done = false
    const approve = () => { if (done) throw new Error('Action repeated'); also?.(run); done = true }
    app.run('action', { phase: 'before', kinds, approve })
    if (!done) throw new Error('Action was not checked')
  }), (run) => inside(run, (app) => {
    app.run('action', { phase: 'after', kinds })
    if (kinds.includes('person')) committed = personWrites.get(keep)?.(run, step)
  })).then((out) => {
    committed?.()
    writers.get(keep)?.()
    return out
  })
}
export function replay(keep: Store, run: Run, order: boolean) {
  house(keep).inside(run, (app) => app.run('action', { phase: 'after', kinds: order ? ['order'] : [], replay: true }))
}
export function notify<K extends 'trouble' | 'job' | 'version'>(keep: Store, key: K, value: Events[K]) {
  return keep.beside((run) => house(keep).inside(run, (app) => app.run(key, value)))
}
// Count at delivery, including cached websites and tool replies. One transaction per
// result, only when the result contains outside words. No customer text goes into SQL.
export function incoming(keep: Partial<Store>, text: string, raw = false) {
  if (!raw && !text.includes('⟦outside: ')) return text
  const read = (app: typeof local) => raw ? app.run('outside', text)
    : text.replace(/⟦outside: ([^⟦⟧]*)(?:⟧|$)/gu, (_, words: string) => `⟦outside: ${app.run('outside', words)}⟧`)
  return keep.beside ? keep.beside((run) => house(keep).inside(run, read)) : read(local)
}
export async function answer(keep: Partial<Store>, text: string) {
  if (!keep.beside) return local.run('answer', text)
  // Keep the count of a refusal, never the refused message.
  const result = await keep.beside((run) => house(keep).inside(run, (app) => {
    try { return { value: app.run('answer', text) } } catch (error) { return { error } }
  }))
  if ('error' in result) throw result.error
  return result.value
}

export type Service = 'email' | 'whatsapp' | 'messenger' | 'instagram' | 'card' | 'model'
export type ServiceKey = Service | `model:${string}`
const alerts = new WeakMap<object, (service: Service) => void>()
const writers = new WeakMap<object, () => void>()
export function onOutage(keep: Store, tell: (service: Service) => void) { alerts.set(keep, tell) }
/** Called after every committed write on this store, so cached summaries cannot outlive a write. */
export function onWrite(keep: Store, tell: () => void) { writers.set(keep, tell) }
export const spread = (ceiling: number, random = Math.random) => Math.ceil(ceiling * (0.5 + random() / 2))
const txPorts = (run: Run, at: number) => ({ ...ports, now: () => at, sql: (sql: string, ...args: (string | number | null)[]) => [...run(sql, ...args)] })
export function retryAt(keep: Partial<Store>, service: ServiceKey, repeat: boolean, now = Date.now()) {
  return keep.beside && typeof optionalRuntime.retryWindow === 'function' ? keep.beside(run => optionalRuntime.retryWindow!(txPorts(run, now), service, repeat)) : 0
}
export async function heard(keep: Partial<Store>, service: ServiceKey, healthy: boolean, now = Date.now(), wait = 0) {
  if (!keep.beside || !optionalRuntime.serviceResult) return
  // An observer failing after delivery must never turn success into a retry.
  try {
    const first = await keep.beside(run => optionalRuntime.serviceResult!(txPorts(run, now), service, healthy, undefined, wait))
    if (first) alerts.get(keep)?.(service.startsWith('model:') ? 'model' : service as Service)
  } catch { ports.report('do-once', 'service') }
}
export async function observed(keep: Partial<Store>, service: ServiceKey, request: () => Promise<Response>, clock = Date.now) {
  let reply: Response
  try { reply = await request() } catch (error) {
    if (!(error instanceof Error && error.name === 'AbortError')) await heard(keep, service, false, clock())
    throw error
  }
  const down = reply.status === 429 || reply.status === 408 || reply.status >= 500
  const after = reply.headers.get('retry-after'), now = clock()
  const wait = after && down ? (/^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - now) : 0
  await heard(keep, service, !down, now, Number.isSafeInteger(wait) && wait > 0 ? wait : 0)
  return reply
}

// Bedrock v3.51.0 send-wall plug: owner send consent, outbound leak/link/quiet wall, and delivery receipts.
export function grantSendConsentIn(run: Run, consent: SendConsent, now = Date.now()): string {
  return typeof optionalRuntime.grantSendConsent === 'function' ? optionalRuntime.grantSendConsent(txPorts(run, now), consent) : ''
}
export function grantSendConsent(keep: Partial<Store>, consent: SendConsent, now = Date.now()): Promise<string> {
  return keep.beside ? keep.beside(run => grantSendConsentIn(run, consent, now)) : Promise.resolve('')
}
export function revokeSendConsentIn(run: Run, id: string, now = Date.now()): void {
  if (typeof optionalRuntime.revokeSendConsent === 'function') optionalRuntime.revokeSendConsent(txPorts(run, now), id)
}
export async function revokeSendConsent(keep: Partial<Store>, id: string, now = Date.now()): Promise<void> {
  if (keep.beside) await keep.beside(run => revokeSendConsentIn(run, id, now))
}
export function beforeSendIn(keep: Store, run: Run, ask: SendAsk, now = Date.now()): void {
  if (!hasSendWall()) {
    if (findSecrets(`${ask.subject ?? ''}\n${ask.body}`).length > 0) throw new Refused('Message', ['comms/wall-secret-leak'])
  }
  house(keep).inside(run, app => { app.run('send', { phase: 'before', ...ask }) }, now)
}
export async function beforeSend(keep: Partial<Store>, ask: SendAsk, now = Date.now()): Promise<void> {
  if (keep.beside) { await keep.beside(run => beforeSendIn(keep as Store, run, ask, now)); return }
  if (findSecrets(`${ask.subject ?? ''}\n${ask.body}`).length > 0) throw new Refused('Message', ['comms/wall-secret-leak'])
}
export function afterSendIn(keep: Store, run: Run, id: string, status: SendResult, providerId?: string, now = Date.now()): void {
  house(keep).inside(run, app => { app.run('send', { phase: 'after', id, status, ...(providerId ? { providerId } : {}) }) }, now)
}
export async function afterSend(keep: Partial<Store>, id: string, status: SendResult, providerId?: string, now = Date.now()): Promise<void> {
  if (keep.beside) await keep.beside(run => afterSendIn(keep as Store, run, id, status, providerId, now))
}
export function lateReceipts(keep: Partial<Store>, now = Date.now()): Promise<readonly string[]> {
  return keep.beside ? keep.beside(run => typeof optionalRuntime.lateReceipts === 'function' ? optionalRuntime.lateReceipts(txPorts(run, now)) : []) : Promise.resolve([])
}

// Bedrock v3.51.0 spend-breaker plug: durable budget caps, prepaid wallet enforcement, and reserve/settle ledger.
export function setBudgetIn(run: Run, budget: Budget, now = Date.now()): void {
  if (typeof optionalRuntime.setBudget === 'function') optionalRuntime.setBudget(txPorts(run, now), budget)
}
export async function setBudget(keep: Partial<Store>, budget: Budget, now = Date.now()): Promise<void> {
  if (keep.beside) await keep.beside(run => setBudgetIn(run, budget, now))
}
export function budgetReportIn(run: Run, scope: string, now = Date.now()): ReturnType<Runtime['budgetReport']> {
  return typeof optionalRuntime.budgetReport === 'function' ? optionalRuntime.budgetReport(txPorts(run, now), scope) : null
}
export function budgetReport(keep: Partial<Store>, scope: string, now = Date.now()): Promise<ReturnType<Runtime['budgetReport']>> {
  return keep.beside ? keep.beside(run => budgetReportIn(run, scope, now)) : Promise.resolve(null)
}
function checkFallbackSpend(ask: SpendAsk) {
  if (!Number.isSafeInteger(ask.amountMinor) || ask.amountMinor < 1) throw new Refused('Spending', ['budget/bad-estimate'])
  if (ask.wallet) {
    const w = ask.wallet()
    if (!Number.isSafeInteger(w.availableMinor)) throw new Refused('Spending', ['wallet/unreadable'])
    if (w.currency !== ask.currency) throw new Refused('Spending', ['wallet/other-currency'])
    if (ask.amountMinor > w.availableMinor) throw new Refused('Spending', ['wallet/empty'])
  }
}
export function beforeSpendIn(keep: Store, run: Run, ask: SpendAsk, now = Date.now()): void {
  if (!hasSpendBreaker()) checkFallbackSpend(ask)
  house(keep).inside(run, app => { app.run('spend', { phase: 'before', ...ask }) }, now)
}
export async function beforeSpend(keep: Partial<Store>, ask: SpendAsk, now = Date.now()): Promise<void> {
  if (keep.beside) { await keep.beside(run => beforeSpendIn(keep as Store, run, ask, now)); return }
  checkFallbackSpend(ask)
}
export function afterSpendIn(keep: Store, run: Run, id: string, amountMinor: number, now = Date.now()): void {
  house(keep).inside(run, app => { app.run('spend', { phase: 'after', id, amountMinor }) }, now)
}
export async function afterSpend(keep: Partial<Store>, id: string, amountMinor: number, now = Date.now()): Promise<void> {
  if (keep.beside) await keep.beside(run => afterSpendIn(keep as Store, run, id, amountMinor, now))
}
