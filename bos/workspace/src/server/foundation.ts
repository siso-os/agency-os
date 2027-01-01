// origin: workspace. One instance per house. A borrowed transaction can never escape its synchronous callback.
import type { Events, RecordOfWork } from '../../packages/foundation.js'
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
const { catalog, checkFoundation, createFoundation } = runtime
export const { ApprovalError, createApprovals, digestOf, runSync, doOnce, forgetOnce, onceHere, sqliteOnceStore, schema, findSecrets, emptyLedger, postEntry, trialBalance } = runtime
// Rebuild the allowance from the durable rolling hour, including after a restart.
// A previous runtime can enforce the same ceiling by direct comparison.
export function withinCap(verb: string, cap: number, used: number, targets: number) {
  if (targets < 1 || !Number.isSafeInteger(cap) || cap < 1) return false
  if (!runtime.WriteCaps) return used + targets <= cap
  const guard = new runtime.WriteCaps([{ verb, cap, kind: verb === 'delete' ? 'destroy' : 'write', perMs: 3_600_000 }], () => 0)
  return (!used || guard.authorize(verb, used).ok) && guard.authorize(verb, targets).ok
}
export const looksLikeOrder = (text: string) => runtime.looksLikeOrder?.(text) ?? true
export type { Actor, Ask, Json, Row, Steps, OnceRun, OnceStore, JournalEntry, Ledger, RecordOfWork } from '../../packages/foundation.js'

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
const availability = (rows: RecordOfWork[]): RecordOfWork[] => typeof runtime.retryWindow === 'function' ? rows : [{
  id: 'foundation-update', unavailable: true, evidence: [],
  does: installed
    ? { en: 'An older version of Bedrock is installed. Some protections are unavailable.', vi: 'Đang dùng phiên bản Bedrock cũ. Một số biện pháp bảo vệ chưa khả dụng.' }
    : { en: 'Bedrock is missing. The app is using its backup protections.', vi: 'Thiếu Bedrock. Ứng dụng đang dùng các biện pháp bảo vệ dự phòng.' },
}, ...rows]
export const descriptions = (): RecordOfWork[] => availability(catalog.map(({ id, does }) => ({ id, does, evidence: [], unavailable: false })))

function open() {
  let current: Run | undefined
  const app = createFoundation({ ...ports, sql(statement, ...args) {
    if (!current) throw new Error('No active transaction')
    return [...current(statement, ...args)]
  } })
  const passed = checkFoundation(), at = Date.now()
  function inside<T>(run: Run, work: (app: typeof local) => T): T {
    const previous = current
    current = run
    try { return work(app) } finally { current = previous }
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
const retryPorts = (run: Run, at: number) => ({ ...ports, now: () => at, sql: (sql: string, ...args: (string | number | null)[]) => [...run(sql, ...args)] })
export function retryAt(keep: Partial<Store>, service: ServiceKey, repeat: boolean, now = Date.now()) {
  return keep.beside && typeof runtime.retryWindow === 'function' ? keep.beside(run => runtime.retryWindow(retryPorts(run, now), service, repeat)) : 0
}
export async function heard(keep: Partial<Store>, service: ServiceKey, healthy: boolean, now = Date.now(), wait = 0) {
  if (!keep.beside || !runtime.serviceResult) return
  // An observer failing after delivery must never turn success into a retry.
  try {
    const first = await keep.beside(run => runtime.serviceResult(retryPorts(run, now), service, healthy, undefined, wait))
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
