// origin: siso build, on a partner's rules. Review a single post and manage delivery to its selected accounts.
import { useState } from 'react'
import { Check, Copy, Download, ExternalLink, PencilLine, RefreshCw, Send, X } from 'lucide-react'
import { Button, Field, formatNumber, Input, useToast, WhenBox } from '@siso-blocks/bos/ui'
import { ConfirmDialog, Fold, MoreMenu } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { Ground, Moment } from '../base/art.tsx'
import type { Outlet, Pitch, PitchTo } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { Picture } from '../base/picture.tsx'
import { minor } from '../money/sums.ts'
import type { Good } from '../till/goods.ts'
import { askAnew, askPitch, counted, didNot, lacksOf, noPitch, openCopy, planPitch, reopenPitch, tryAgain, wentUp, wrote, yesPitch, type Lacks } from './acts.ts'
import { hourOf } from './dates.ts'
import { groundFor } from './ground.ts'
import { useLeadWords } from './lead-said.ts'
import { StandBadge } from './list.tsx'
import { Look } from './look.tsx'
import { Mark } from './mark.tsx'
import { maySayPitch } from './may.ts'
import { copyAndDownloadKit, photoUrlsOf } from './manual-kit.ts'
import { hasMoneyInPitch, typedIn } from './price.ts'
import { SPEC, hasPrice, priceTag, stamp, withPrice } from './post.ts'
import { fill, usePostWords, type PostWords } from './said.ts'
import { nameOf, useHeld } from './use.ts'
import { useWires } from './use-wires.ts'

const lackWords = (t: PostWords, one: Lacks) => (one.what === 'long' ? fill(t.tooLong, { net: SPEC[one.net].name, n: formatNumber(one.over), most: formatNumber(SPEC[one.net].letters) }) : one.what === 'picture' ? fill(t.needs, { net: SPEC[one.net].name }) : one.what === 'typed' ? fill(t.typed, { typed: one.typed }) : t[`l_${one.what}`])
export function One({ one, goods, may, onEdit, onOpen, onGone }: { one: Pitch; goods: Good[]; may: boolean; onEdit: () => void; onOpen: (id: string) => void; onGone: () => void }) {
  const box = useBox(), t = usePostWords(), me = useMe(), house = useHouse(), people = usePeople(), { toast } = useToast(), outlets = useAll('outlet'), [no, setNo] = useState(false), [when, setWhen] = useState(one.when ?? ''), [just, setJust] = useState<{ kind: 'approved' | 'sent'; key: number } | null>(null)
  const wires = useWires()
  const pages = one.to.flatMap((each) => outlets.find((outlet) => outlet.id === each.outlet) ?? []), good = goods.find((each) => each.id === one.good), price = one.price ? minor(one.price.cents, one.price.currency, one.price.currency === house.currency) : good?.price === undefined ? undefined : minor(good.price, house.currency, true)
  const own = maySayPitch(box, me, one.by, hasMoneyInPitch(box, one)) && !me.agent, lacks = one.state === 'yes' ? [] : lacksOf(box, one, good), said = one.said && people.get(one.said.by)?.name, words = withPrice(one.words, price ?? priceTag(house.lang)), some = one.to.some((each) => each.state === 'out'), held = useHeld(one), typed = !lacks.some((each) => each.what === 'typed') ? typedIn(box, one.words) : undefined, says = (some: { cents: number; currency: string }) => minor(some.cents, some.currency, some.currency === house.currency), undo = { label: t.undo, onClick: () => { box.undo() } }
  const isConnected = (outlet: Outlet | undefined) => !!outlet && (Boolean(outlet.wire) || (outlet.net === 'facebook' && wires.facebook) || (outlet.net === 'instagram' && wires.instagram))
  const hasManual = one.to.some((each) => !isConnected(outlets.find((o) => o.id === each.outlet)) && each.state !== 'out')
  const copyKit = () => {
    const urls = photoUrlsOf(box, one.good)
    void copyAndDownloadKit(words, urls, one.good ?? 'bai-dang').then(({ downloaded }) => {
      toast({ type: 'success', title: downloaded ? fill(t.kitCopied, { n: downloaded }) : t.kitTextOnly })
    })
  }
  const did = (title: string, run: () => unknown, moment?: 'approved' | 'sent') => { if (!run()) { toast({ type: 'success', title, action: undo }); if (moment) setJust({ kind: moment, key: Date.now() }) } }
  const foot = may ? [
    held && !some && <Button key="anew" onClick={() => did(t.asked, () => askAnew(box, one.id))}>{held.now ? fill(t.askAnew, { price: says(held.now) }) : t.askYes}</Button>,
    one.state !== 'yes' && own && <Button key="yes" disabled={lacks.length > 0} onClick={() => did(t.yesSaid, () => yesPitch(box, one.id), 'approved')}><Check aria-hidden="true" />{t.sayYes}</Button>,
    one.state === 'draft' && <Button key="ask" variant={own ? 'outline' : 'default'} disabled={lacks.length > 0} onClick={() => did(t.asked, () => askPitch(box, one.id))}>{t.askYes}</Button>,
    one.state === 'asks' && own && <Button key="no" variant="outline" onClick={() => setNo(true)}><X aria-hidden="true" />{t.no}</Button>,
    one.state === 'draft' && <Button key="edit" variant="outline" onClick={onEdit}><PencilLine aria-hidden="true" />{t.edit}</Button>,
    one.state !== 'draft' && !some && <Button key="back" variant="outline" onClick={() => reopenPitch(box, one.id)}>{t.back}</Button>,
    one.state === 'yes' && one.hidden && <Button key="open" variant="outline" onClick={() => onOpen(openCopy(box, one).id)}>{t.publicCopy}</Button>,
    one.state === 'yes' && hasManual && <Button key="kit" variant="outline" onClick={copyKit}><Download aria-hidden="true" />{t.copyAndPhotos}</Button>,
  ].filter(Boolean) : []
  const copy = () => { void navigator.clipboard?.writeText(words).then(() => toast({ type: 'success', title: t.copied })) }, drop = () => { box.drop('pitch', one.id); toast({ type: 'success', title: t.dropped, action: undo }); onGone() }
  return <>
    <Head title={t.post}><MoreMenu items={[{ id: 'copy', label: t.copyWords, icon: <Copy aria-hidden="true" />, onSelect: copy }, may && one.state === 'draft' && { id: 'drop', label: t.drop, separated: true, onSelect: drop }]} /></Head>
    <div className="ws-mk-both">
      <div className="ws-mk-one">
        <header><span className="ws-mk-badges"><StandBadge one={one} />{just ? <Moment key={just.key} name={just.kind} size={28} tone={just.kind === 'approved' ? 'ok' : 'action'} label={just.kind === 'approved' ? t.yesSaid : t.w_out} playKey={just.key} /> : null}</span><h2>{nameOf(one)}</h2>
          <p>{[people.get(one.by)?.name, one.state === 'yes' && said ? fill(t.yesBy, { who: said }) : '', one.when ? fill(t.goesOut, { when: hourOf(one.when) }) : ''].filter(Boolean).join(' · ')}</p></header>
        {one.state === 'draft' && one.said?.no ? <p className="ws-mk-bad"><b>{fill(t.wasNo, { who: said ?? '' })}</b> {one.said.no}</p> : null}
        {held ? <p className="ws-mk-bad" role="status"><b>{t.held}.</b> {held.now ? fill(t.heldWhy, { was: says(held.was), now: says(held.now) }) : fill(t.heldGone, { was: says(held.was) })}</p> : null}
        {typed && one.state !== 'yes' ? <p className="ws-mk-warn" role="status">{fill(t.typed, { typed })}</p> : null}
        {lacks.length ? <p className="ws-mk-bad"><b>{t.cannotYet}.</b> {lacks.map((each) => lackWords(t, each)).join('. ')}</p> : null}
        {one.state === 'asks' && !own ? <p className="ws-mk-warn" role="status">{t.others}</p> : null}
        {foot.length ? <footer>{foot}</footer> : null}
        {good ? <div className="ws-mk-about">{good.picture ? <Picture src={good.picture} soon /> : <span className="ws-mk-about-cover" aria-hidden="true"><Ground name={groundFor('post', one.id)} quiet still /></span>}<span><b>{good.name}</b>{price ? <small>{fill(one.price ? t.priceWas : t.priceIs, { price })}</small> : null}</span></div> : null}
        <section className="ws-mk-part" aria-label={t.onEach}><header><h2>{t.onEach}</h2></header>{one.state === 'yes' && hasManual ? <p className="ws-mk-small">{t.manualHint}</p> : null}{one.to.length ? <ul className="ws-mk-rows">{one.to.map((each) => <Went key={each.outlet} one={one} each={each} outlet={outlets.find((outlet) => outlet.id === each.outlet)} connected={isConnected(outlets.find((outlet) => outlet.id === each.outlet))} may={may} onSent={() => setJust({ kind: 'sent', key: Date.now() })} />)}</ul> : <p>{t.noPages}</p>}</section>
        {may && one.state === 'yes' && !some ? <div className="ws-mk-plan"><Field label={t.when}>{(p) => <WhenBox {...p} value={when} min={stamp(new Date())} onChange={(event) => setWhen(event.target.value)} />}</Field><Button variant="outline" disabled={when === (one.when ?? '')} onClick={() => planPitch(box, one.id, when)}>{when ? t.plan : t.now_}</Button></div> : null}
        {may && some && !one.hidden ? <Again one={one} /> : null}
        {hasPrice(one.words) ? <Fold title={t.original}><p className="ws-mk-raw">{one.words}</p></Fold> : null}
      </div>
      <aside><Look id={one.id} words={words} price={price ?? ''} picture={good?.picture} name={good?.name} outlets={pages} saved /></aside>
    </div>
    <ConfirmDialog open={no} onOpenChange={setNo} variant="danger" reason="required" title={t.noTitle} confirmLabel={t.no} onConfirm={(why) => { noPitch(box, one.id, why ?? '') }} />
  </>
}
/** What is out can work once more: somewhere else, written down here. */
function Again({ one }: { one: Pitch }) {
  const t = usePostWords(), lead = useLeadWords(), box = useBox(), { toast } = useToast(), [where, setWhere] = useState(''), stints = useAll('stint').filter((each) => each.did === 'again' && each.pitch === one.id), name = nameOf(one)
  const pass = () => { wrote(box, { did: 'again', words: name, pitch: one.id, to: where, ...(one.good ? { good: one.good } : {}) }); setWhere(''); toast({ type: 'success', title: fill(lead.passedSaid, { name }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return <section className="ws-mk-part"><header><h2>{t.passOn}</h2></header><p>{stints.length ? fill(t.wasOn, { list: stints.map((each) => each.to || hourOf(stamp(new Date(each.at)))).join(', ') }) : t.passHow}</p>
    <form className="ws-mk-plan" onSubmit={(event) => { event.preventDefault(); pass() }}><Input aria-label={lead.where} placeholder={lead.passedTo} value={where} onChange={(event) => setWhere(event.target.value)} name="where" /><Button type="submit" variant="outline">{lead.passed}</Button></form></section>
}
/** One page of ours: out, not yet, or what went wrong, with either Meta auto-publish or manual copy+link-back. */
function Went({ one, each, outlet, connected, may, onSent }: { one: Pitch; each: PitchTo; outlet: Outlet | undefined; connected: boolean; may: boolean; onSent: () => void }) {
  const box = useBox(), t = usePostWords(), people = usePeople(), { toast } = useToast(), [open, setOpen] = useState<'up' | 'not' | 'count' | null>(null), [text, setText] = useState(''), [seen, setSeen] = useState(String(each.seen ?? '')), [pressed, setPressed] = useState(String(each.pressed ?? '')), [busy, setBusy] = useState(false)
  const held = useHeld(one), canSendMeta = one.state === 'yes' && may && each.state !== 'out' && connected && !held, go = one.state === 'yes' && may && each.state !== 'out' && !connected && !held, shut = () => { setOpen(null); setText('') }, number = (value: string) => Math.max(0, Math.round(Number(value) || 0)), who = each.by && people.get(each.by)?.name
  const publishNow = async () => {
    if (!outlet) return
    setBusy(true)
    try {
      const res = await fetch('/api/marketing/publish', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pitchId: one.id, outletId: outlet.id }) })
      const data = await res.json().catch(() => ({})) as { ok?: boolean; already?: boolean; why?: string }
      if (data.ok) { toast({ type: 'success', title: data.already ? t.alreadyOut : t.published }); onSent() }
      else toast({ type: 'error', title: data.why || t.w_failed })
    } catch { toast({ type: 'error', title: t.w_failed }) }
    finally { setBusy(false) }
  }
  const refreshStats = async () => {
    if (!outlet) return
    setBusy(true)
    try {
      const res = await fetch('/api/marketing/insights', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pitchId: one.id, outletId: outlet.id }) })
      const data = await res.json().catch(() => ({})) as { ok?: boolean; why?: string }
      if (!data.ok) toast({ type: 'info', title: data.why || t.noFigure })
    } finally { setBusy(false) }
  }
  return (
    <li>
      <div className="ws-mk-went">{outlet ? <Mark net={outlet.net} /> : null}<span><b>{outlet ? `${SPEC[outlet.net].name} · ${outlet.name}` : t.pageGone}</b><small data-wrong={each.state === 'failed' || undefined}>{each.state === 'failed' ? each.why || t.w_failed : each.state === 'out' ? [t.w_out, each.at ? hourOf(stamp(new Date(each.at))) : '', who ? fill(t.byHand, { who }) : '', each.seen === undefined ? t.noFigure : ''].filter(Boolean).join(' · ') : t.w_waits}</small></span>
        {each.url ? <a href={each.url} target="_blank" rel="noopener noreferrer">{t.openIt}<ExternalLink aria-hidden="true" /></a> : null}
        {each.state === 'out' && connected && each.extId && may ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void refreshStats()}><RefreshCw aria-hidden="true" />{t.fetchNumbers}</Button> : null}
        {each.state === 'out' && may ? <Button variant="ghost" size="sm" onClick={() => setOpen(open ? null : 'count')}>{each.seen === undefined ? t.setNumbers : fill(t.seenN, { n: formatNumber(each.seen) })}</Button> : null}
        {canSendMeta && !open ? <span className="ws-mk-does"><Button size="sm" disabled={busy} onClick={() => void publishNow()}><Send aria-hidden="true" />{busy ? t.publishing : each.state === 'failed' ? t.retryNow : t.publishNow}</Button></span> : null}
        {go && !open ? <span className="ws-mk-does">{each.state === 'failed' ? <Button variant="outline" size="sm" onClick={() => tryAgain(box, one.id, each.outlet)}>{t.again}</Button> : <Button variant="ghost" size="sm" onClick={() => setOpen('not')}>{t.failedTo}</Button>}<Button variant="outline" size="sm" onClick={() => setOpen('up')}>{t.pasteLink}</Button></span> : null}</div>
      {open === 'up' || open === 'not' ? <form className="ws-mk-plan" onSubmit={(event) => { event.preventDefault(); if (open === 'up') { if (!wentUp(box, one.id, each.outlet, text)) onSent() } else didNot(box, one.id, each.outlet, text); shut() }}><Field label={open === 'up' ? t.where_ : t.whyFailed}>{(p) => <Input {...p} autoFocus value={text} placeholder={open === 'up' ? 'https://' : ''} onChange={(event) => setText(event.target.value)} />}</Field><Button type="button" variant="ghost" onClick={shut}>{t.stopShort}</Button><Button type="submit" variant="outline" disabled={open === 'not' && !text.trim()}>{t.done}</Button></form> : null}
      {open === 'count' ? <form className="ws-mk-plan" onSubmit={(event) => { event.preventDefault(); counted(box, one.id, each.outlet, number(seen), number(pressed)); shut() }}><Field label={t.howSeen}>{(p) => <Input {...p} autoFocus inputMode="numeric" value={seen} onChange={(event) => setSeen(event.target.value)} />}</Field><Field label={t.howPressed}>{(p) => <Input {...p} inputMode="numeric" value={pressed} onChange={(event) => setPressed(event.target.value)} />}</Field><Button type="submit" variant="outline">{t.done}</Button></form> : null}
    </li>
  )
}
