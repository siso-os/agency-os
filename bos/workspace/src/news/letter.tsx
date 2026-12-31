// origin: siso build. One letter: whom it goes to and when as a sentence, what stands on its envelope, the mail as it will look, and once it is out, what came of it.
import { useState } from 'react'
import { ExternalLink, PencilLine, Send, Trash2, X } from 'lucide-react'
import { ConfirmDialog, MoreMenu } from '@siso-blocks/bos/desk'
import { Button, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import type { Lang } from '../base/model.ts'
import { fill, sum } from '../base/money-say.ts'
import { Keep, noon, Says, DayFill } from '../base/says.tsx'
import { exact, TypedText } from '../base/type-over.tsx'
import { go, promised, to, when } from '../base/words.ts'
import { lastOf } from '../came/touch.ts'
import { worthOf } from '../order-rules/order.ts'
import { gapsIn } from '../docs/write.ts'
import { dayKey } from '../fields/values.ts'
import { useSending } from '../send/use-sending.ts'
import { addLetter, again } from './acts.ts'
import { LetterFrame } from './frame.tsx'
import { WHOM, type Newsletter } from './kinds.ts'
import { betterLine, docFor, hrefOf, LANGS, linksIn, maySend, pressedBy, readersFor, standOf, wrongLetter, type NotReady } from './letters.ts'
import { useMail } from './use-mail.ts'
import { useNewsT, type NewsT } from './words.ts'

const DAY = 86_400_000
const whySays = (t: NewsT, why: NotReady) => ({ none: t.whyNone, empty: t.whyEmpty, gap: t.whyGap, only: t.whyOnly, nobody: t.whyNobody })[why]
export const share = (part: number) => (part > 0 && part < 0.01 ? '<1%' : `${Math.round(part * 100)}%`)
/** Where a link leads, short: the place and not how one gets there. */
const short = (link: string) => { try { const url = new URL(link); return `${url.hostname.replace(/^www\./, '')}${url.pathname === '/' ? '' : decodeURIComponent(url.pathname)}` } catch { return link } }

export function Letter({ one, live }: { one: Newsletter; live: boolean }) {
  const t = useNewsT(), box = useBox(), house = useHouse(), { lang } = house, me = useMe(), { toast } = useToast(), { now: sending } = useSending(), [asks, setAsks] = useState<'send' | 'stop'>(), now = Date.now()
  const docs = useAll('doc'), readers = useAll('reader'); void readers
  const [shown, setShown] = useState<Lang>(() => docFor(box, one, lang)?.lang ?? lang), doc = docs.find((each) => each.id === one.docs[shown] && !each.bin), html = useMail(one, shown), how = standOf(one), locked = how === 'going' || how === 'out'
  const [day, setDay] = useState<string>(), [clock, setClock] = useState('09:00'), whom = (id: string) => t[`w_${id as (typeof WHOM)[number]}`], n = locked ? 0 : readersFor(box, one.whom, now).length, mails = !!sending?.ways.find((way) => way.id === 'email')?.joined && sending.rules.on.email === true
  const planned = day ? noon(day).setHours(Number(clock.slice(0, 2)), Number(clock.slice(3)), 0, 0) : undefined, whenSays = (at: number) => fill(dayKey(at) > dayKey(now + DAY) ? t.onDay : t.nearDay, { day: promised(dayKey(at)), time: new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(at) })
  const wrong: NotReady | undefined = wrongLetter(box, one) ?? (n ? undefined : 'nobody'), stops = wrong ? whySays(t, wrong) : live && sending && !mails ? t.whyOff : undefined, gaps = doc ? gapsIn(doc) : [], put = (part: Partial<Newsletter>) => box.patch('newsletter', one.id, part)
  const perDay = sending?.rules.day.email ?? 200, days = Math.ceil(n / Math.max(1, Math.floor(perDay * 0.8))), write = () => go('docs', doc?.id ?? addLetter(box, one, shown))
  const drop = () => { box.drop('newsletter', one.id); go('news'); toast({ type: 'success', title: t.dropped, action: { label: t.undo, onClick: () => { box.undo() } } }) }
  const letGo = () => { setAsks(undefined); put({ go: { at: planned && planned > Date.now() ? planned : Date.now(), by: box.me } }); toast({ type: 'success', title: planned ? fill(t.plannedToast, { when: whenSays(planned) }) : t.sentToast }) }
  const tried = one.try?.by === box.me ? one.try : undefined, sends = maySend(me) && live

  return (
    <div className="nl-one">
      <div className="nl-side">
        <div className="nl-head">
          <Says>{(locked ? (how === 'out' ? t.wentTo : t.goesNow) : t.goesTo).split(/(\{\w+\}[.,]?)/).map((part, n) => { const name = /^\{(\w+)\}/.exec(part)?.[1], end = name ? part.slice(name.length + 2) : ''; if (!name) return part
            if (name === 'whom') return <Keep key={n}>{locked || one.go ? <b>{whom(one.whom)}</b> : <Fill label={t.whomLabel} said={whom(one.whom)} items={WHOM.map((id) => ({ id, label: whom(id), line: fill(t.getsN, { n: readersFor(box, id, now).length }) }))} chosen={[one.whom]} onPick={(id) => put({ whom: id as Newsletter['whom'] })} />}{end}</Keep>
            return <Keep key={n}>{one.go || locked ? <b>{locked ? promised(dayKey(one.out!.at)) : whenSays(one.go!.at)}</b> : <DayFill label={t.whenLabel} said={planned ? whenSays(planned) : t.now} day={day} least={dayKey(now)} onPick={setDay}>{(close) => <div className="nl-when"><button type="button" aria-pressed={!day} onClick={() => { setDay(undefined); close() }}>{t.now}</button><label>{t.timeLabel}<TimeBox value={clock} onChange={(event) => { if (event.target.value) setClock(event.target.value) }} /></label></div>}</DayFill>}{end}</Keep> })}</Says>
          {locked ? null : <p className="nl-quiet">{n ? fill(t.getsN, { n }) : t.nobody}{sends && n && days > 1 ? ` · ${fill(t.sendDays, { n: days, day: perDay })}` : ''}</p>}
        </div>
        {locked ? <Came one={one} /> : null}
        {gaps.length && !locked ? <p className="nl-gaps">{fill(t.lacks, { what: gaps.slice(0, 3).join(', ') })}{gaps.length > 3 ? ` ${fill(t.andMore, { n: gaps.length - 3 })}` : ''}</p> : null}
        {stops && wrong !== 'gap' && !locked && !one.go ? <p className="nl-quiet" role="status">{stops}.{stops === t.whyOff ? <> <a href={to('settings', 'sending')}>{t.offGo}</a></> : null}</p> : null}
        {tried ? <p className="nl-quiet" role="status">{tried.went ? fill(t.tryWent, { when: when(tried.went) }) : tried.not ? t.tryNot : fill(t.tryGoes, { mail: me?.email ?? '' })}</p> : null}
        <footer className="nl-acts">
          {locked ? how === 'going' && sends ? <Button variant="outline" onClick={() => setAsks('stop')}>{t.stop}</Button> : null
            : one.go ? <Button variant="outline" disabled={!maySend(me)} onClick={() => { put({ go: undefined }); toast({ type: 'success', title: t.held }) }}>{t.hold}</Button>
            : wrong && wrong !== 'nobody' ? <Button onClick={write}><PencilLine aria-hidden="true" />{doc ? t.inDocs : fill(t.writeIn, { lang: t[shown] })}</Button>
            : <Button disabled={!sends || !!stops} onClick={() => setAsks('send')}><Send aria-hidden="true" />{planned ? fill(t.plan, { when: whenSays(planned) }) : t.send}</Button>}
          {locked || (wrong && wrong !== 'nobody') ? null : <Button variant="outline" onClick={write}>{doc ? t.change : fill(t.writeIn, { lang: t[shown] })}</Button>}
          {!locked && doc && mails && sends ? <Button variant="outline" disabled={!me?.email || (!!tried && !tried.went && !tried.not)} title={me?.email ? undefined : t.noMail} onClick={() => put({ try: { at: Date.now(), by: box.me } })}>{t.try}</Button> : null}
          {locked && live ? <a className="ws-quiet nl-see" href={hrefOf(house, shown, one.slug)} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t.see}</a> : null}
          <MoreMenu label={t.title} items={[{ id: 'again', label: t.again, icon: <PencilLine />, onSelect: () => go('news', again(box, one).id) }, how !== 'going' && { id: 'drop', label: t.drop, icon: <Trash2 />, separated: true, onSelect: drop }]} />
        </footer>
        {live ? null : <p className="nl-quiet">{t.offDemo}</p>}
      </div>

      <section className="nl-letter">
        <div className="nl-langs" role="group" aria-label={t.langCol}>{LANGS.map((each) => <button key={each} type="button" aria-pressed={each === shown} onClick={() => setShown(each)}>{t[each]}</button>)}</div>
        <div className="nl-envelope"><small>{fill(t.from, { name: house.name })}</small>
          <b>{doc && !locked ? <TypedText cell wide label={t.envelope} value={doc.title} onSave={(title) => box.patch('doc', doc.id, { title: title.slice(0, 140) })} /> : doc?.title ?? docFor(box, one, shown)?.doc.title}</b>
          {!doc || (locked && !one.other?.[shown]) ? null : one.other?.[shown] === undefined ? <button type="button" className="ws-quiet nl-second" onClick={() => put({ other: { ...one.other, [shown]: '' } })}>{t.addSecond}</button>
            : <div className="nl-other">{locked ? <b>{one.other[shown]}</b> : <TypedText cell bare wide label={t.second} holder={t.second} value={one.other[shown]!} onSave={(words) => put({ other: { ...one.other, [shown]: words.slice(0, 140) } })} />}{locked ? null : <button type="button" aria-label={t.dropSecond} onClick={() => { const { [shown]: _, ...rest } = one.other ?? {}; void _; put({ other: rest }) }}><X aria-hidden="true" /></button>}{locked ? null : <small>{t.secondHint}</small>}</div>}
        </div>
        {html ? <LetterFrame html={html} title={doc?.title ?? ''} /> : <p className="nl-quiet">{fill(t.noDoc, { lang: t[shown] })}</p>}
      </section>
      <ConfirmDialog open={asks === 'send'} onOpenChange={(open) => { if (!open) setAsks(undefined) }} title={fill(t.sendTitle, { n })} description={`${t.sendLine}${days > 1 ? ` ${fill(t.sendDays, { n: days, day: perDay })}` : ''}`} confirmLabel={planned ? fill(t.planGo, { when: whenSays(planned) }) : t.sendGo} onConfirm={letGo} />
      <ConfirmDialog open={asks === 'stop'} onOpenChange={(open) => { if (!open) setAsks(undefined) }} title={t.stopTitle} description={fill(t.stopLine, { n: one.out?.sent ?? 0 })} confirmLabel={t.stop} variant="danger" onConfirm={() => { setAsks(undefined); put({ go: undefined }); toast({ type: 'success', title: t.stopped }) }} />
    </div>
  )

}

/** What came of it: how many got it, pressed something and left; the orders; what they pressed; which envelope did better. */
function Came({ one }: { one: Newsletter }) {
  const t = useNewsT(), box = useBox(), { lang } = useHouse(), orders = useAll('order'), named = linksIn(box, one), out = one.out!, pressed = pressedBy(one), from = orders.filter((each) => { const came = each.came && lastOf(each.came); return came?.source === 'newsletter' && came.campaign === one.slug && each.state !== 'cancelled' }), money = [...from.reduce((all, each) => all.set(each.currency, (all.get(each.currency) ?? 0) + worthOf(each)), new Map<string, number>())]
  const links = one.came?.links.slice(0, 6) ?? [], most = Math.max(1, ...links.map((link) => link.n)), better = betterLine(one), took = out.done ? Math.ceil((out.done - out.at) / DAY) : 0, said = docFor(box, one, lang), lines = said && one.other?.[said.lang] ? [said.doc.title, one.other[said.lang]!] : []
  return (
    <section className="nl-came">
      <dl><div><dt>{t.got}</dt><dd>{exact(out.sent)}{out.done ? null : <small> / {exact(out.many)}</small>}</dd></div><div><dt>{t.pressed}</dt><dd>{exact(pressed)}{out.sent && pressed ? <small> {share(pressed / out.sent)}</small> : null}</dd></div><div><dt>{t.leftOver}</dt><dd>{exact(one.came?.left ?? 0)}</dd></div>{from.length ? <div><dt>{fill(t.orders, { n: from.length })}</dt><dd>{money.map(([currency, cents]) => sum(cents, currency)).join(' + ')}</dd></div> : null}</dl>
      {took > 1 ? <p className="nl-quiet">{fill(t.took, { n: took })}</p> : null}
      {links.length ? <div><h3>{t.links}</h3><ol className="nl-links">{links.map((link) => <li key={link.to} style={{ '--part': `${(link.n / most) * 100}%` } as Record<string, string>}><span title={link.to}>{named.get(link.to) ?? short(link.to)}</span><b>{exact(link.n)}</b></li>)}</ol></div> : null}
      {lines.length ? <div><h3>{t.lines}</h3><ol className="nl-links">{lines.map((line, n) => <li key={n} data-best={better === n || undefined} style={{ '--part': `${((one.came?.people[n as 0 | 1] ?? 0) / Math.max(1, ...(one.came?.people ?? [1]))) * 100}%` } as Record<string, string>}><span>{line}{better === n ? <em> {t.better}</em> : null}</span><b>{exact(one.came?.people[n as 0 | 1] ?? 0)}</b></li>)}</ol>{better === undefined ? <p className="nl-quiet">{t.even}</p> : null}</div> : null}
    </section>
  )
}
