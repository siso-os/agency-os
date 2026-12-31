// origin: siso build, on a partner's rules. What waits, one line each: how many, and the way to that very list.
import { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import type { Good } from '../till/goods.ts'
import { useAll, useBox } from '../base/box.ts'
import { to } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { useLeadWords } from './lead-said.ts'
import { QUIET, todoOf } from './next.ts'
import { fill } from './said.ts'
import { useNowStamp } from './use.ts'

export function Waits({ goods }: { goods: Good[] }) {
  const t = useLeadWords(), has = useHas(), box = useBox(), now = useNowStamp(), pitches = useAll('pitch'), copies = useAll('copy'), outlets = useAll('outlet'), stints = useAll('stint'), all = useMemo(() => todoOf(box, goods, now), [box, goods, now, pitches, copies, outlets, stints])
  return (
    <section className="ws-mk-part" aria-label={t.waiting}>
      <header><h2>{t.waiting}</h2></header>
      {all.length ? <ul className="ws-mk-rows">{all.map((one) => { const open = has(one.to[0]!), inside = <><span>{fill(t[`w_${one.is}`], { n: QUIET })}</span><b data-bad={one.is === 'failed' || undefined}>{formatNumber(one.n)}</b>{open ? <ChevronRight aria-hidden="true" /> : null}</>; return <li key={one.is}>{open ? <a className="ws-mk-wait" href={to(...one.to)}>{inside}</a> : <div className="ws-mk-wait">{inside}</div>}</li> })}</ul> : <p>{t.noWait}</p>}
    </section>
  )
}
