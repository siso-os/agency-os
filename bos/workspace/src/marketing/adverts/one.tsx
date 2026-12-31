// origin: siso build. One advert: which product it is for, what came of it in four weeks, its days as a line, and what stands out in it.
import { TrendPlot } from '@siso-blocks/bos'
import { Field, StatusBadge, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu, SearchPick } from '@siso-blocks/bos/desk'
import { useBox } from '../../base/box.ts'
import { Ground } from '../../base/art.tsx'
import { Top } from '../../base/list.tsx'
import type { Advert } from '../../base/model.ts'
import { to } from '../../base/words.ts'
import { Picture } from '../../base/picture.tsx'
import type { Good } from '../../till/goods.ts'
import { dayShort } from '../dates.ts'
import { groundFor } from '../ground.ts'
import { Mark } from '../mark.tsx'
import { fill } from '../said.ts'
import { findGood } from '../use.ts'
import { NAMED, oddWords, useAdvertWords } from './said.ts'
import { addDays } from './stats.ts'
import { lineWords } from './study.tsx'
import { cameOf, type Work } from './today.ts'
import { backWords, coin, short } from './use-work.ts'

export function OneAdvert({ one, work, goods, may, onGone }: { one: Advert; work: Work | undefined; goods: Good[]; may: boolean; onGone: () => void }) {
  const t = useAdvertWords(), box = useBox(), { toast } = useToast(), until = one.days.at(-1)?.day, came = until ? cameOf(one.days, addDays(until, -27), until) : undefined, good = goods.find((each) => each.id === one.good), say = (n: number) => short(n, one.currency)
  const odd = work?.odds.odd.filter((each) => each.id === one.id) ?? [], line = work?.moves.lines.find((each) => each.id === one.id), rows = one.days.slice(-60).map((day) => ({ day: day.day, spent: day.spent, earned: day.earned ?? 0 })), sold = rows.some((day) => day.earned)
  const remove = () => { box.drop('advert', one.id); onGone(); toast({ type: 'success', title: fill(t.removed, { name: one.name }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return (
    <div className="ws-mk-adv">
      <div className="ws-mk-line"><span className="ws-mk-of"><Mark net={one.net} /><span className="ws-mk-small">{one.report?.platform ?? NAMED[one.net]}{until ? ` · ${t.last} ${dayShort(until)}` : ''}</span></span><span className="ws-mk-badges">{one.off ? <StatusBadge tone="quiet">{t.off}</StatusBadge> : null}{may ? <MoreMenu items={[{ id: 'off', label: one.off ? t.turnOn : t.turnOff, onSelect: () => { box.patch('advert', one.id, { off: one.off ? undefined : true }) } }, ...(good ? [{ id: 'other', label: t.otherGood, onSelect: () => { box.patch('advert', one.id, { good: undefined }) } }] : []), { id: 'drop', label: t.remove, onSelect: remove }]} /> : null}</span></div>
      {good?.picture ? null : <div className="ws-mk-adv-cover" aria-hidden="true"><Ground name={groundFor('advert', one.id)} quiet still /><Mark net={one.net} /><b>{one.name}</b></div>}
      {came && sold && came.back !== undefined ? <Top figure={backWords({ of: 'back' }, came.back, one.currency)} says={fill(t.backEach, { coin: coin(one.currency) })} line={fill(t.spentEarned, { spent: say(came.spent), earned: say(came.earned) })} /> : came ? <Top figure={came.each === undefined ? say(came.spent) : say(came.each)} says={came.each === undefined ? fill(t.spentOnly, { time: t.d28 }) : t.eachCosts} line={fill(t.spentGot, { spent: say(came.spent), n: formatNumber(Math.round(came.got)) })} /> : null}
      {good ? <div className="ws-mk-about"><Picture {...(good.picture ? { src: good.picture } : {})} /><span><b>{good.name}</b><small>{t.product}</small></span><a className="ws-mk-go" href={to('posts', 'new', good.id)}>{t.write}</a></div> : <Field label={t.product}>{() => (may && goods.length ? <SearchPick label={t.pickProduct} placeholder={t.find} find={findGood(goods)} remember="advert-product" hideLabel onPick={(each) => { box.patch('advert', one.id, { good: each.value }) }} /> : <span className="ws-mk-small">{t.noProduct}</span>)}</Field>}
      {rows.length > 6 ? <TrendPlot label={`${one.name}: ${t.spent}${sold ? `, ${t.earned}` : ''}`} as="line" rows={rows} x="day" sayX={dayShort} height={180} format={(n) => say(Number(n))} series={[{ key: 'spent', label: t.spent }, ...(sold ? [{ key: 'earned', label: t.earned }] : [])]} /> : null}
      <section className="ws-mk-part"><header><h2>{t.saysNow}</h2></header>{one.off ? <p className="ws-mk-small">{t.offWhy}</p> : odd.length || line ? <ul className="ws-mk-rows">{odd.map((each) => { const { act, figure } = oddWords(t, each, one.currency); return <li key={each.what} className="ws-mk-out"><span><b>{act}</b><span>{figure}</span></span><small>{t[each.sure]}</small></li> })}{line && work ? <li className="ws-mk-out"><span><b>{t.s_more}</b><span>{lineWords(t, line, one.currency, work.counts)}</span></span></li> : null}</ul> : <p className="ws-mk-small">{t.nothingOut}</p>}</section>
    </div>
  )
}
