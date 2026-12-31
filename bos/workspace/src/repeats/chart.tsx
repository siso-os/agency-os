// origin: siso build. Twelve months of what comes back by itself. A column is what stood at the end of the month; its bright top came in it, the hollow above it went.
import { useState, type CSSProperties } from 'react'
import { useHouse } from '../base/box.ts'
import { monthSays, put, useT } from './say.ts'
import { useSum } from './sentence.tsx'
import type { Moved } from './terms.ts'

export function Months({ all }: { all: Moved[] }) {
  const t = useT(), { lang } = useHouse(), sum = useSum(), [at, setAt] = useState(all.length - 1), most = Math.max(1, ...all.map((one) => one.end + one.left + one.less)), here = all[Math.min(at, all.length - 1)]!
  const moved = (one: Moved) => (['began', 'more', 'less', 'left'] as const).filter((what) => one[what] > 0).map((what) => put(t[what], { sum: sum(one[what]) })).join(', ') || t.still
  const share = (n: number) => `${(n / most) * 100}%`
  return (
    <figure className="ws-rep-months" onPointerLeave={() => setAt(all.length - 1)}>
      <div role="group" aria-label={t.chart}>{all.map((one, n) => { const came = Math.min(one.end, one.began + one.more), went = one.left + one.less; return (
        <button key={one.month} type="button" aria-label={`${put(t.atEnd, { month: monthSays(lang, one.month), sum: sum(one.end) })}. ${moved(one)}`} aria-pressed={one === here} onPointerEnter={() => setAt(n)} onFocus={() => setAt(n)} onClick={() => setAt(n)}>
          <span style={{ '--went': share(went), '--came': share(came), '--stood': share(one.end - came) } as CSSProperties}>{went ? <i data-of="went" /> : null}{came ? <i data-of="came" /> : null}<i data-of="stood" /></span><small>{monthSays(lang, one.month, true)}</small>
        </button>
      ) })}</div>
      <figcaption aria-hidden="true"><b>{put(t.atEnd, { month: monthSays(lang, here.month), sum: sum(here.end) })}</b><span>{moved(here)}</span></figcaption>
    </figure>
  )
}
