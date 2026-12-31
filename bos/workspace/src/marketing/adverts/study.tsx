// origin: a partner's screen, taken over as code and set on the box. Why the page says what it says: what more money brings each advert, what is out of line,
// and the week ahead by network, always with how sure that is.
import { useBox } from '../../base/box.ts'
import { mayReview } from './access.ts'
import { CreativeView } from './creative-view.tsx'
import { BudgetView } from './budget-view.tsx'
import { FatigueView } from './fatigue-view.tsx'
import { ChevronRight } from 'lucide-react'
import { Button, SegmentedControl, StatusBadge } from '@siso-blocks/bos/ui'
import { DataTable, EmptyLine } from '@siso-blocks/bos/desk'
import { dayWords } from '../../fields/values.ts'
import { weekday, dayShort } from '../dates.ts'
import { Mark } from '../mark.tsx'
import { fill } from '../said.ts'
import type { Series } from './ahead.ts'
import type { Line } from './more.ts'
import { NAMED, figureOf, oddWords, thingWords, useAdvertWords, type AdvertWords } from './said.ts'
import type { Sure, Odd } from './odd.ts'
import type { Work } from './today.ts'
import { backWords, coin, short, upTo } from './use-work.ts'

const SHADE: Record<Sure, 'ok' | 'info' | 'quiet'> = { sure: 'ok', fairly: 'info', not: 'quiet' }, PARTS = ['more', 'odd', 'ahead'] as const
export const SureBadge = ({ sure }: { sure: Sure }) => { const t = useAdvertWords(); return <StatusBadge tone={SHADE[sure]}>{t[sure]}</StatusBadge> }
/** Why a curve could be read, or what it lacks. */
export function lineWords(t: AdvertWords, one: Line, currency: string, counts: Work['counts']): string {
  if (one.read !== 'read') return fill(t[`r_${one.read}`], { n: one.spentDays })
  return fill(t.r_read, { n: Math.round((one.share ?? 0) * 100), next: counts === 'sales' ? fill(t.nextCoin, { n: backWords({ of: 'back' }, one.next ?? 0, currency), coin: coin(currency) }) : fill(t.nextResults, { n: one.next ? short(1 / one.next, currency) : '–' }) })
}
export function Study({ work, currency, part, onPart, onOpen }: { work: Work; currency: string; /** The address says it. */ part?: string; onPart: (part: string) => void; onOpen: (id: string) => void }) {
  const box = useBox(), parts = mayReview(box, box.one('person', box.me)) ? [...PARTS, 'fatigue', 'budget', 'creative'] as const : PARTS
  const t = useAdvertWords(), show = parts.find((one) => one === part) ?? 'more'
  return (
    <div className="ws-mk-res">
      {parts.length > 3 ? <div className="ws-ad-study" role="group" aria-label={t.study}>{parts.map(value =>
        <Button key={value} variant={value === show ? 'outline' : 'ghost'} aria-pressed={value === show} onClick={() => onPart(value)}>{t[`s_${value}`]}</Button>)}</div> : <SegmentedControl label={t.study} value={show} onValueChange={onPart} options={parts.map((value) => ({ value, label: t[`s_${value}`] }))} />}
      {show === 'creative' ? <CreativeView /> : show === 'budget' ? <BudgetView /> : show === 'fatigue' ? <FatigueView onOpen={onOpen} /> : show === 'more' ? <More work={work} currency={currency} onOpen={onOpen} /> : show === 'odd' ? <Strange work={work} currency={currency} onOpen={onOpen} /> : <Coming work={work} currency={currency} />}
    </div>
  )
}
function More({ work: { moves, counts, each }, currency, onOpen }: { work: Work; currency: string; onOpen: (id: string) => void }) {
  const t = useAdvertWords()
  return <>
    <section className="ws-mk-part"><header><h2>{t.moveTitle}</h2></header>{moves.moves.length ? <ul className="ws-mk-rows">{moves.moves.map((move) => { const { act, figure } = thingWords(t, { id: '', is: 'move', move, money: move.more * each, sure: move.sure }, currency, counts); return <li key={move.from + move.to}><button type="button" className="ws-mk-change" data-bare="" onClick={() => onOpen(move.from)}><b>{act}</b><strong>{t[move.sure]}</strong><span>{figure}</span><ChevronRight aria-hidden="true" /></button></li> })}</ul> : <p>{t.noMove}</p>}</section>
    <section className="ws-mk-part"><header><h2>{t.byAdvert}</h2></header><DataTable label={t.s_more} maxHeight="none" memoryKey="adverts-more" rows={moves.lines} rowKey={(one) => one.id} columnFilters={false} onOpen={(one) => onOpen(one.id)} empty={{ title: t.none }} columns={[
      { id: 'name', header: t.advert, value: (one) => one.name, cell: (one) => <span className="ws-mk-name"><b title={one.name}>{one.name}</b><small>{lineWords(t, one, currency, counts)}</small></span> },
      { id: 'now', header: t.now, numeric: true, value: (one) => one.now, cell: (one) => short(one.now, currency) },
      { id: 'then', header: t.then, numeric: true, phone: 'end', value: (one) => one.then, cell: (one) => (one.then === one.now ? <span className="ws-mk-small">–</span> : <b>{short(one.then, currency)}</b>) },
      { id: 'share', header: t.level, numeric: true, priority: 2, value: (one) => one.share ?? -1, cell: (one) => (one.share === undefined ? '–' : `${Math.round(one.share * 100)}%`) },
      { id: 'days', header: t.days, numeric: true, priority: 3, value: (one) => one.spentDays },
    ]} /></section>
    <p className="ws-mk-small">{t.moreRule}</p>
  </>
}
function Strange({ work: { odds }, currency, onOpen }: { work: Work; currency: string; onOpen: (id: string) => void }) {
  const t = useAdvertWords(), say = (one: Odd) => oddWords(t, one, currency)
  return <>
    {odds.odd.length ? <DataTable label={t.s_odd} maxHeight="none" memoryKey="adverts-odd" rows={odds.odd} rowKey={(one) => `${one.id} ${one.what}`} columnFilters={false} onOpen={(one) => onOpen(one.id)} empty={{ title: t.noOdd }} columns={[
      { id: 'name', header: t.advert, value: (one) => one.name, cell: (one) => <span className="ws-mk-name"><b title={one.name}>{one.name}</b><small>{say(one).figure}. {fill(t.usual, { n: figureOf(one.what, one.usual, currency), low: figureOf(one.what, one.low, currency), high: figureOf(one.what, one.high, currency) })}</small><small>{say(one).act}</small></span> },
      { id: 'sure', header: t.state, value: (one) => t[one.sure], cell: (one) => <span className="ws-mk-badges">{one.bad ? null : <StatusBadge tone="ok">{t.good}</StatusBadge>}<SureBadge sure={one.sure} /></span> },
      { id: 'money', header: t.money, numeric: true, phone: 'end', value: (one) => one.money, cell: (one) => (one.money ? `≈ ${short(one.money, currency)}` : '–') },
    ]} /> : <EmptyLine>{t.noOdd}</EmptyLine>}
    <p className="ws-mk-small">{fill(t.oddRule, { checked: odds.checked, adverts: odds.adverts })}{odds.more ? ` ${fill(t.oddMore, { n: odds.more })}` : ''}</p>
  </>
}
function Coming({ work: { ahead }, currency }: { work: Work; currency: string }) {
  const t = useAdvertWords(), say = (of: Series['of'], n: number) => (of === 'got' ? upTo(n) : short(n, currency))
  if (!ahead.length) return <EmptyLine>{t.noAhead}</EmptyLine>
  return <>{ahead.map((one) => <section key={one.net} className="ws-mk-part"><header><Mark net={one.net} /><h2>{NAMED[one.net]}</h2></header><div className="ws-mk-ahead">{one.series.map((each) => { const most = Math.max(...each.days.map((day) => day.high), 1); return (
    <div key={each.of} className="ws-mk-weekday"><b>{t[`f_${each.of}`]}</b>{each.read === 'read' ? <><small>{fill(t.weekSum, { n: say(each.of, each.all.is), low: say(each.of, each.all.low), high: say(each.of, each.all.high), last: say(each.of, each.lastWeek) })}</small>
      <ul>{each.days.map((day) => <li key={day.day} title={`${dayWords(day.day)}: ${say(each.of, day.low)} – ${say(each.of, day.high)}`}><span>{weekday(day.day)} {dayShort(day.day)}</span><i aria-hidden="true"><i style={{ insetInlineStart: `${(day.low / most) * 100}%`, inlineSize: `${((day.high - day.low) / most) * 100}%` }} /><b style={{ insetInlineStart: `${(day.is / most) * 100}%` }} /></i><b>{say(each.of, day.is)}</b></li>)}</ul>
      {each.off === undefined ? null : <small>{fill(t.wrongBy, { n: Math.round(each.off * 100), m: Math.round((each.offSimple ?? 0) * 100) })}</small>}</> : <small>{each.read === 'thin' ? t.thin : t.noAhead}</small>}</div>) })}</div></section>)}<p className="ws-mk-small">{t.aheadRule}</p></>
}
