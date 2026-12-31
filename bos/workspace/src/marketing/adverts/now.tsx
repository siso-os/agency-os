// origin: siso build. Adverts today: what came back for each coin as the one figure, its line over the weeks beside the usual, and under it the few things to
// change, each with the picture of what it sells and what it is worth a day.
import { ChevronRight } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import type { Advert } from '../../base/model.ts'
import { Top } from '../../base/list.tsx'
import { Nothing } from '../../base/nothing.tsx'
import { Picture } from '../../base/picture.tsx'
import { Course } from '../../today/course.tsx'
import type { Good } from '../../till/goods.ts'
import { dayWords } from '../../fields/values.ts'
import { dayShort } from '../dates.ts'
import { Mark } from '../mark.tsx'
import { fill } from '../said.ts'
import { NAMED, thingWords, useAdvertWords } from './said.ts'
import { becauseOf, type Thing, type Work } from './today.ts'
import { backWords, coin, short } from './use-work.ts'
import { apart, type Back } from './weeks.ts'
import '../../today/today.css'

export function Now({ back, work, adverts, goods, currency, others, onOpen, onMore }: { back: Back | undefined; work: Work | undefined; adverts: Advert[]; goods: Good[]; currency: string; others: number; onOpen: (one: Thing) => void; onMore: () => void }) {
  const t = useAdvertWords(), far = back && apart(back), say = (n: number) => backWords(back!, n, currency), usual = back?.usual === undefined ? '' : say(back.usual)
  return (
    <div className="ws-mk-now">
      {back ? <Top figure={say(back.is)} says={back.of === 'back' ? fill(t.backEach, { coin: coin(currency) }) : t.eachCosts}
        line={<>{far ? <b data-good={far.by ? far.good : undefined}>{far.by ? fill(far.up ? t.overUsual : t.underUsual, { n: far.by, usual }) : fill(t.asUsual, { usual })}</b> : null}<span>{back.of === 'back' ? fill(t.spentEarned, { spent: short(back.spent, currency), earned: short(back.earned, currency) }) : fill(t.spentGot, { spent: short(back.spent, currency), n: Math.round(back.got) })}</span></>}>
        {back.weeks.length > 2 ? <Course points={back.weeks.map((one) => ({ at: one.at, ...(one.n === undefined ? {} : { now: Math.round(one.n * 100) }), before: Math.round((back.usual ?? back.is) * 100) }))} label={t.lineOf} names={{ now: t.back, before: t.usually }} format={(n) => say(n / 100)} sayAt={(at) => fill(t.weekTo, { day: dayShort(at) })} ticks={(at, n) => (n === 0 || n === back.weeks.length - 1 || (back.weeks.length - 1 - n) % 4 === 0 && n > 1 ? dayShort(at) : undefined)} /> : null}
      </Top> : null}
      {work ? <Change work={work} adverts={adverts} goods={goods} currency={currency} onOpen={onOpen} onMore={onMore} /> : <p className="ws-mk-small" role="status">{t.reading}</p>}
      {others ? <p className="ws-mk-small">{fill(t.other, { n: others })}</p> : null}
    </div>
  )
}
function Change({ work, adverts, goods, currency, onOpen, onMore }: { work: Work; adverts: Advert[]; goods: Good[]; currency: string; onOpen: (one: Thing) => void; onMore: () => void }) {
  const t = useAdvertWords(), why = becauseOf(work)
  if (!work.things.length) return <Nothing scene="road-map" under title={t.noThing} line={fill(t.because, { read: why.moves.read, running: why.moves.running, checked: why.odds.checked, adverts: why.odds.adverts, ahead: why.ahead.read.map((net) => NAMED[net]).join(', ') || t.nothing })} />
  return (
    <section className="ws-mk-part"><header><h2>{t.change}</h2></header>
      <ul className="ws-mk-rows">{work.things.map((one) => {
        const { act, figure, about } = thingWords(t, one, currency, work.counts), advert = one.is === 'ahead' ? undefined : adverts.find((each) => each.id === (one.is === 'odd' ? one.odd.id : one.move.to)), src = goods.find((good) => good.id === advert?.good)?.picture
        return <li key={one.id}><button type="button" className="ws-mk-change" onClick={() => onOpen(one)}>{src ? <Picture src={src} /> : <Mark net={one.is === 'ahead' ? one.net : one.is === 'odd' ? one.odd.net : advert?.net ?? 'facebook'} />}<b>{act}</b><strong>{fill(t.aDay, { money: short(one.money, currency, 0) })}</strong><span>{about ? `${about} · ` : ''}{figure}</span><small>{t[one.sure]}</small><ChevronRight aria-hidden="true" /></button></li>
      })}</ul>
      <footer>{work.more ? <Button variant="ghost" size="sm" onClick={onMore}>{fill(t.moreThings, { n: work.more })}</Button> : null}<span>{fill(t.upTo, { day: dayWords(work.until) })}</span></footer>
    </section>
  )
}
