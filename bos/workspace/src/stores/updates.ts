// origin: siso build. A release needs both a report and an independent public check. A command always names the version it replaces.
import { isOwner, type World } from '../base/line.ts'
import { newId, type Person } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import type { Store, Run, Result } from './kinds.ts'

export const DAY = 86400000
export const version = (s: unknown): s is string => typeof s === 'string' && /^[a-z0-9][a-z0-9._+-]{0,63}$/i.test(s)
export const latest = (here: World) => here.all('storeRun').reduce<Run | undefined>((a,b) => !a || b.at > a.at ? b : a, undefined)
// The existing Manager role can build, change outside pages and manage all customers. No role is never a grant.
function manager(here: World, me: Person | undefined) {
  return !!me && !me.left && me.access !== 'guest' && (isOwner(me) || !!me.roles?.some(id => {
    const r = here.one('role', id)
    return r?.builds && r.parts.customers?.sees === 'all' && r.parts.customers.change && r.parts.outside?.change
  }))
}
export function mayPush(here: World, me: Person | undefined) {
  return manager(here, me) && (!me?.agent || manager(here, here.one('person', me.boss)))
}
export const stateOf = (s: Store, now: number) => !s.signal ? 'draft' : !s.signal.up || s.signal.at < now - DAY ? 'away' : 'live'
export function disagrees(s:Store) {
  const {look,signal}=s
  return !!look && !!signal && (look.version!==signal.version || look.up!==signal.up || look.checkout!==signal.checkout)
}
export function issue(s: Store, result: Result | undefined, now: number): 'failed' | 'away' | 'broken' | 'quiet' | 'mismatch' | 'partial' | 'unreachable' | undefined {
  if (result?.state === 'unreachable') return 'unreachable'
  if (s.signal?.open) return 'partial'
  if (result?.state === 'failed') return 'failed'
  const seen = s.signal
  if (!seen) return
  if (disagrees(s)) return 'mismatch'
  if (stateOf(s,now) === 'away') return 'away'
  if (!seen.checkout) return 'broken'
  // Compare the current empty streak with the longest previous gap in the same store.
  let gap = 0, usual = 0, active = 0
  for (const d of seen.days ?? []) {
    if (d.orders) { usual = Math.max(usual, gap); gap = 0; active++ } else gap++
  }
  if (active >= 3 && gap > usual) return 'quiet'
}
export function totals(s: Store) {
  return s.signal?.days?.slice(-7).reduce((sum,d) => ({orders:sum.orders+d.orders,sales:sum.sales+d.sales}), {orders:0,sales:0})
}
export const REPORT_TIMEOUT = DAY / 24
const expired = (r: Result, now:number) => r.state==='sent' && r.sent!==undefined && now-r.sent>=REPORT_TIMEOUT
export const stalled = (run:Run, now:number) => run.state==='running' && run.results.some(r =>
  r.ring===run.ring && (expired(r,now) || r.state==='unreachable' || r.state==='failed'))
const untouched = (r: Result) => r.state === 'sent' || r.state === 'waiting'
export function advance(here: World, previous: Run, now: number): Run {
  if (previous.state !== 'running') return previous
  const run: Run = {...previous, results:previous.results.map(r => ({...r}))}
  for (const r of run.results) {
    if (!untouched(r) && !((r.state === 'failed' || r.state === 'good') && r.ring === run.ring)) continue
    const s = here.one('stores', r.store), seen = s?.signal
    if (s?.hold || seen?.open) r.state = 'held'
    else if (!seen || !s?.house) r.state = 'moved'
    else if (r.sent && seen.run === run.id && seen.at > r.sent) {
      if (seen.failed || !seen.up || !seen.checkout || seen.at < now - DAY) r.state = 'failed'
      else if (seen.version !== r.to) r.state = seen.version === r.from ? 'sent' : 'moved'
      else if (s.look && s.look.run === run.id && s.look.at > r.sent)
        r.state = s.look.up && s.look.checkout && s.look.version === r.to ? 'good' : 'failed'
      else r.state = 'sent'
    } else if (seen.version !== r.from) r.state = 'moved'
    if (expired(r,now)) r.state = 'unreachable'
    if (!untouched(r) && r.at === undefined) r.at = now
  }
  while (run.ring <= 3) {
    const pilot = run.agency && run.results.find(r => r.store===run.agency)
    // The agency cannot be replaced by a client. Hold its failed or missing check for review.
    if (pilot && pilot.state!=='good' && !untouched(pilot)) {
      if (pilot.state==='failed') return stopped(run,'server',now)
      return run
    }
    const group = run.results.filter(r => r.ring === run.ring && !['held','moved','unreachable'].includes(r.state))
    // Preserve the pilot gate when the only assigned client has stopped reporting.
    if (!group.length && run.ring<3 && run.results.some(r=>r.ring===run.ring && r.state==='unreachable')) {
      const substitute=run.results.find(r=>{
        const s=here.one('stores',r.store)
        return r.state==='waiting' && s && stateOf(s,now)==='live' && s.signal?.checkout && !s.signal.failed
      })
      if (substitute) { substitute.ring=run.ring; group.push(substitute) }
      else if (run.results.some(r=>r.state==='waiting')) return run
    }
    for (const r of group) if (r.state === 'waiting') { r.state = 'sent'; r.sent = now }
    const bad = group.filter(r => r.state === 'failed').length
    if (bad * 100 > group.length * run.limit) {
      run.state = 'stopped'; run.stopped = {by:'server', at:now}; return run
    }
    if (group.some(r => r.state !== 'good')) return run
    if (run.ring === 3) { run.state = 'done'; return run }
    run.ring++
  }
  return run
}
export function plan(here: World, input: Pick<Run,'id'|'at'|'by'|'title'|'limit'|'back'|'supersedes'>): Run | undefined {
  const {id,at,by,title,limit,back,supersedes} = input, last = latest(here)
  if (last?.state==='running') {
    if (back || supersedes!==last.id || !stalled(last,at) || title===last.title) return
  } else if (supersedes!==undefined) return
  if (!version(id) || !version(title) || !Number.isInteger(limit) || limit < 0 || limit > 100 || (last && (at <= last.at || id===last.id))) return
  if (back && (last?.id !== back || last.back || title !== 'rollback')) return
  const order = new Map(last?.results.map(r=>[r.store,r]))
  const results: Result[] = []
  let n = 0
  const stores = here.all('stores')
  // Reserve the agency house for the first installation. Older desks used a namespaced agency id.
  const agencies = stores.filter(s=>s.house==='agency' || s.id==='agency' || s.id.endsWith('-agency'))
  const pilot = agencies[0]
  if (!back && (agencies.length!==1 || !pilot?.house || pilot.hold || !pilot.signal || pilot.signal.open)) return
  const verified = !back && pilot?.signal?.version===title
  if (verified && (!pilot?.signal?.checkout || !pilot.signal.up || pilot.signal.failed || pilot.signal.at<at-DAY ||
    !pilot.look || pilot.look.at<at-DAY || disagrees(pilot))) return
  const agency = !back && !verified ? pilot?.id : undefined
  const all = stores.filter(s => s.house && s.signal).sort((a,b)=>a.id===agency ? -1 : b.id===agency ? 1 : a.id < b.id ? -1 : 1)
  const tenth = Math.ceil(all.filter(s => !s.hold && !s.signal?.open).length / 10), first = agency ? 1 : Math.min(3,tenth)
  for (const s of all) {
    const from = s.signal!.version, was = order.get(s.id)
    if (back && (!was || !was.sent || from !== was.to || s.signal!.run !== back)) continue
    const to = back ? was!.from : title
    if (to === from) continue
    const ring = back || n < first ? 1 : n < first + tenth ? 2 : 3
    results.push({store:s.id, from, to, ring, state:s.hold || s.signal?.open ? 'held' : 'waiting'})
    if (!s.hold && !s.signal?.open) n++
  }
  if (!n) return
  return advance(here,{id,by,at,title,limit,ring:1,state:'running',results,...(agency ? {agency} : {}),...(supersedes ? {supersedes} : {}),...(back ? {back} : {})},at)
}
export const stopped = (run: Run, by: string, at: number): Run => ({...run,state:'stopped',stopped:{by,at}})
export function change(box: Box, action: 'push'|'urgent'|'stop'|'back', title = '', limit = 10) {
  if (!mayPush(box,box.one('person',box.me))) return
  const last = latest(box), at = Math.max(Date.now(), (last?.at ?? 0)+1), by = box.me
  if (action === 'stop') return last?.state === 'running' ? box.put('storeRun', stopped(last,by,at)) : undefined
  if ((action === 'back' || action === 'urgent') && !last) return
  const run = plan(box,{id:newId(),at,by,title,limit,...(action==='urgent' ? {supersedes:last!.id} : {}),...(action === 'back' ? {back:last!.id,title:'rollback',limit:100} : {})})
  return run && box.put('storeRun',run)
}
export function pin(s: Store, reason: string, by: string, at: number): Store {
  const {hold: _held,...rest} = s
  return {...rest,...(reason ? {hold:{version:s.signal!.version,reason}} : {}),
    history:[...s.history,{by,at,what:reason ? 'hold' as const : 'release' as const,detail:reason}]}
}

export function connect(s:Store, house:string, by:string, at:number): Store {
  return {...s,house,history:[...s.history,{by,at,what:'connect',detail:house}]}
}
