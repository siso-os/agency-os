// origin: siso build. What more than one page of agreed work shows: the bar of a month with today on it and where it is going, the terms as sentences, and a month as the customer reads it.
import type { CSSProperties } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import type { Tone } from '../base/model.ts'
import type { MonthlySent, MonthlyTerm } from './kinds.ts'
import { minor } from '../money/sums.ts'
import { firstOf, lastOf, markOf, type Pace, type Tally } from './deal.ts'
import { amount, daySays, fill, monthSays, paceSays, useT, type T } from './say.ts'

export function useSum() { const { currency } = useHouse(); return (cents: number) => minor(cents, currency, true, minorDigits(currency) > 0 && cents % 100 !== 0) }
export const useNames = () => { const box = useBox(); return (id: string | undefined) => box.one('person', id)?.name ?? '' }
export const toneOf = (pace: Pace): Tone => (pace.is === 'over' ? 'crit' : pace.is === 'will' ? 'warn' : 'neutral')

/** One bar for the whole month. Solid was agreed to, light still needs a yes, dashed is where it goes at this pace. The line across is all there is; the small mark above says
 *  where today would be if every day used the same. */
export function Bar({ tally, pace, today, tall }: { tally: Tally; pace: Pace; today: string; tall?: boolean }) {
  const t = useT(), { lang } = useHouse(), { term } = tally; if (term.unit === 'care') return null
  const ends = 'ends' in pace ? pace.ends : tally.used, whole = Math.max(tally.had, ends, tally.used, 1), at = (n: number) => `${(Math.min(n, whole) / whole) * 100}%`, out = ends > tally.had || tally.used > tally.had
  const says = fill(t.bar, { a: amount(lang, term, tally.used), b: amount(lang, term, tally.had), w: amount(lang, term, tally.waits), p: paceSays(lang, pace, term) })
  return (
    <span className="ws-ret-bar" role="img" aria-label={says} title={says} data-is={pace.is} data-tall={tall || undefined} style={{ '--ok': at(tally.ok), '--used': at(tally.used), '--ends': at(ends), '--had': at(tally.had), '--now': at(markOf(tally, today) * tally.had) } as CSSProperties}>
      <span><i data-of="ends" /><i data-of="waits" /><i data-of="ok" /></span>{out ? <i data-of="had" /> : null}{tally.sent ? null : <i data-of="now" />}
    </span>
  )
}
export function Key({ tally, pace }: { tally: Tally; pace: Pace }) { const t = useT(), { lang } = useHouse(); return <p className="ws-ret-key" data-is={pace.is}><span data-of="ok">{t.agreedYes} <b>{amount(lang, tally.term, tally.ok)}</b></span>{tally.waits ? <span data-of="waits">{t.still} <b>{amount(lang, tally.term, tally.waits)}</b></span> : null}{'ends' in pace && pace.ends > tally.used ? <span data-of="ends">{t.heads} <b>{amount(lang, tally.term, pace.ends, true)}</b></span> : null}<span data-of="now">{t.today}</span></p> }

/** "40 h a month for £2,400" */
export function termHead(t: T, lang: 'en' | 'vi', term: MonthlyTerm, sum: (cents: number) => string): string { return term.unit === 'care' ? `${t.cared}, ${sum(term.cents)} ${t.aMonth}` : `${amount(lang, term, term.many)}, ${sum(term.cents)} ${t.aMonth}` }
export function termLines(t: T, term: MonthlyTerm, sum: (cents: number) => string): string { return [term.unit === 'care' ? '' : t[`s_${term.rest}`], term.unit === 'care' ? '' : term.more === undefined ? t.s_ask : fill(term.unit === 'hours' ? t.s_moreHour : t.s_more, { s: sum(term.more) }), term.notice ? fill(t.s_notice, { n: term.notice }) : t.s_noNotice].filter(Boolean).join(' ') }

export type Shown = Pick<MonthlySent, 'month' | 'unit' | 'base' | 'came' | 'used' | 'left' | 'over' | 'did' | 'note'>
/** A month as they get it. No price stands on it: that is on the bill. */
export function Paper({ who, one, word, by }: { who: string; one: Shown; word?: string | undefined; by?: string | undefined }) {
  const t = useT(), { lang, name } = useHouse(), says = (n: number) => amount(lang, { unit: one.unit, word }, n), counted = one.unit !== 'care', had = one.base + one.came
  return (
    <article className="ws-ret-paper">
      <header><small>{name}</small><h2>{monthSays(lang, one.month, true)}</h2><p>{fill(t.paperFor, { n: who })}</p></header>
      {counted ? <><p className="ws-ret-paper-sum"><b>{says(one.used)}</b><span>{fill(t.ofAll, { a: '', b: says(had) }).trim()}</span></p><span className="ws-ret-paper-bar" aria-hidden="true"><i style={{ inlineSize: `${had ? Math.min(100, (one.used / had) * 100) : 100}%` }} /></span></> : null}
      {one.note?.trim() ? <p className="ws-ret-paper-note">{one.note.trim()}</p> : null}
      <h3>{t.weDid}</h3>
      {one.did.length ? <ul>{one.did.map((each, n) => <li key={n}><span>{each.words || t.without}</span><time dateTime={each.day}>{daySays(lang, each.day)}</time>{counted ? <b>{each.many ? says(each.many) : ''}</b> : null}</li>)}</ul> : <p>{t.nothingCounted}</p>}
      {counted && (one.came > 0 || one.over > 0 || one.left > 0) ? <dl><div><dt>{t.had}</dt><dd>{says(one.base)}</dd></div>{one.came ? <div><dt>{t.cameAlong}</dt><dd>{says(one.came)}</dd></div> : null}{one.over ? <div><dt>{t.extraRow}</dt><dd>{says(one.over)}</dd></div> : null}{one.left ? <div><dt>{t.staysRow}</dt><dd>{says(one.left)}</dd></div> : null}</dl> : null}
      <footer>{t.thanks}{by ? <span>{by}</span> : null}</footer>
    </article>
  )
}
export const spanOf = (lang: 'en' | 'vi', month: string) => `${daySays(lang, firstOf(month))} – ${daySays(lang, lastOf(month))}`
