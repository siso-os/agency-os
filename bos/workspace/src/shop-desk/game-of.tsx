// origin: siso build. What the shop's game can bring and how often, as its owner sets it. The chance stands beside each prize, and it is the one customers read.
import { Plus } from 'lucide-react'
import { wayOf, type Front, type Section } from '../shop-brand/front.ts'
import { PLAN } from '../shop-brand/rewards.ts'
import { isGame } from '../shop/perks.ts'
import { Away, Whole } from './parts.tsx'
import { put, type Says } from './say.ts'

const MOST = 5
export function GameOf({ of, front, t, write }: { of: Section; front: Front; t: Says; write: (front: Front) => void }) {
  const plan = front.plan ?? PLAN, all = plan.game ?? PLAN.game!, sum = all.reduce((n, one) => n + one.many, 0), keep = (game: typeof all) => write({ ...front, plan: { ...plan, game } })
  return <div className="ws-shopd-field"><span>{t.gameGives}</span>
    <ol className="ws-shopd-items">{all.map((one, n) => <li key={n}><div className="ws-shopd-pair"><Whole label={t.gamePoints} most={100_000} value={one.points} onKeep={(points) => keep(all.with(n, { ...one, points: points ?? 0 }))} /><Whole label={t.gameMany} least={1} most={10_000} value={one.many} onKeep={(many) => keep(all.with(n, { ...one, many: many ?? 1 }))} /></div>
      <small>{put(t.gameOdds, { n: Number((one.many * 100 / Math.max(1, sum)).toPrecision(2)) })}</small>{all.length > 1 ? <span className="ws-shopd-order"><Away label={`${t.out}: ${one.points}`} onClick={() => keep(all.toSpliced(n, 1))} /></span> : null}</li>)}</ol>
    {all.length < MOST ? <button type="button" className="ws-quiet" onClick={() => keep([...all, { points: 10, many: 10 }])}><Plus aria-hidden="true" />{t.gameAdd}</button> : null}
    {isGame(of) || !wayOf(of) ? null : <p>{t.gameJars}</p>}{front.home.some((one) => one.on && one.kind === 'rewards') ? null : <p>{t.gameCard}</p>}<p>{t.gameLaw}</p></div>
}
