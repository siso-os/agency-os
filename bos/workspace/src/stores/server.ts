// origin: siso build. Recompute the whole assignment here. A page cannot promote a ring, invent a report or clear another person's hold.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { stores } from './kinds.ts'
import { valid, textOk } from './import.ts'
import { connect, latest, mayPush, pin, plan, stopped, version } from './updates.ts'
import { isOn } from '../own/block.ts'

export const sees: SeesFor<typeof stores> = {
  stores: (me, _one, {customers}) => customers(me),
  storeRun: (me, _one, {customers}) => customers(me),
}
const recent = (at: number) => Number.isSafeInteger(at) && Math.abs(at-Date.now()) < 300000
export const writes: WritesFor<typeof stores> = {
  stores: ({me,was,now,here,same}) => {
    if(!now || !isOn(here.one('house','house')!, 'stores')) return 'fixed'
    if(!was) return (!now.house || mayPush(here,me)) && now.by===me.id && valid(now) && !here.all('stores').some(s=>s.address===now.address) || 'fixed'
    if(!mayPush(here,me)) return 'role'
    const last = Array.isArray(now.history) && now.history.at(-1)
    if(!last || !recent(last.at)) return 'fixed'
    if(!was.house && !was.signal && version(now.house)) return same(now,connect(was,now.house,me.id,last.at)) || 'fixed'
    if(!was.signal || (now.hold && !textOk(now.hold.reason))) return 'fixed'
    return same(now,pin(was,now.hold?.reason ?? '',me.id,last.at)) || 'fixed'
  },
  storeRun: ({me,was,now,here,same}) => {
    if(!mayPush(here,me) || !isOn(here.one('house','house')!,'stores')) return 'role'
    if(!now) return 'fixed'
    if(was) return was.state==='running' && latest(here)?.id===was.id && !!now.stopped && recent(now.stopped.at) && same(now,stopped(was,me.id,now.stopped.at)) || 'fixed'
    return now.by===me.id && recent(now.at) && same(now,plan(here,now)) || 'fixed'
  },
}
export const forget: ForgetFor<typeof stores> = { stores:'open', storeRun:'open' }
