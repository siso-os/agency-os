// origin: siso build. Work agreed by the month, one row a customer. The address says where one is: retainer, retainer/room, retainer/ended, retainer/new, retainer/<id>,
// retainer/<id>/terms, retainer/<id>/<month>, retainer/<id>/send/<month>.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { SearchInput } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { ContactFace } from '../base/bust.tsx'
import { Do } from '../base/do.tsx'
import { TONE } from '../base/glyph.tsx'
import { PageTabs, Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { fold, go, to } from '../base/words.ts'
import { isOn, nextTerm, startOf, termOn } from './deal.ts'
import { MonthPage, SendPage } from './month.tsx'
import { NewDeal, NewTerms } from './new.tsx'
import { ClientPage } from './client.tsx'
import { ReadySigned } from './from-signed.tsx'
import { Bar, termHead, toneOf, useNames, useSum } from './parts.tsx'
import { Room } from './room.tsx'
import { amount, daySays, fill, monthSays, ofSays, paceSays, useT } from './say.ts'
import { useDeals, type Line } from './use.ts'
import './retainer.css'

const MONTH = /^\d{4}-\d{2}$/
export default function Retainer({ path: [at, act, month] }: { path: string[] }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), sum = useSum(), deals = useDeals(), [find, setFind] = useState(''), tab = at === 'room' || at === 'ended' ? at : 'now', [from, setFrom] = useState(tab), opens = at && at !== 'room' && at !== 'ended' ? at : undefined, [shown, setShown] = useState(opens)
  if (!opens && tab !== from) setFrom(tab)
  if (opens && opens !== shown) setShown(opens)
  const here = opens ? from : tab, on = deals.lines.filter((one) => !one.ended), past = deals.lines.filter((one) => one.ended), month_ = on.filter((line) => isOn(line.one, deals.today)), over = on.filter((line) => line.pace.is === 'over').length, soon = on.filter((line) => line.pace.is === 'will').length, send = on.filter((line) => line.waits.some((one) => one.is === 'month')).length
  const one = box.one('deal', shown), home = () => (act && one ? go('retainer', one.id) : here === 'now' ? go('retainer') : go('retainer', here)), some = (here === 'ended' ? past : on).filter((line) => !find.trim() || fold(line.one.who).includes(fold(find.trim())))
  const title = shown === 'new' ? t.add : !one ? t.title : act === 'terms' ? t.newTerms : act === 'send' && month && MONTH.test(month) ? fill(t.sendTitle, { m: monthSays(lang, month), n: one.who }) : act && MONTH.test(act) ? `${one.who}, ${monthSays(lang, act, true)}` : one.who
  return (
    <div className="ws-sheet ws-work ws-ret">
      <Head title={t.title}><Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('retainer', 'new')} /></Head>
      <PageTabs label={t.title} at={here} all={[{ id: 'now', label: t.customers, href: to('retainer') }, { id: 'room', label: t.room, href: to('retainer', 'room') }, ...(past.length ? [{ id: 'ended', label: t.ended, href: to('retainer', 'ended') }] : [])]} />
      {here === 'room' ? <Room today={deals.today} /> : here === 'ended' && !past.length ? <Nothing under scene="evening-close" title={t.noEnded} /> : !on.length && here === 'now' ? <div className="ws-ret-page"><ReadySigned /><Nothing under scene="team-table" title={t.empty} line={t.emptyLine} /></div> : <div className="ws-ret-page">
        {here === 'now' ? <ReadySigned /> : null}
        {here === 'now' ? <Top figure={sum(month_.reduce((n, line) => n + termOn(line.one, deals.today).cents, 0))} says={month_.length === 1 ? t.monthOne : fill(t.monthOf, { n: month_.length })} line={over || soon || send ? <span className="ws-ret-says">{over ? <b style={TONE.crit}>{fill(t.overNow, { n: over })}</b> : null}{soon ? <b style={TONE.warn}>{fill(t.overSoon, { n: soon })}</b> : null}{send ? <span>{send === 1 ? t.toSendOne : fill(t.toSend, { n: send })}</span> : null}</span> : t.allFine} /> : null}
        {(here === 'ended' ? past : on).length > 7 ? <SearchInput value={find} onValueChange={setFind} label={t.find} placeholder={t.find} /> : null}
        {some.length ? <ul className="ws-ret-list">{some.map((line) => <Row key={line.one.id} line={line} today={deals.today} />)}</ul> : <p className="ws-none">{t.none}</p>}
      </div>}
      <Opened open={!!opens} onClose={home} title={title} wide={!!one && act !== 'terms'}>
        {!shown ? null : shown === 'new' ? <NewDeal today={deals.today} onDone={(id) => go('retainer', id)} /> : act === 'terms' && one ? <NewTerms key={one.id} one={one} today={deals.today} onDone={home} /> : act === 'send' && month && one ? <SendPage key={`${one.id}${month}`} one={one} month={month} now={deals.now} onDone={home} /> : act && MONTH.test(act) && one ? <MonthPage one={one} month={act} /> : <ClientPage key={shown} id={shown} deals={deals} />}
      </Opened>
    </div>
  )
}
function Row({ line: { one, tally, pace, waits, ended }, today }: { line: Line; today: string }) {
  const t = useT(), { lang } = useHouse(), sum = useSum(), names = useNames(), term = termOn(one, today), asks = waits.filter((each) => each.is === 'ask').length, due = waits.find((each) => each.is === 'month'), next = nextTerm(one, today), things = tally ? new Set(tally.work.filter((each) => !each.aside).map((each) => each.words)).size : 0
  const says = ended ? fill(t.wasLast, { d: daySays(lang, one.ends!.day, true) }) : startOf(one) > today ? fill(t.begins, { d: daySays(lang, startOf(one)) }) : term.unit === 'care' ? (things === 1 ? t.didOne : things ? fill(t.did, { n: things }) : t.didNone) : paceSays(lang, pace, term)
  const small = [asks ? (asks === 1 ? t.newAsk : fill(t.newAsks, { n: asks })) : '', due ? fill(t.send, { m: monthSays(lang, due.month) }) : '', one.ends && !ended ? fill(t.lastDay, { d: daySays(lang, one.ends.day) }) : '', next && next.id !== term.id ? `${fill(t.next, { d: daySays(lang, next.from) })}: ${termHead(t, lang, next, sum)}` : '', !asks && !due && tally?.waits ? fill(t.waitsYes, { a: amount(lang, term, tally.waits) }) : ''].filter(Boolean)[0]
  return (
    <li><a href={to('retainer', one.id)}>
      <span className="ws-faced"><ContactFace name={one.who} size={40} /><span className="ws-duo"><span>{one.who}</span><span>{names(one.whose)}</span></span></span>
      <span className="ws-ret-goes">{tally && !ended && term.unit !== 'care' ? <Bar tally={tally} pace={pace} today={today} /> : null}<span><b style={TONE[toneOf(pace)]} data-tone={toneOf(pace)}>{says}</b>{small ? <small>{small}</small> : null}</span></span>
      <span className="ws-ret-much"><b>{tally && term.unit !== 'care' && !ended ? ofSays(lang, term, tally.used, tally.had) : term.unit === 'care' ? t.cared : amount(lang, term, term.many)}</b><small>{sum(term.cents)}</small></span>
    </a></li>
  )
}
