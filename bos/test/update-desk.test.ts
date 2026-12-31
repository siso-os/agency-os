import { expect, it } from 'vitest'
import { signal } from '../workspace/src/stores/door.ts'
import { advance, issue, plan } from '../workspace/src/stores/updates.ts'
import type { World } from '../workspace/src/base/line.ts'
import type { Store, Run } from '../workspace/src/stores/kinds.ts'

const at = Date.now()
const input = { id: 'friday', at, by: 'owner', title: 'v1.0.1', limit: 10 }
function fleet() {
  const stores = Array.from({ length: 10 }, (_, i) => ({
    id: i === 9 ? 'team-agency' : 'shop-' + i, house: 'house-' + i,
    signal: { at, version: 'v1.0.0', up: true, checkout: true }
  })) as Store[]
  const runs: Run[] = []
  const here = {
    all: (kind: string) => kind === 'stores' ? stores : runs,
    one: (kind: string,id: string) => kind === 'stores' ? stores.find(s=>s.id===id) : undefined,
  } as unknown as World
  return { stores, runs, here }
}

it('shows an incomplete release and refuses to promote even with a matching public version', () => {
  const { stores, here } = fleet()
  const run = plan(here,input)!
  const first = stores.find(s=>s.id===run.results[0]!.store)!
  const seen = { ...first.signal!, at: at+1, version:input.title, run:input.id, open:2, target:input.title,
    currency:'USD', days:Array.from({length:14},(_,i)=>({day:new Date(at+1-(13-i)*86400000).toISOString().slice(0,10),orders:0,sales:0})) }
  first.signal = seen
  first.look = { ...seen }
  expect(issue(first,run.results[0],at+2)).toBe('partial')
  expect(advance(here,run,at+2).results[0]!.state).not.toBe('good')
  expect(signal(seen,at+2)).toBe(true)
})

it('accepts health alone and rejects partial analytics or malformed open-file counts', async () => {
  const { stores } = fleet()
  const status = stores[0]!.signal!
  expect(signal(status, at)).toBe(true)
  expect(signal({...status,currency:'USD'}, at)).toBe(false)
  expect(signal({...status,days:[]}, at)).toBe(false)
  expect(signal({...status,open:-1,target:'v1'}, at)).toBe(false)
  expect(issue(stores[0]!,undefined,at)).toBeUndefined()
  const { receipt } = await import('../bin/follow.mjs')
  expect(receipt(status, false, () => { throw Error('do not read sales') })).toEqual(status)
})

it('requires the agency first, fails closed on a missing or held pilot and stops for a genuine failure', () => {
  const { here, stores } = fleet()
  const agency = stores[9]!
  const run = plan(here,input)!
  expect(run.results.filter(r=>r.state==='sent').map(r=>r.store)).toEqual([agency.id])
  agency.signal = {...agency.signal!,at:at+1,run:input.id,failed:true}
  expect(advance(here,run,at+2).state).toBe('stopped')
  agency.hold = {version:'v1',reason:'review'}
  expect(plan(here,input)).toBeUndefined()
  delete agency.hold
  delete agency.signal
  expect(plan(here,input)).toBeUndefined()
  stores.pop()
  expect(plan(here,input)).toBeUndefined()
})

it('records a silent client as an open case and sends a healthy replacement before releasing the rest', () => {
  const { here, stores } = fleet()
  const run = plan(here,input)!
  const agency = stores[9]!
  const fresh = {at:at+100,version:input.title,up:true,checkout:true,run:input.id}
  agency.signal = fresh
  agency.look = fresh
  const pilot = advance(here,run,at+200)
  expect(pilot.results.filter(r=>r.state==='sent').map(r=>r.store)).toEqual(['shop-0'])
  const later = at+3600000+201
  const next = advance(here,pilot,later)
  const missed = next.results.find(r=>r.store==='shop-0')!
  expect(missed.state).toBe('unreachable')
  expect(issue(stores[0]!,missed,later)).toBe('unreachable')
  expect(next.results.filter(r=>r.state==='sent').map(r=>r.store)).toEqual(['shop-1'])
  expect(next.ring).toBe(2)
  stores[1]!.signal = {...fresh,at:later+1}
  stores[1]!.look = {...fresh,at:later+2}
  expect(advance(here,next,later+3).ring).toBe(3)
})

it('allows only an explicit urgent replacement for a stalled run and never skips the agency', () => {
  const { here, runs, stores } = fleet()
  const run = plan(here,input)!
  runs.push(run)
  const urgent = {...input,id:'urgent',title:'v1.0.2',supersedes:run.id}
  expect(plan(here,{...urgent,at:at+1})).toBeUndefined()
  const later = at+3600001
  expect(plan(here,{...urgent,at:later,supersedes:undefined})).toBeUndefined()
  const replacement = plan(here,{...urgent,at:later})!
  expect(replacement.supersedes).toBe(run.id)
  expect(replacement.results.filter(r=>r.state==='sent').map(r=>r.store)).toEqual([stores[9]!.id])
  const stalled = advance(here,run,later)
  expect(stalled.results.filter(r=>r.state==='sent')).toHaveLength(0)
  expect(stalled.results[0]!.state).toBe('unreachable')
})
