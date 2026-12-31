// origin: siso build. The end of the month for everybody: what is ready to send, what was sent, who has a question. Every cent comes from a booking that
// was billed; what was sent stays as it was.
import { useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, Send } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Talent, TStatement } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Do } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { go, to } from '../base/words.ts'
import { dayAfter } from '../base/clock.ts'
import { due, money, send, stepOn, todayIn } from './acts.ts'
import { seenChangedSays } from '../pay/seen.ts'
import { StatementPaper } from './paper.tsx'
import { Act, Portrait, Tag, Words } from './parts.tsx'
import { isWords, monthWords, paysWords, put, sum, useT } from './say.ts'
import { isOf, isSent, mayStep, monthEnd, monthOf, openNetOf, statementId, sumsOf } from './shares.ts'

export const toneOf = (one: TStatement) => (({ draft: 'neutral', sent: 'info', seen: 'info', asked: 'warn', answered: 'info', claimed: 'action', settled: 'ok' }) as const)[isOf(one)]
export function Statements({ nav, at }: { nav: ReactNode; at?: string }) {
  const t = useT(), box = useBox(), house = useHouse(), { lang } = house, { toast } = useToast(), now = useNow(60_000), today = todayIn(box, now), talents = useAll('talent'), all = useAll('tstatement'); useAll('booking'); useAll('bill')
  const last = monthOf(dayAfter(`${monthOf(today)}-01`, -1)), [month, setMonth] = useState(at ? (at.split('.').at(-2) ?? last) : last), ready = due(box, month, now), sent = all.filter((one) => one.month === month && isSent(one) && money(box, talents.find((each) => each.id === one.talent))).sort((a, z) => Number(['asked', 'claimed'].includes(isOf(z))) - Number(['asked', 'claimed'].includes(isOf(a))))
  const sendAll = () => { box.together(() => { for (const one of ready) send(box, one.talent, month, one.currency) }); toast({ type: 'success', title: put(t.allSent, monthWords(month, lang)) }) }, sums = new Map<string, number>(), comes = new Map<string, number>()
  for (const one of [...ready.map((each) => ({ currency: each.currency, net: sumsOf(each.lines).net })), ...sent.filter((each) => isOf(each) !== 'settled').map((each) => ({ currency: each.currency, net: sumsOf(each.lines).net }))]) { const side = one.net > 0 ? sums : comes; if (one.net) side.set(one.currency, (side.get(one.currency) ?? 0) + Math.abs(one.net)) }
  const row = (id: string, talent: Talent, net: number, currency: string, tag: ReactNode, act?: ReactNode) => <li key={id}><a href={to('talent', 'statements', id)}><Portrait one={talent} /><span><b>{talent.stage}</b><small>{paysWords(net, talent.stage, house.name, lang)}</small></span>{tag}<strong>{sum(Math.abs(net), currency)}</strong><ArrowUpRight aria-hidden="true" /></a>{act}</li>
  return (
    <div className="ws-sheet tal">
      <Head title={t.statements}>{nav}{ready.length ? <Do icon={<Send aria-hidden="true" />} label={ready.length === 1 ? t.send : put(t.sendAll, ready.length)} onClick={sendAll} /> : null}</Head>
      <div className="tal-month"><div><p>{put(t.monthSum, monthWords(month, lang))}</p><strong>{sums.size ? [...sums].map(([currency, net]) => sum(net, currency)).join(' + ') : t.noLinesLeft}</strong>{comes.size ? <p>{t.toGet}: {[...comes].map(([currency, net]) => sum(net, currency)).join(' + ')}</p> : null}</div><span><button type="button" className="ws-icon-button" aria-label={t.monthBefore} onClick={() => setMonth(monthOf(dayAfter(`${month}-01`, -1)))}><ChevronLeft aria-hidden="true" /></button><button type="button" className="ws-icon-button" aria-label={t.nextMonth} disabled={month >= last} onClick={() => setMonth(monthOf(dayAfter(monthEnd(month), 1)))}><ChevronRight aria-hidden="true" /></button></span></div>
      {ready.length ? <section className="tal-sec"><header><h2>{t.waiting}</h2></header><ul className="tal-rows">{ready.map(({ talent, currency, lines }) => row(statementId(talent.id, month, currency), talent, sumsOf(lines).net, currency, null))}</ul></section> : null}
      {sent.length ? <section className="tal-sec"><header><h2>{t.sentOnes}</h2></header><ul className="tal-rows">{sent.map((one) => { const talent = talents.find((each) => each.id === one.talent); return talent ? row(one.id, talent, sumsOf(one.lines).net, one.currency, <Tag tone={toneOf(one)}>{isWords(isOf(one), lang)}</Tag>) : null })}</ul></section> : null}
      {!ready.length && !sent.length ? <Nothing scene="payday" title={put(t.noStatements, monthWords(month, lang))} line={t.noStatementsLine} /> : null}
      {at ? <OneStatement key={at} id={at} /> : null}
    </div>
  )
}
function OneStatement({ id }: { id: string }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), [who = '', month = '', currency = ''] = id.split('.'), talent = box.one('talent', who), had = useAll('tstatement').find((one) => one.id === id), [answering, setAnswering] = useState(false), [words, setWords] = useState(''), [just, setJust] = useState(false)
  const draft = had && isSent(had) ? undefined : /^\d{4}-\d{2}$/.test(month) ? due(box, month).find((one) => one.talent.id === who && one.currency === currency) : undefined, one = had && isSent(had) ? had : draft ? { month, currency, lines: draft.lines, steps: [] } : undefined, close = () => go('talent', 'statements')
  if (!talent || !one) return <Opened open title={t.statements} onClose={close}><NotHere bare title={t.gone} onBack={close} backLabel={t.statements} /></Opened>
  const net = sumsOf(one.lines).net, liveNet = had ? openNetOf(box, had) : net
  const settle = () => {
    if (!had) return
    const res = stepOn(box, had, 'settled', undefined, liveNet)
    if (res && typeof res === 'object') { toast({ type: 'warning', title: seenChangedSays(res.changed, had.currency, lang) }); return }
    if (!res) setJust(true)
  }
  const acts = !!had && (isOf(had) === 'asked' || mayStep(had, 'settled', 'house'))
  return (
    <Opened open title={talent.stage} onClose={close} aside={had && isSent(had) ? <Tag tone={toneOf(had)}>{isWords(isOf(had), lang)}</Tag> : null}>
      <StatementPaper one={one} talent={talent} just={just} />
      {!had || !isSent(had) || acts ? <ThingFoot>{!had || !isSent(had) ? <Button onClick={() => { if (send(box, talent, month, currency)) toast({ type: 'success', title: put(t.sentNow, talent.stage) }) }}>{t.send}</Button> : mayStep(had, 'answered', 'house') && isOf(had) === 'asked' ? <><Button variant="outline" onClick={settle}>{net < 0 ? t.settleIn : t.settle}</Button><Button onClick={() => setAnswering(true)}>{t.answer}</Button></> : mayStep(had, 'settled', 'house') ? <Button onClick={settle}>{net < 0 ? t.settleIn : t.settle}</Button> : null}</ThingFoot> : null}
      {answering && had ? <Act open onOpen={setAnswering} title={t.answer} line={had.steps.findLast((step) => step.to === 'asked')?.words} does={t.send} off={!words.trim()} onDo={() => { stepOn(box, had, 'answered', words); setAnswering(false); setWords('') }}><Words label={t.answerHelp} value={words} onChange={setWords} /></Act> : null}
    </Opened>
  )
}
