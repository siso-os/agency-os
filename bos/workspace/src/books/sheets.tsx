// origin: a partner's reports, set on the box and drawn in our hand. Beside the profit: what you have and what you owe on a day, and where the money of some days came
// from and went. Every line opens to the account it is read from. Both go out as paper and as a sheet of numbers.
import { useMemo } from 'react'
import { FileText, Table2 } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { to } from '../base/words.ts'
import { Heads, headsOf, Row } from '../profit/pl.tsx'
import { Big, Pick } from '../profit/parts.tsx'
import { asMuchOf, soFar, yearBefore } from '../profit/period.ts'
import { daySays, fill, periodSays, useSum, useT } from '../profit/say.ts'
import { usePeriod } from '../profit/use.ts'
import type { Entry } from './journal.ts'
import { useB } from './say.ts'
import { blindIn, flowOf, sheetOf } from './sheet.ts'
import { flowParts, haveOf, type Page, type Told } from './told.ts'
import { useBooksClosed, useEntries } from './use.ts'
import { Views } from './views.tsx'

/** These days, the ones before, and those a year ago; the last two only where there were books. */
function useSpans() {
  const when = usePeriod(), { one, before, today } = when, { book } = useHouse(), all = useEntries(), start = book?.on ?? today, spans = useMemo(() => [soFar(one, today), asMuchOf(before, one, today), asMuchOf(yearBefore(one), one, today)], [one, before, today])
  return { when, all, book, spans: spans.map((span) => (book && span.until >= start ? span : null)), start }
}
function useGiven(page: Page) {
  const box = useBox(), b = useB(), sum = useSum(), { toast } = useToast()
  const give = async (as: 'pdf' | 'sheet') => { const [{ savePaper, saveAs }, { asPaper, asNumbers }] = await Promise.all([import('../print/here.ts'), import('./told.ts')]), house = box.one('house', 'house')!, title = `${page.title}, ${page.says}`; if (as === 'pdf') await savePaper(box, asPaper(house, page, sum)); else saveAs(asNumbers(house, page, Date.now()), `${title}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast({ type: 'success', title: b.making }) }
  return <span className="ws-books-files"><button type="button" className="ws-quiet" onClick={() => void give('pdf')}><FileText aria-hidden="true" /><span>{b.pdf}</span></button><button type="button" className="ws-quiet" onClick={() => void give('sheet')}><Table2 aria-hidden="true" /><span>{b.sheet}</span></button></span>
}
const Line = ({ one }: { one: Told }) => <Row name={one.name} all={one.all} {...(one.sum ? { sum: true } : {})} {...(one.no ? { href: to('profit', 'books', 'at', one.no) } : one.path ? { href: to(...one.path) } : {})} />
const None = ({ start, book }: { start: string; book: boolean }) => { const b = useB(); return book ? <Nothing under scene="reading-room" title={fill(b.nothingYet, { d: daySays(start, true) })} line={b.nothingYetWhy} /> : <Nothing under scene="road-map" title={b.noOpen} line={b.noOpenWhy}><a href={to('cash')}>{b.open}</a></Nothing> }

export function Have() {
  const t = useT(), b = useB(), closed = useBooksClosed(), sum = useSum(), box = useBox(), { when, all, book, spans, start } = useSpans(), sheets = useMemo(() => { const unknown = blindIn(box); return spans.map((span) => (span ? sheetOf(box, all as Entry[], span.until, unknown) : null)) }, [box, all, spans.map((one) => one?.until).join()]), [now, was] = sheets, day = spans[0]?.until ?? when.one.until
  const parts = haveOf(b, sheets), heads = [daySays(day), ...headsOf(t, when)], given = useGiven({ title: b.haveTitle, says: daySays(day, true), heads: spans.map((one) => (one ? daySays(one.until, true) : '')), parts })
  if (closed) return <><Pick when={when}><Views at="have" /></Pick><ClosedTop says={b.yours} of={closed} /></>
  return <>
    <Pick when={when}><Views at="have" />{now && book ? given : null}</Pick>
    {!now || !book ? <None start={start} book={!!book} /> : <>
      <Big name={b.yours} cents={now.own} was={was?.own ?? 0} when={when} line={b.yoursWhy} />
      {parts.map((part) => <section key={part.id} className="ws-profit-lines" aria-label={part.title}><Heads names={[part.title!, ...heads]} /><ul>{part.rows.map((one) => <Line key={one.id} one={one} />)}</ul></section>)}
      {now.off ? <p className="ws-profit-note">{fill(b.haveOff, { v: sum(Math.abs(now.off)) })}</p> : null}
    </>}
  </>
}
export function FlowPage() {
  const t = useT(), b = useB(), box = useBox(), { when, all, book, spans, start } = useSpans(), flows = useMemo(() => { const unknown = blindIn(box); return spans.map((span) => (span ? flowOf(box, all as Entry[], span, unknown) : null)) }, [box, all, spans.map((one) => (one ? one.from + one.until : '')).join()]), [now, was] = flows
  const parts = flowParts(b, flows), [flow, why] = parts, given = useGiven({ title: b.flow, says: periodSays(when.one), heads: [periodSays(when.one), ...headsOf(t, when)], parts, note: b.flowNote })
  return <>
    <Pick when={when}><Views at="flow" />{now && book ? given : null}</Pick>
    {!now || !book ? <None start={start} book={!!book} /> : <>
      <Big name={when.running ? b.moneyNow : b.moneyEnd} cents={now.last} was={was?.last ?? 0} when={when} />
      {now.lines.length ? <section className="ws-profit-lines" aria-label={b.flow}><Heads names={[t.what1, periodSays(when.one), ...headsOf(t, when)]} /><ul>{flow!.rows.map((one) => <Line key={one.id} one={one} />)}</ul></section> : <Nothing under scene="reading-room" title={b.noFlow} />}
      <p className="ws-profit-note">{b.flowNote}</p>
      <section className="ws-profit-lines" data-two="" aria-label={b.why}><h3>{why!.title}</h3><ul>{why!.rows.map((one) => <Line key={one.id} one={one} />)}</ul><p className="ws-profit-note">{b.whyNote}</p></section>
    </>}
  </>
}
