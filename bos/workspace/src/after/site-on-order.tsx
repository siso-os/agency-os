// origin: siso build. The photos of a place, on the page of the order they are for: what the customer sent, looked at one beside the other, then a yes, or back
// with the reason the customer reads. The link is there to send, and a new one when it ran out.
import { useState } from 'react'
import { Camera, Check, ImageOff, Link2, RefreshCw, Undo2 } from 'lucide-react'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { useBox, usePeople } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { approvalPatch, newSiteCheck, rejectionPatch } from './site-check.ts'
import { useSiteT } from './site-say.ts'
import { dayOf, useSend, useSite, type Site } from './site-use.ts'

export function SiteOnOrder({ order }: { order: Order }) {
  const box = useBox(), t = useSiteT(), people = usePeople(), site = useSite(order), step = useSend(), { check, state } = site, [asks, setAsks] = useState(false), [why, setWhy] = useState(''), [link, setLink] = useState('')
  if (!site.seen) return null
  const now = () => box.all('siteCheck').find((one) => one.order === order.id)
  const line = !check ? '' : { ask: '', photos: fill(t.needs, { n: site.missing }), look: t.ready, back: fill(t.sentBack, { why: check.rejected?.why ?? '' }), good: check.approved ? [fill(t.approvedBy, { who: people.get(check.approved.by)?.name ?? '' }), fill(t.approved, { d: dayOf(check.approved.until) })].join(' · ') : '', over: check.approved ? fill(t.over, { d: dayOf(check.approved.until) }) : '' }[state]
  const start = () => void step.send(() => { box.put('siteCheck', newSiteCheck(box, order.id, box.me)) }, () => !!now(), t.started)
  const approve = () => void step.send(() => { box.patch('siteCheck', check!.id, approvalPatch(box, box.me)) }, () => !!now()?.approved, t.okNow)
  const reject = () => void step.send(() => { if (!why.trim()) throw new Error(t.rejectEmpty); box.patch('siteCheck', check!.id, rejectionPatch(box.me, why)) }, () => !!now()?.rejected, t.rejected, () => { setAsks(false); setWhy('') })
  // The server makes the link: it says itself when it ran out or the order was called off. Where the page may not write to the clipboard the link stands there to be copied.
  const fetchLink = (fresh: boolean) => {
    // Many phones refuse to copy once something was fetched. "Copied" is only said when it was; the link stands on the page either way.
    let copied = false
    const write = async () => { const got = await box.source.after!.siteCheckLink(check!.id, fresh); setLink(got.url); copied = await (navigator.clipboard?.writeText(got.url).then(() => true, () => false) ?? false) }
    void step.send(write, () => true, () => (copied ? (fresh ? t.madeNew : t.copied) : fresh ? t.madeBelow : t.linkBelow))
  }
  const looks = site.on && !asks && (state === 'look' || state === 'over' || state === 'back'), links = !!check && site.on && !!box.source.after && state !== 'good'
  return (
    <div className="ws-aft-site">
      <strong>{t.title}</strong>
      {line ? <p>{line}</p> : null}
      {site.holds ? <small className="text-warn">{t.holds}</small> : null}
      <Pictures site={site} />
      {asks ? <form onSubmit={(event) => { event.preventDefault(); reject() }}>
        <Field label={t.rejectAsk} help={t.rejectHelp} error={step.stop || undefined}>{(props) => <Input {...props} autoFocus value={why} maxLength={300} onChange={(event) => { setWhy(event.target.value); step.clear() }} />}</Field>
        <span><Button type="submit" size="sm" disabled={step.busy}>{step.busy ? t.saving : t.reject}</Button><Button type="button" size="sm" variant="ghost" disabled={step.busy} onClick={() => { setAsks(false); step.clear() }}>{t.cancel}</Button></span>
      </form> : null}
      {!asks ? <div>
        {!check ? <Button size="sm" variant="outline" disabled={step.busy} onClick={start}><Camera aria-hidden="true" />{t.start}</Button> : null}
        {looks ? <Button size="sm" disabled={step.busy} onClick={approve}><Check aria-hidden="true" />{t.approve}</Button> : null}
        {looks && state !== 'back' ? <Button size="sm" variant="outline" disabled={step.busy} onClick={() => setAsks(true)}><Undo2 aria-hidden="true" />{t.reject}</Button> : null}
        {links ? (site.linkOver ? <Button size="sm" variant="outline" disabled={step.busy} onClick={() => fetchLink(true)}><RefreshCw aria-hidden="true" />{t.newLink}</Button> : <Button size="sm" variant="outline" disabled={step.busy} onClick={() => fetchLink(false)}><Link2 aria-hidden="true" />{t.copy}</Button>) : null}
      </div> : null}
      {links && !asks && !(link && site.linkOver) ? <small>{fill(site.linkOver ? t.linkOver : t.linkUntil, { d: dayOf(check!.linkUntil) })}</small> : null}
      {link && links ? <Field label={t.copyByHand}>{(props) => <Input {...props} readOnly value={link} onFocus={(event) => event.target.select()} />}</Field> : null}
      {!asks && step.stop ? <p className="text-crit" role="alert">{step.stop}</p> : null}
    </div>
  )
}
/** Every picture with what it should show under it; what has not come yet has its place. */
function Pictures({ site: { items, missing } }: { site: Site }) {
  const t = useSiteT(), [bad, setBad] = useState<string[]>([]), all = items.flatMap((item) => item.slots.map((slot) => ({ ...slot, item: items.length > 1 ? item.label : '' })))
  return all.length && missing < all.length ? (
    <ul className="ws-aft-photos" aria-label={t.photos}>{all.map((slot) => { const says = [slot.item, slot.label].filter(Boolean).join(': '), broken = !!slot.src && bad.includes(slot.src)
      return <li key={`${slot.item} ${slot.id}`}>{slot.src && !broken ? <a href={slot.src} target="_blank" rel="noreferrer"><img src={slot.src} alt={says} loading="lazy" onError={() => setBad((had) => [...had, slot.src!])} /></a> : <i aria-hidden="true">{broken ? <ImageOff /> : <Camera />}</i>}<span>{says}{broken ? <small>{t.noPicture}</small> : slot.src ? null : <small>{t.notYet}</small>}</span></li> })}</ul>
  ) : null
}
