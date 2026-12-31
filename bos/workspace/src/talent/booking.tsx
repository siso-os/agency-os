// origin: siso build. One booking: where it stands, what is in the way, whose money is whose, and the one next step.
import { useState } from 'react'
import { ArrowUpRight, Pencil } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { hrefOf } from '../base/links.ts'
import type { Booking } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { go, to } from '../base/words.ts'
import { cents } from '../money/sums.ts'
import { apart, billIn, bothSides, callOff, isPaid, longer, makeSure, money, todayIn } from './acts.ts'
import { clashOf, freedBy, rankOf, standOf } from './dates.ts'
import { useClashWords } from './holding.tsx'
import { Act, Day, Line, Portrait, Split, STAND, Tag, Words } from './parts.tsx'
import { dayWords, put, spanWords, sum, useT } from './say.ts'
import { bpsOf, isMade, partsOf, sayBps } from './shares.ts'

export function OneBooking({ id }: { id: string }) {
  const t = useT(), box = useBox(), { lang, zone } = useHouse(), { toast } = useToast(), one = useOne('booking', id), talent = useOne('talent', one?.talent), all = useAll('booking'), now = useNow(60_000), today = todayIn(box, now), says = useClashWords(), [editing, setEditing] = useState(false), [just, setJust] = useState(false)
  useAll('bill')
  if (!one || !talent) return <Opened open title={t.dates} onClose={() => go('talent', 'dates')}><NotHere bare title={t.gone} onBack={() => go('talent', 'dates')} backLabel={t.dates} /></Opened>
  const stand = standOf(one, all, now, today), rich = money(box, talent), bill = billIn(box), made = isMade(one, bill), bps = bpsOf(one, talent), parts = partsOf(one, bps ?? 0), clash = clashOf(talent, one, all, now), others = freedBy(one, all, now), inWay = one.state === 'hold' ? says({ off: clash.off, sure: clash.sure, held: [] }) : '', live = stand === 'first' || stand === 'later'
  const sure = () => { const gone = makeSure(box, one); setJust(true); toast({ type: 'success', title: put(t.sureNow, talent.stage), ...(gone.length ? { description: gone.length === 1 ? t.freed1 : put(t.freed, gone.length) } : {}), action: { label: t.undo, onClick: () => { box.undo(); setJust(false) } } }) }
  const billed = () => { if (bothSides(box, one)) toast({ type: 'success', title: t.madeBills, action: { label: t.undo, onClick: () => { box.undo() } } }) }
  const main = live && !inWay ? <Button onClick={sure}>{t.makeSure}</Button> : (stand === 'sure' || stand === 'over') && rich && !made && one.fee > 0 ? (bps === undefined ? <Button onClick={() => go('talent', talent.id)}>{t.needSplit}</Button> : <Button onClick={billed}>{t.both}</Button>) : null
  const more = [...(one.state === 'hold' ? [{ id: 'off', label: t.letGo, onSelect: () => { callOff(box, one); go('talent', 'dates') } }] : one.state === 'sure' && stand !== 'over' && !made ? [{ id: 'off', label: t.callOff, onSelect: () => callOff(box, one) }] : []), ...(made && rich && !isPaid(box, one) ? [{ id: 'apart', label: t.apart, onSelect: () => apart(box, one) }] : [])]
  const bills = [{ id: one.toClient, label: t.toClientBill }, { id: one.toTalent, label: one.pays === 'talent' ? t.fromTalentBill : t.toTalentBill }].flatMap((each) => { const item = bill(each.id); return item && item.state !== 'void' ? [{ ...each, item }] : [] }), first = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: zone || 'UTC' })
  return (
    <Opened open title={one.title || one.client} onClose={() => go('talent', 'dates')} aside={<><button type="button" className="ws-quiet" onClick={() => setEditing(true)}><Pencil aria-hidden="true" /><span>{t.edit}</span></button>{more.length ? <MoreMenu label={t.more} items={more} /> : null}</>}>
      <div className="tal-booking">
        <header>{just && one.state === 'sure' ? <Moment name="booked" size={72} /> : null}<div><p><Tag tone={STAND[stand]}>{stand === 'later' ? put(t.later, rankOf(one, all, now)) : t[stand]}</Tag>{live && one.lapses ? <span>{put(t.holdsUntil, first.format(one.lapses))}</span> : null}{live && others.length ? <span>{others.length === 1 ? t.goes1 : put(t.goes, others.length)}</span> : null}{inWay ? <span data-wrong="">{inWay}</span> : null}</p><strong>{spanWords(one, lang)}</strong></div></header>
        <dl className="tal-facts"><div><dt>{t.title}</dt><dd><a className="tal-who" href={to('talent', talent.id)}><Portrait one={talent} />{talent.stage}</a></dd></div>{one.client ? <div><dt>{t.client}</dt><dd>{one.client}</dd></div> : null}{one.place ? <div><dt>{t.where}</dt><dd>{one.place}</dd></div> : null}{one.note ? <div><dt>{t.note}</dt><dd>{one.note}</dd></div> : null}</dl>
        {rich && (one.fee > 0 || one.extra) ? <section className="tal-sec"><h2>{t.moneyTab}</h2>
          <dl className="tal-sums"><div><dt>{t.fee}</dt><dd>{sum(parts.fee, one.currency)}</dd></div>{parts.costs ? <div><dt>{t.costs}</dt><dd>−{sum(parts.costs, one.currency)}</dd></div> : null}<div data-sum=""><dt>{t.left}{bps === undefined ? '' : `, ${put(t.splitNow, sayBps(bps, lang)).toLowerCase()}`}</dt><dd>{sum(parts.left, one.currency)}</dd></div></dl>
          {bps === undefined ? null : <Split parts={parts} currency={one.currency} theirs={t.theirs} ours={t.ours} />}
          {parts.extra ? <dl className="tal-sums"><div><dt>{t.extra}</dt><dd>{sum(parts.extra, one.currency)}</dd></div><div data-sum=""><dt>{t.clientPays}</dt><dd>{sum(parts.client, one.currency)}</dd></div></dl> : null}
          {one.pays === 'talent' ? <p className="tal-help">{t.paysTalent}</p> : null}
          {bills.length ? <ul className="tal-rows">{bills.map(({ id: of, label, item }) => <li key={of}><a href={hrefOf(box, { of: 'bill', id: of! })}><span><b>{label}</b><small>{item.number || item.who}</small></span><Tag tone={item.state === 'paid' ? 'ok' : 'neutral'}>{item.state === 'paid' ? t.paid : t.open}</Tag><ArrowUpRight aria-hidden="true" /></a></li>)}</ul> : null}
        </section> : null}
        {others.length ? <section className="tal-sec"><h2>{t.wanted}</h2><ul className="tal-rows">{others.map((each) => <li key={each.id}><a href={to('talent', 'dates', each.id)}><span><b>{each.client || each.title}</b><small>{spanWords(each, lang)}</small></span><Tag tone={rankOf(each, all, now) === 1 ? 'action' : 'neutral'}>{rankOf(each, all, now) === 1 ? t.first : put(t.later, rankOf(each, all, now))}</Tag></a></li>)}</ul></section> : null}
      </div>
      {live || main ? <ThingFoot>{live ? <Button variant="outline" onClick={() => longer(box, one)}>{t.longer}</Button> : null}{main}</ThingFoot> : null}
      {editing ? <Edit one={one} rich={rich} fixed={made} onDone={() => setEditing(false)} /> : null}
    </Opened>
  )
}
function Edit({ one, rich, fixed, onDone }: { one: Booking; rich: boolean; fixed: boolean; onDone: () => void }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), talent = useOne('talent', one.talent), all = useAll('booking'), says = useClashWords(), plain = (of: number | undefined) => (of ? String(of / cents('1', one.currency)) : ''), [part, setPart] = useState({ title: one.title, client: one.client, place: one.place ?? '', note: one.note ?? '', from: one.from, until: one.until }), [sums, setSums] = useState({ fee: plain(one.fee), costs: plain(one.costs), extra: plain(one.extra) }), [direct, setDirect] = useState(one.pays === 'talent')
  const set = (more: Partial<typeof part>) => setPart((was) => ({ ...was, ...more })), clash = talent ? says(clashOf(talent, { ...part, id: one.id, at: one.at }, all, Date.now())) : '', good = !!part.from && part.from <= part.until && !!(part.title.trim() || part.client.trim())
  const save = () => { const { title, client, place, note, from, until } = part; box.patch('booking', one.id, { title: title.trim(), client: client.trim(), place: place.trim() || undefined, note: note.trim() || undefined, ...(fixed ? {} : { from, until, ...(rich ? { fee: cents(sums.fee, one.currency), costs: cents(sums.costs, one.currency), extra: cents(sums.extra, one.currency) || undefined, pays: direct ? 'talent' as const : undefined } : {}) }) }); onDone() }
  return <Act open onOpen={(open) => { if (!open) onDone() }} title={t.edit} does={t.save} off={!good} onDo={save}>
    <Line label={t.what} value={part.title} onChange={(title) => set({ title })} /><Line label={t.client} value={part.client} onChange={(client) => set({ client })} />
    {fixed ? <p className="tal-help" data-wide="">{t.madeBills}. {dayWords(one.from, lang)}</p> : <><Day label={t.from} value={part.from} onChange={(from) => set({ from, until: part.until < from ? from : part.until })} /><Day label={t.until} value={part.until} onChange={(until) => set({ until })} />{clash ? <p className="tal-clash" data-wide="" data-wrong="" role="status">{clash}</p> : null}</>}
    <Line wide label={t.where} value={part.place} onChange={(place) => set({ place })} />
    {rich && !fixed ? <><Line label={`${t.fee} (${one.currency})`} inputMode="decimal" value={sums.fee} onChange={(fee) => setSums({ ...sums, fee })} /><Line label={`${t.costs} (${one.currency})`} inputMode="decimal" value={sums.costs} onChange={(costs) => setSums({ ...sums, costs })} /><Line label={`${t.extra} (${one.currency})`} inputMode="decimal" value={sums.extra} onChange={(extra) => setSums({ ...sums, extra })} /><div className="tal-switch"><Switch label={t.paysTalent} checked={direct} onCheckedChange={setDirect} /></div></> : null}
    <Words label={t.note} rows={2} value={part.note} onChange={(note) => set({ note })} />
  </Act>
}
