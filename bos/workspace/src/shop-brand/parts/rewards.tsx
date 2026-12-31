// origin: a partner shop's rewards page (stamp card, points, tiers, streak) and two shops' small games. It shows the card the server sent and asks the server
// for everything that changes it. The page never says how many points somebody has or what they won.
import { useState } from 'react'
import { Check, Flame, Gift as GiftIcon, Lock } from 'lucide-react'
import { wayOf, type Section } from '../front.ts'
import { oddsOf } from '../rewards.ts'
import { useAwake, useMoment, useScratch, useTen } from '../move.ts'
import { useShop } from '../shop.ts'
import { fill } from '../words.ts'
import { Head, Pic } from './bits.tsx'

const EMPTY = { points: 0, tier: 0, left: 0, streak: { weeks: 0, grace: true }, days: [], last: [] }
export function Rewards({ of }: { of: Section }) {
  const on = useShop(), plan = on.front.plan!, card = on.card ?? EMPTY, known = !!on.card, stamps = plan.card ? on.card?.card ?? { filled: 0, places: plan.card.places, full: 0 } : undefined, [busy, wait] = useState(''), [got, show] = useState<{ gift: string; code: string } | null>(null), [failed, fail] = useState(false), [came, say] = useMoment(2400), today = card.days.at(-1)
  const run = (what: string, act: () => Promise<void> | void) => { if (busy) return; wait(what); fail(false); void Promise.resolve().then(act).catch(() => fail(true)).then(() => wait('')) }
  const swap = (gift: string) => run(gift, async () => { const back = await on.swap?.(gift); if (back && 'code' in back) show({ gift, code: back.code }); else fail(true) })
  return <section className="br-rewards" id={of.id}><Head over={of.over} title={of.title} say={of.say} />
    <div className="br-rewards-grid">
      {stamps ? <div className="br-stamps" data-in><p className="br-stamps-top"><b>{known ? on.t.yours : on.front.name}</b><span>{fill(on.t.stamps, { n: stamps.filled, all: stamps.places })}</span></p>
        <ol aria-hidden="true" style={{ '--br-n': stamps.places > 6 ? Math.ceil(stamps.places / 2) : stamps.places } as React.CSSProperties}>{Array.from({ length: stamps.places }, (_, n) => <li key={n} data-on={n < stamps.filled || undefined}>{n < stamps.filled ? <Check /> : n === stamps.places - 1 ? <GiftIcon /> : n + 1}</li>)}</ol><p>{fill(plan.card!.each === 'visit' ? on.t.stampDay : on.t.stamp, { n: stamps.places, points: plan.card!.worth })}</p></div> : null}
      <div className="br-points" data-in><p className="br-points-many"><b>{card.points.toLocaleString(on.lang)}</b> {on.t.points}</p><p>{fill(on.t.per, { sum: on.cost(plan.per) })}</p>
        <ul>{plan.gifts.map((one) => { const short = one.points - card.points; return <li key={one.id}><span className="br-mark"><GiftIcon aria-hidden="true" /></span><span><small>{one.points} {on.t.points}</small><b>{one.off ? fill(on.t.off, { sum: on.cost(one.off) }) : on.say(one.name)}</b></span>{got?.gift === one.id ? <output>{on.t.got}<b>{got.code}</b></output> : on.swap && known ? <button className="br-btn" data-as={short > 0 ? 'line' : 'main'} type="button" disabled={short > 0 || !!busy} onClick={() => swap(one.id)}>{short > 0 ? fill(on.t.togo, { n: short }) : on.t.swap}</button> : on.still && known && short <= 0 && on.inside ? <form method="post" action={on.post.basket}><input type="hidden" name="do" value="gift" /><button className="br-btn" data-as="main" type="submit" name="gift" value={one.id}>{on.t.swap}</button></form> : null}</li> })}</ul>
        {failed ? <p className="br-wrong" role="alert">{on.t.failed}</p> : null}{card.last.length ? <><h3>{on.t.last}</h3><dl>{card.last.map((one, n) => <div key={n}><dt>{on.t.why[one.why]}</dt><dd>{one.points > 0 ? '+' : ''}{one.points.toLocaleString(on.lang)}</dd></div>)}</dl></> : null}{known ? null : on.to.mine ? <a className="br-btn" data-as="main" href={on.to.mine}>{on.t.signin}</a> : <p>{on.t.noCard}</p>}{on.still && known && !on.inside ? <p>{on.t.swapLater}</p> : null}</div>
      {known && plan.visit !== undefined && card.days.length ? <div className="br-streak" data-in><p><Flame aria-hidden="true" /><b>{card.streak.weeks > 1 ? fill(on.t.weeks, { n: card.streak.weeks }) : card.streak.weeks ? on.t.week : on.t.noWeeks}</b></p><ol>{card.days.map((one) => <li key={one.day} data-on={one.came || undefined}><i>{one.came ? <Check aria-hidden="true" /> : null}</i>{new Intl.DateTimeFormat(on.lang, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${one.day}T00:00:00Z`))}</li>)}</ol><p>{card.streak.grace ? on.t.grace : on.t.noGrace}</p>{on.visit ? <button className="br-btn" data-as={today?.came ? 'line' : 'main'} type="button" disabled={!!today?.came || !!busy} onClick={() => run('visit', async () => { await on.visit!(); say() })}><span aria-live="polite">{today?.came || came ? on.t.wasHere : on.t.here}</span></button> : null}</div> : null}
    </div>
    {plan.tiers.length > 1 ? <><h3 className="br-tiers-say">{on.t.tiers}</h3><ol className="br-tiers">{plan.tiers.map((one, n) => { const state = !known ? '' : n === card.tier ? 'now' : n < card.tier ? 'past' : 'next'; return <li key={one.id} data-state={state || undefined} data-in><span className="br-tier-mark">{state === 'next' ? <Lock aria-hidden="true" /> : state === 'past' ? <Check aria-hidden="true" /> : n + 1}</span><small>{one.from ? fill(on.t.at, { n: one.from.toLocaleString(on.lang) }) : on.t.start}</small><b>{on.say(one.name)}</b><p>{fill(on.t.times, { n: (one.times / 100).toLocaleString(on.lang) })}</p>{one.perks?.map((each) => <p key={on.say(each)}>{on.say(each)}</p>)}{state === 'now' ? <em>{on.t.now}</em> : state === 'next' && n === card.tier + 1 ? <em>{fill(on.t.left, { n: card.left.toLocaleString(on.lang), name: on.say(one.name) })}</em> : null}</li> })}</ol></> : null}
  </section>
}

type Won = { points: number; again: boolean } | 'failed' | null
/** What came back from the server, in words. */
function Prize({ won }: { won: Won }) { const on = useShop(); return won === 'failed' ? <><b>{on.t.failed}</b></> : won ? <><b>{won.points ? fill(on.t.won, { n: won.points }) : on.t.nothingWon}</b><span>{on.t.again}</span></> : null }
/** A layer to rub off. The prize is asked for when it is open: it was not on the page before. */
function Scratch({ of }: { of: Section }) {
  const on = useShop(), [won, set] = useState<Won>(null), [asks, wait] = useState(false), open = () => { if (won || asks) return; wait(true); void (on.play?.('scratch') ?? Promise.resolve(undefined)).then((one) => set(one ?? 'failed'), () => set('failed')).then(() => wait(false)) }
  const { canvas, hands } = useScratch({ open, words: [on.t.scratch, on.t.scratchHow], off: !!won })
  return <section className="br-play" id={of.id} data-way="scratch"><Head over={of.over} title={of.title} say={of.say} middle /><div className="br-ticket"><div className="br-ticket-in" role="status" data-won={!!won && won !== 'failed' && won.points > 0 ? true : undefined}><Prize won={won} /></div>{won ? null : <canvas ref={canvas} data-asks={asks || undefined} aria-hidden="true" {...hands} />}</div>
    {won === 'failed' ? <button className="br-btn" data-as="line" type="button" onClick={() => set(null)}>{on.t.goAgain}</button> : won ? null : <button className="br-btn" data-as="line" type="button" disabled={asks} onClick={open}>{on.t.open}</button>}</section>
}
/** Stop the clock on ten. The numbers go dark after three seconds. How well it went is for fun; what it brings is the server's draw of the day. */
function TenSeconds({ of }: { of: Section }) {
  const on = useShop(), awake = useAwake(), [won, set] = useState<Won>(null), { now, press } = useTen(() => { if (!won || won === 'failed') void (on.play?.('ten') ?? Promise.resolve(undefined)).then((one) => set(one ?? null), () => set(null)) })
  const secs = (n: number) => (Math.abs(n) / 1000).toLocaleString(on.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), runs = now.state === 'runs' || now.state === 'dark', near = now.state === 'done' && Math.abs(now.off) <= 100
  return <section className="br-play" id={of.id} data-way="ten" data-state={near ? 'won' : now.state}>{of.shot ? <div className="br-scene"><Pic of={of.shot} alt="" fills /></div> : null}<div className="br-ten"><Head over={of.over} title={of.title} say={of.say} middle />
    <div className="br-ten-face"><svg viewBox="0 0 200 200" aria-hidden="true">{Array.from({ length: 60 }, (_, n) => <line key={n} x1="100" x2="100" y1={n % 5 ? 8 : 4} y2={n % 5 ? 13 : 16} transform={`rotate(${n * 6} 100 100)`} />)}</svg><i style={{ transform: `rotate(${now.state === 'dark' ? 0 : now.ms * .036}deg)` }} /><output aria-live="off">{now.state === 'dark' ? '?.??' : secs(now.ms)}</output></div>
    <button className="br-btn" data-as="light" type="button" disabled={!awake} onPointerDown={(e) => { e.preventDefault(); press() }} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press() } }}>{runs ? on.t.stopIt : now.state === 'done' ? on.t.goAgain : on.t.ready}</button>
    <p role="status">{now.state === 'done' ? <>{Math.abs(now.off) <= 20 ? on.t.dead : fill(now.off > 0 ? on.t.long : on.t.shortBy, { n: secs(now.off) })} {won && won !== 'failed' ? <b>{fill(on.t.forIt, { n: won.points })}</b> : null}</> : runs ? on.t.count : on.t.dark}</p></div></section>
}
const JAR = 'M22 34h56q7 0 7 8v62q0 10-10 10H25q-10 0-10-10V42q0-8 7-8z'
/** Three jars, one a day. A form with three buttons, so it works without a script; what is in it was drawn by the server, and how often each comes stands beside it. */
function Jars({ of }: { of: Section }) {
  const on = useShop(), game = on.still?.game, today = game?.today, may = !!game?.may && !today, count = (n: number) => n.toLocaleString(on.lang, { maximumSignificantDigits: 2 })
  return <section className="br-play" id={of.id} data-way="jars"><Head over={of.over} title={of.title} say={of.say} middle />
    <form className="br-jars" method="post" action={on.post.play}>{[1, 2, 3].map((n) => { const open = today?.pick === n; return <button key={n} type="submit" name="pick" value={n} disabled={!may} data-open={open || undefined} aria-label={fill(on.t.jar, { n })}><svg viewBox="0 0 100 120" aria-hidden="true"><path className="br-jar" d={JAR} /><rect className="br-jar-band" x="15" y="58" width="70" height="32" /><path className="br-jar-lid" d="M20 14h60q4 0 4 4v12H16V18q0-4 4-4z" /></svg><b aria-hidden="true">{open ? `+${today!.points.toLocaleString(on.lang)}` : n}</b></button> })}</form>
    <p className="br-jars-say" role="status">{today ? <><b>{today.points ? fill(on.t.jarGot, { n: today.points.toLocaleString(on.lang) }) : on.t.jarNone}</b> {on.t.jarBack}</> : game?.may ? on.t.jarOnce : on.t.jarFirst}</p>
    <div className="br-odds"><h3>{on.t.odds}</h3><ul>{oddsOf(on.front.plan!).map((one, n) => <li key={n}>{fill(one.points ? on.t.odd : on.t.oddNone, { n: count(one.of), points: one.points.toLocaleString(on.lang) })}</li>)}</ul><p>{on.t.fair}</p></div></section>
}
/** Without a server that draws there is no game: a prize nobody gives is a lie. */
export function Play({ of }: { of: Section }) { const on = useShop(); return wayOf(of) === 'jars' ? on.post.play ? <Jars of={of} /> : null : !on.play ? null : wayOf(of) === 'ten' ? <TenSeconds of={of} /> : <Scratch of={of} /> }
