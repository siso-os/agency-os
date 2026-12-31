// origin: siso build. A month's statement as both sides read it: who pays whom, then every piece of work with its costs and parts, then what was said.
import type { ReactNode } from 'react'
import { Moment } from '../base/art.tsx'
import { useHouse, usePeople } from '../base/box.ts'
import type { Talent, TStatement } from '../base/model.ts'
import { Portrait } from './parts.tsx'
import { dayWords, isWords, monthWords, paysWords, put, sum, useT } from './say.ts'
import { lineParts, sayBps, sumsOf } from './shares.ts'

export function StatementPaper({ one, talent, just, mine, children }: { one: Pick<TStatement, 'month' | 'currency' | 'lines' | 'steps'>; talent: Talent; /** It was settled a moment ago. */ just?: boolean; /** The talent reads it, not the house. */ mine?: boolean; children?: ReactNode }) {
  const t = useT(), house = useHouse(), { lang } = house, people = usePeople(), sums = sumsOf(one.lines), direct = one.lines.reduce((n, line) => (line.mends ? n : n + lineParts(line).theirs - line.owed), 0), mended = one.lines.reduce((n, line) => (line.mends ? n + line.owed : n), 0), theirs = mine ? t.forYou : t.theirs, ours = mine ? put(t.forOther, house.name) : t.ours, got = mine ? t.gotYou : t.gotAll, signed = (of: number) => (of < 0 ? `−${money(-of)}` : money(of)), money = (of: number) => sum(of, one.currency), when = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: house.zone || 'UTC' })
  return (
    <article className="tal-paper">
      <header>{just ? <Moment name="money-arrives" size={72} /> : <Portrait one={talent} />}<div><p>{paysWords(sums.net, talent.stage, house.name, lang)}</p><strong>{money(Math.abs(sums.net))}</strong><small>{monthWords(one.month, lang)}</small></div>{children}</header>
      <ul className="tal-lines">{one.lines.map((line) => { const parts = lineParts(line); return <li key={line.id}><time>{dayWords(line.day, lang, { day: 'numeric', month: 'short' })}</time><span><b>{line.words}</b><small>{line.mends ? t.mends : `${money(line.fee)}${line.costs ? ` − ${money(line.costs)} ${t.costs.toLowerCase()}` : ''}, ${sayBps(line.bps, lang)} ${theirs.toLowerCase()}`}</small></span><strong>{signed(line.mends ? line.owed : parts.theirs)}{!line.mends && line.owed < parts.theirs ? <small>{got}</small> : null}</strong></li> })}</ul>
      <dl className="tal-sums"><div><dt>{t.fee}</dt><dd>{money(sums.fee)}</dd></div>{sums.costs ? <div><dt>{t.costs}</dt><dd>−{money(sums.costs)}</dd></div> : null}<div><dt>{ours}</dt><dd>{money(sums.ours)}</dd></div><div><dt>{theirs}</dt><dd>{money(sums.theirs)}</dd></div>{direct ? <div><dt>{got}</dt><dd>−{money(direct)}</dd></div> : null}{mended ? <div><dt>{t.mends}</dt><dd>{signed(mended)}</dd></div> : null}{sums.paid ? <div><dt>{t.alreadyPaid}</dt><dd>{signed(-sums.paid)}</dd></div> : null}<div data-sum=""><dt>{paysWords(sums.net, talent.stage, house.name, lang)}</dt><dd>{money(Math.abs(sums.net))}</dd></div></dl>
      {one.steps.length ? <section className="tal-sec"><header><h2>{t.history2}</h2></header><ol className="tal-steps">{one.steps.map((step, n) => <li key={n}><b>{isWords(step.to, lang)}</b><small>{people.get(step.by)?.name}, {when.format(step.at)}</small>{step.words ? <p>{step.words}</p> : null}</li>)}</ol></section> : null}
    </article>
  )
}
