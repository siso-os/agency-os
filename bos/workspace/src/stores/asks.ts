// origin: siso build. One reminder, even when many shops go quiet together.
import type { Box } from '../base/box.ts'
import type { Ask } from '../modules.tsx'
import { to, type Lang } from '../base/kind.ts'
import { issue, latest } from './updates.ts'
export function asksOf(box:Box,lang:Lang):Ask[] {
  const now=Date.now(), results=new Map(latest(box)?.results.map(r=>[r.store,r]))
  const some=box.all('stores').filter(s=>issue(s,results.get(s.id),now))
  return some.length?[{id:'stores',at:some[0]!.signal?.at??some[0]!.at,title:lang==='vi'?some.length+' cửa hàng cần xem':some.length+' stores need attention',line:some[0]!.title,href:to('stores')}]:[]
}
