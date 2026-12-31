// origin: siso build. Server only. Each instance holds one house and a private runner connection.
import type { Box } from '../base/box.ts'
import type { Login } from '../base/model.ts'
import { keeps, mayUse } from '../logins/logins.ts'
import type { Cost, Desk, Screen } from './contract.ts'
import type { AccountsRecord, Permission } from './kinds.ts'

type Principal = { person: string; session: string }
export interface Challenge { account: string; nonce: string; mailbox: string; received: number; digits: string }
export interface Start {
  house: string; account: string; mailbox: string; nonce: string; until: number
  action: 'view' | 'count-unread'
}
export interface Runner {
  ready(): boolean
  start(start: Start, password: string): Promise<{ code?: Challenge; count?: number }>
  frame(nonce: string): Promise<Uint8Array>
  stop(nonce: string): Promise<void>
}
export interface AccountsHost {
  /** A distinct, stable namespace for this house. The runner also pins it during pairing. */
  house: string
  runner?: Runner
  /** Return the current Spend projection for this house only. */
  spend?: () => Promise<Cost[]>
}
export interface Rights {
  enabled(): boolean
  visible(person: string, login: Login): boolean
  active(session: string): boolean
  prices(person: string): boolean
  unlock(login: Login): Promise<string | null>
}
interface Lease extends Principal {
  action: Start; login: Login; expires: ReturnType<typeof setTimeout>; valid(): boolean
}
const unavailable = (): never => { throw new Error('Account unavailable') }
const TTL = 180000

export function sessions(box: Box, host: AccountsHost | undefined, rights: Rights, clock = Date.now) {
  const leases = new Map<string, Lease>(), runner = host?.runner
  const person = (id: string) => box.one('person', id)
  const row = (id: string) => box.one('accounts', id)
  const login = (id: string) => box.one('login', id)
  const allowed = (who: string, one: Login) => {
    const seat = row(one.id)?.seat
    return rights.enabled() && mayUse(box, one, person(who)) && rights.visible(who, one) && (!seat || seat.employee === who)
  }
  const jobLive = (agent: string, id: string) => {
    const job = box.one('job', id), who = person(agent)
    return rights.enabled() && !box.one('house', 'house')?.still && !!who?.agent && !who.off && !who.left
      && job?.agent === agent && (job.state === 'waiting' || job.state === 'running')
  }
  function write(one: Login, part: Partial<AccountsRecord>) {
    const before = row(one.id)
    box.quietly(() => box.put('accounts', { ...(before ?? { id: one.id, client: '', by: one.by, at: clock() }), ...part }))
  }
  function record(one: Login, who: string, event: 'open' | 'count-unread' | 'signed-in' | 'failed' | 'ended') {
    const at = clock(), recent = row(one.id)?.recent ?? []
    write(one, { recent: [...recent, { at, who, event }].slice(-40), ...(event === 'signed-in' || event === 'count-unread' ? { last: at } : {}) })
  }
  async function end(id: string) {
    const lease = leases.get(id)
    if (!lease) return
    leases.delete(id)
    clearTimeout(lease.expires)
    await runner?.stop(lease.action.nonce).catch(() => {})
    if (login(lease.login.id) && row(lease.login.id)) record(lease.login, lease.person, 'ended')
  }
  function revoke(session?: string) {
    for (const [id, lease] of leases) if (session === lease.session || !lease.valid()) void end(id)
  }
  const unsubscribe = box.subscribe(() => revoke())
  async function start(one: Login, who: Principal, action: Start['action'], permitted: () => boolean) {
    if (!host?.house || !runner?.ready() || !one.set || !one.user || !permitted()) return unavailable()
    if (Array.from(leases.values()).some(lease => lease.login.id === one.id)) return unavailable()
    const id = crypto.randomUUID(), nonce = crypto.randomUUID(), at = clock(), until = at + TTL
    const input: Start = { house: host.house, account: one.id, mailbox: one.user, action, until, nonce }
    const valid = () => {
      const current = login(one.id)
      return leases.has(id) && clock() < until && rights.active(who.session) && !!current && current.user === one.user &&
        current.set?.at === one.set?.at && current.by === one.by && current.url === one.url && permitted()
    }
    const lease: Lease = { ...who, login: one, action: input, valid, expires: setTimeout(() => void end(id), TTL) }
    leases.set(id, lease)
    try {
      record(one, who.person, 'open')
      if ((await box.settled()).state !== 'saved' || !valid()) return unavailable()
      const word = await rights.unlock(one)
      if (!word || !valid()) return unavailable()
      const result = await runner.start(input, word)
      if (!valid()) { await runner.stop(nonce); return unavailable() }
      const code = result.code
      if (code && (code.account !== one.id || code.nonce !== nonce || code.mailbox !== one.user ||
        !Number.isSafeInteger(code.received) || code.received < at || code.received > clock() ||
        clock() >= code.received + 120000 || !/^\d{6}$/.test(code.digits))) return unavailable()
      if (action === 'count-unread') {
        if (code || !Number.isSafeInteger(result.count) || result.count! < 0) return unavailable()
        record(one, who.person, 'count-unread')
        await end(id)
        return { count: result.count! }
      }
      record(one, who.person, 'signed-in')
      if (!valid()) return unavailable()
      const screen: Screen = { address: '/accounts/screen/' + id, until, ...(code ? { code: { digits: code.digits, until: code.received + 120000 } } : {}) }
      return { screen }
    } catch {
      if (login(one.id) && row(one.id)) record(one, who.person, 'failed')
      await end(id)
      return unavailable()
    }
  }
  async function desk(who: string): Promise<Desk> {
    let lost = false
    const costs = rights.prices(who) && host?.spend ? await host.spend().catch(() => { lost = true; return [] }) : []
    const allowedIDs = new Set(box.all('accounts').flatMap(meta => {
      const one = login(meta.id)
      return one && rights.visible(who, one) && mayUse(box, one, person(who)) && meta.commitment ? [meta.commitment] : []
    }))
    return { online: !!runner?.ready(), costs: costs.filter(c => allowedIDs.has(c.id)).map(({ id, monthly, renew, currency }) => ({ id, monthly, renew, currency })), ...(lost ? { lost: true as const } : {}) }
  }
  async function open(id: string, who: Principal) {
    const one = login(id)
    if (!one) return unavailable()
    const result = await start(one, who, 'view', () => {
      const current = login(id)
      return !!current && allowed(who.person, current)
    })
    if (!result.screen) return unavailable()
    return result.screen
  }
  async function frame(id: string, who: Principal, close = false) {
    const s = leases.get(id)
    if (!s || s.person !== who.person || s.session !== who.session || s.action.action !== 'view') return unavailable()
    if (close) { await end(id); return }
    if (!s.valid()) { await end(id); return unavailable() }
    const pixels = await runner!.frame(s.action.nonce).catch(() => null)
    if (!s.valid() || !pixels || !pixels.length || pixels.length > 4000000) { await end(id); return unavailable() }
    return pixels
  }

  // An agent can only ask through its existing job. Polling a finished job cannot run it again.
  function report(agent: string, job: string, account: string) {
    const one = login(account), meta = row(account), req = meta?.request
    if (!one || !one.set || meta?.seat || !jobLive(agent, job)) return 'Unavailable'
    if (req && req.agent === agent && req.job === job) {
      if (req.state === 'done') return 'Unread messages: ' + req.count
      if (req.until <= clock() || req.state === 'failed' || req.state === 'denied') return 'Closed'
      return 'Waiting for the keeper'
    }
    if (!runner?.ready() || req && (req.state === 'running' || req.state === 'waiting' && req.until > clock())) return 'Unavailable'
    const at = clock()
    write(one, { request: { id: crypto.randomUUID(), agent, job, at, until: at + 300000, state: 'waiting', set: one.set.at } })
    return 'Waiting for the keeper'
  }
  async function decide(id: string, request: string, who: Principal, allow: boolean) {
    const one = login(id), req = row(id)?.request
    const keeper = () => {
      const current = login(id)
      return !!current && keeps(current, person(who.person)) && rights.visible(who.person, current) && !row(id)?.seat
    }
    if (!one || !req || req.id !== request || req.state !== 'waiting' || req.until <= clock() || !keeper() || !rights.active(who.session)) return unavailable()
    const change = (state: Permission['state'], count?: number) => write(one, { request: { ...req, state, decidedBy: who.person, ...(count !== undefined ? { count } : {}) } })
    // Claim before yielding. A crash leaves a consumed grant, never a second runnable job.
    change(allow ? 'running' : 'denied')
    if ((await box.settled()).state !== 'saved') return unavailable()
    if (!allow) return
    const valid = () => req.until > clock() && keeper() && jobLive(req.agent, req.job) && login(id)?.set?.at === req.set &&
      row(id)?.request?.id === req.id && row(id)?.request?.state === 'running'
    try {
      const result = await start(one, { person: req.agent, session: who.session }, 'count-unread', valid)
      if (!valid() || result.count === undefined) return unavailable()
      change('done', result.count)
    } catch {
      if (row(id)?.request?.id === req.id) change('failed')
      return unavailable()
    } finally { await box.settled() }
  }
  return { desk, open, frame, report, decide, revoke, async close() { unsubscribe(); await Promise.all(Array.from(leases.keys(), end)) } }
}
