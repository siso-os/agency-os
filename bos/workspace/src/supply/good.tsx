// origin: a partner's screen, taken over as code and set on the box. One of our things and everybody who has it: what it sells for and how many lie here, then a
// row for each supplier with how many they have, what they ask and since when, and under it the two sides, open where somebody has to look.
import { useState } from 'react'
import { Search, Unlink } from 'lucide-react'
import { Button, formatCount } from '@siso-blocks/bos/ui'
import { Fold, MoreMenu } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { pictureOf } from '../buying/find.ts'
import { sum } from '../base/money-say.ts'
import { Picture } from '../base/picture.tsx'
import { OurPrice } from './our-prices.tsx'
import { Against, Amount } from './parts.tsx'
import { Same } from './same.tsx'
import { dayOf, fill, leftWords, useT } from './say.ts'
import { Differs, Sides, off } from './sides.tsx'
import { MoreDoubts, doubled, useWhyT } from './why.tsx'
import { useAnswers } from './use-take.tsx'
import type { May } from './use.ts'
import { offered, sellOf, type Good, type Their, type Work } from './work.ts'

/** One supplier of it: whose it is and how old that is, how many and at what price; under it what differs, and the two sides for whoever wants them. */
function Seller({ one, row, work, may, best, first, onOther }: { one: Their; row: string; work: Work; may: May; best: boolean; first: boolean; onOther: () => void }) {
  const t = useT(), answers = useAnswers(work), w = useWhyT(), wrong = off(one.points), doubt = !!one.doubts, read = one.lists[0]?.read, due = one.line.due
  return (
    <section className="ws-sup-one" aria-label={one.who}>
      <div><Two who={one.who} top={one.who} under={<>{[one.code, read ? fill(t.readOn, { d: dayOf(read) }) : '', due ? fill(t.comes, { d: dayOf(Date.parse(due)) }) : ''].filter(Boolean).join(' · ')}{one.old && read ? <span className="text-warn"> · {fill(t.oldSince, { d: dayOf(read) })}</span> : null}</>} />
        <p>{may.money ? <b><Amount cents={one.line.price} currency={one.currency} /></b> : null}<span>{may.money && best ? <span className="text-ok">{t.cheapest} · </span> : null}{one.ask ? t.askFrom : one.here === false ? t.out : fill(t.leftN, { n: leftWords(t, one.line) })}</span></p>
        {may.write && !one.shared ? <MoreMenu label={fill(t.moreFor, { n: one.code })} items={[{ id: 'other', label: t.other, icon: <Search aria-hidden="true" />, onSelect: onOther }, { id: 'no', label: t.undo, icon: <Unlink aria-hidden="true" />, separated: true, onSelect: () => answers.no(one, row) }]} /> : null}</div>
      {wrong.length || doubt ? <div className="ws-sup-wrong"><div className="grid gap-1"><MoreDoubts one={one} /><Differs points={one.points} quiet /></div>{may.write && doubt && !one.shared ? <span className="flex gap-2"><Button size="sm" variant="outline" onClick={() => answers.part([one])}>{w.part}</Button>{doubled(one) ? null : <Button size="sm" variant="outline" onClick={() => answers.right([one])}>{t.isRight}</Button>}</span> : null}</div> : null}
      {one.ask || one.shared ? <p className="ws-sup-none">{may.money ? t.oneLine : t.oneLineAsk}</p> : null}
      {one.shared ? null : <Fold open={first && wrong.length > 0} title={t.twoSides} says={wrong.length ? undefined : t.allSame}><Sides one={one} row={row} work={work} money={may.money} short /></Fold>}
      {answers.asks}
    </section>
  )
}
export function GoodSheet({ good, work, may, onDone }: { good: Good; work: Work; may: May; onDone: () => void }) {
  const box = useBox(), house = useHouse(), t = useT(), [other, setOther] = useState<string | null>(null), { row } = good, picking = good.theirs.find((one) => one.key === other)
  if (picking) return <Same one={picking} work={work} may={may} onDone={() => setOther(null)} picking />
  if (!row) { const one = good.theirs[0]!; return <Same key={one.key} one={one} work={work} may={may} onDone={onDone} /> }
  const sells = sellOf(box, row), here = good.theirs.filter(offered)
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="ws-sup-good"><Picture src={pictureOf(box, row)} name={good.name} soon /><dl>
        {may.money && good.best ? <div><dt>{t.best}</dt><dd><Amount cents={good.best.cents} currency={good.best.currency} />{good.vs === undefined ? null : <small><Against vs={good.vs} /></small>}</dd></div> : null}
        {sells ? <div><dt>{t.sellsFor}</dt><dd>{sum(sells, house.currency, true)}</dd></div> : null}
        {good.own === undefined ? null : <div><dt>{t.yourStock}</dt><dd className={good.own <= 0 ? 'text-warn' : undefined}>{formatCount(good.own)}</dd></div>}
      </dl></div>
      <OurPrice good={good} may={may} sells={sells ? sum(sells, house.currency, true) : '—'} />
      {good.theirs.length ? <div><h3 className="ws-sup-h">{here.length === 1 ? t.hasOne : fill(t.hasMany, { n: formatCount(here.length) })}</h3>{good.theirs.map((one, n) => <Seller key={one.key} one={one} row={row} work={work} may={may} best={good.best?.key === one.key && good.theirs.length > 1} first={!n} onOther={() => setOther(one.key)} />)}</div> : <p className="ws-sup-none">{t.noneOfYours}</p>}
    </div>
  )
}
