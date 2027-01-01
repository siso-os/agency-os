// origin: a partner's screen, taken over as code and set on the box. The points of one customer: how many, when the next ones end, what they could take now,
// single-use coupon minting and list, and line by line where points come from.
import { useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { Button, Input, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { Coupon } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { offWords } from '../till/fold.tsx'
import { exact, fill, numbered } from '../till/said.ts'
import { cancelCoupon, couponDay, couponsOf, mintFromGift } from './coupons.ts'
import { dayOn } from './parts.tsx'
import { pointsOf, type PointLine } from './points.ts'
import { useT } from './said.ts'

export function usePoints(row: string | undefined) {
  const box = useBox(), { points: plan } = useHouse(), orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill'), coupons = useAll('coupon'), now = useNow(3_600_000)
  return useMemo(() => (plan && row ? { plan, ...pointsOf(box, row, plan, Math.max(now, Date.now())) } : undefined), [box, row, plan, orders, payments, bills, coupons, now])
}
export function PointsPart({ row }: { row: string }) {
  const t = useT(), points = usePoints(row); if (!points || (!points.lines.length && !points.has)) return null
  const can = points.plan.gifts.filter((one) => !one.offNow && one.points <= points.has)
  return (
    <section className="ws-cust-points"><header className="ws-cust-over"><h2>{t.points}</h2><Button variant="ghost" size="sm" onClick={() => go('customers', row, 'points')}>{t.pointsSee}</Button></header>
      <strong>{numbered(points.has)}</strong>
      {points.ends ? <p>{fill(t.pointsEnds, { n: numbered(points.ends.points), day: dayOn(points.ends.at) })}</p> : null}
      {can.length ? <p>{fill(t.pointsCan, { what: can.map((one) => one.name).join(', ') })}</p> : null}
    </section>
  )
}
const says = (one: PointLine, t: ReturnType<typeof useT>) => ({ order: t.pOrder, back: t.pBack, gift: t.pGift, kept: t.pKept, end: t.pEnd })[one.why]

function couponBadge(one: Coupon, today: string, t: ReturnType<typeof useT>): { tone: 'ok' | 'quiet' | 'warn' | 'crit'; label: string } {
  if (one.state === 'used') return { tone: 'quiet', label: t.couponUsed }
  if (one.state === 'cancelled') return { tone: 'crit', label: t.couponCancelled }
  if (one.until && today > one.until) return { tone: 'warn', label: t.couponExpired }
  return { tone: 'ok', label: t.couponReady }
}

export function PointsBook({ row, name }: { row: string; name: string }) {
  const box = useBox(), { currency } = useHouse(), t = useT(), { toast } = useToast(), points = usePoints(row), allCoupons = useAll('coupon')
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [why, setWhy] = useState('')
  const today = couponDay()
  const mine = useMemo(() => couponsOf(box, row), [box, row, allCoupons])
  if (!points) return null

  const rewards = [...points.plan.gifts].filter((one) => !one.offNow).sort((a, z) => a.points - z.points)
  const mint = (giftId: string) => {
    const res = mintFromGift(box, row, giftId)
    if (res.ok) toast({ type: 'success', title: fill(t.couponMinted, { code: res.coupon.code }) })
  }
  const doCancel = (id: string) => {
    const res = cancelCoupon(box, id, why)
    if (res.ok) {
      setCancelling(null)
      setWhy('')
      toast({ type: 'success', title: t.couponCancelledDone })
    }
  }

  return (
    <div className="ws-cust-form">
      <Two who={name} top={fill(t.pointsN, { n: numbered(points.has) })} under={points.ends ? fill(t.pointsEnds, { n: numbered(points.ends.points), day: dayOn(points.ends.at) }) : t.pointsStand} />
      {rewards.length ? (
        <section>
          <h2>{t.couponRewards}</h2>
          <ul className="ws-cust-rows ws-cust-pays">
            {rewards.map((gift) => {
              const short = points.has < gift.points
              const meta = [offWords(gift.off, currency), gift.least ? `>= ${exact(gift.least, currency)}` : '', gift.days ? `${gift.days}d` : ''].filter(Boolean).join(' · ')
              return (
                <li key={gift.id}>
                  <span className="ws-cust-what">
                    <b>{gift.name}</b>
                    <small>{fill(t.pointsN, { n: numbered(gift.points) })}{meta ? ` · ${meta}` : ''}</small>
                  </span>
                  <Button type="button" size="sm" variant={short ? 'ghost' : 'outline'} disabled={short} onClick={() => mint(gift.id)}>{t.couponMint}</Button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
      <section>
        <h2>{t.coupons}</h2>
        {!mine.length ? <p className="ws-cust-soft">{t.couponsNone}</p> : (
          <ul className="ws-cust-rows ws-cust-pays">
            {mine.map((one) => {
              const badge = couponBadge(one, today, t)
              const active = one.state === 'new' && (!one.until || today <= one.until)
              const details = [one.name, offWords(one.off, currency), one.until ? fill(t.couponUntil, { day: one.until }) : '', one.points === 0 ? t.couponFree : ''].filter(Boolean).join(' · ')
              return (
                <li key={one.id} data-off={active ? undefined : true}>
                  <span className="ws-cust-what">
                    <b>{one.code}</b>
                    <small>{details}</small>
                    {cancelling === one.id ? (
                      <span className="ws-cust-do">
                        <Input value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t.couponCancelWhy} autoComplete="off" />
                        <Button type="button" size="sm" disabled={!why.trim()} onClick={() => doCancel(one.id)}>{t.couponCancelDo}</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => { setCancelling(null); setWhy('') }}>{t.close}</Button>
                      </span>
                    ) : null}
                  </span>
                  <span className="ws-cust-gets">
                    <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                    {active && cancelling !== one.id ? <Button type="button" size="sm" variant="ghost" onClick={() => { setCancelling(one.id); setWhy('') }}>{t.couponCancel}</Button> : null}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <ul className="ws-cust-rows ws-cust-pays">{points.lines.map((one) => <li key={one.id}><span className="ws-cust-what"><b>{says(one, t)}</b><small>{dayOn(one.at)} · {one.id.startsWith('coupon:') || !one.of ? one.number : <a href={to('orders', one.of)}>{one.number}</a>}</small></span><span className="ws-cust-gets"><strong data-less={one.points < 0 || undefined}>{one.points < 0 ? '−' : '+'}{numbered(Math.abs(one.points))}</strong></span></li>)}</ul>
    </div>
  )
}
