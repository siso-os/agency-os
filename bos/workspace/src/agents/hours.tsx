// origin: siso build. The last day of an agent, half an hour to a bar: when it was at work, how much, and where it had to stop and ask.
import type { CSSProperties } from 'react'
import type { Deed } from '../base/model.ts'
import { clock, count, dayStart } from '../base/words.ts'

const DAY = 86_400_000, BARS = 48
export function Hours({ deeds, now, label, hours }: { deeds: Deed[]; now: number; /** "thing|things done in a day" */ label: string; /** The hours written under it. */ hours?: boolean }) {
  const from = now - DAY, bars = Array.from({ length: BARS }, () => ({ done: 0, asks: 0, no: 0 }))
  for (const one of deeds) if (one.at > from && one.at <= now) { const bar = bars[Math.min(BARS - 1, Math.floor((one.at - from) / DAY * BARS))]!; if (one.state === 'asks') bar.asks += 1; else if (one.state === 'done') bar.done += 1; else bar.no += 1 }
  const most = Math.max(4, ...bars.map((one) => one.done + one.asks + one.no)), all = bars.reduce((n, one) => n + one.done + one.asks + one.no, 0)
  const marks = [0, 6, 12, 18, 24, 30, 36, 42].map((hour) => dayStart(from) + hour * 3_600_000).filter((at) => at > from && at < now)
  return (
    <div className="ws-hours" role="img" aria-label={count(all, label)} data-tall={hours || undefined}>
      {marks.map((at) => <i key={at} data-mark="" style={{ insetInlineStart: `${(at - from) / DAY * 100}%` }}>{hours ? <small>{clock(at)}</small> : null}</i>)}
      <div>{bars.map((one, n) => { const sum = one.done + one.asks + one.no; return <i key={n} data-is={one.asks ? 'asks' : one.done ? 'done' : one.no ? 'no' : undefined} style={{ '--h': sum ? `${22 + Math.sqrt(sum / most) * 78}%` : '0%', '--n': n } as CSSProperties} /> })}</div>
    </div>
  )
}
