// origin: siso build. One customer on one page: who they are, what they owe or bought, what waits, their orders and what was said, and beside it what is
// known of them. Writing down a call, taking money and changing something open beside the page.
import { ArrowLeft, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { ContactFace } from '../base/bust.tsx'
import { Drawer, MoreMenu, usePhone } from '@siso-blocks/bos/desk'
import { AfterBuyer } from '../after/on-order.tsx'
import { RepeatsOf } from '../repeats/on-who.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { rowName } from '../base/links.ts'
import { isOwner } from '../base/line.ts'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { reason } from '../calls/say.ts'
import { weighed } from '../calls/weighed.tsx'
import { everyDue } from '../calls/who.ts'
import { newOrder } from '../order-rules/new.ts'
import { factsOf, oldWords, owesWords } from '../order-rules/index.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { Hatches, useWaits } from '../hatch/from.tsx'
import { Accounts, useAccountWords } from './accounts.tsx'
import { About } from './about.tsx'
import { unopened } from '../client-drive/index.ts'
import { fill as counted } from '../base/money-say.ts'
import { CallForm, Said } from './care.tsx'
import { Collect } from './collect.tsx'
import { Deals, Owing } from './deals.tsx'
import { useUnheard } from './how.tsx'
import { Moment } from '../base/art.tsx'
import { Nothing } from '../base/nothing.tsx'
import { takeFirstAdded } from './add.tsx'
import { talksOf } from './book.ts'
import { joinedTo, pagesOf, split, twinOf } from './join.ts'
import { JoinUp } from './join-up.tsx'
import { useSeesOwed } from './owes.tsx'
import { beside, dayOn, Reach, sums } from './parts.tsx'
import { Limit, mayLimit } from './limit.tsx'
import { TierCard } from './tiers.tsx'
import { PointsBook, PointsPart } from './points.tsx'
import { Profile } from './profile.tsx'
import { isAt, Sheet, TradePart, WhoPart } from '../trade/part.tsx'
import { useT } from './said.ts'
import { ThreePart, ThreeSheet } from './tri-offset-view.tsx'
import { stageName } from './stage.ts'
import { useMay, type Customer } from './use.ts'

export function One({ one, at, today, compare }: { compare?: string; one: Customer; at?: string; today: string }) {
  const box = useBox(), t = useT(), a = useAccountWords(), { lang, currency } = useHouse(), phone = usePhone(), may = useMay(one.table), { known } = one, sees = useSeesOwed(), facts = factsOf(known.stands), owes = facts.length > 0, sum = (n: number, of = currency) => exact(n, of)
  // Owed now is always said, nought too; what is ordered and not paid yet only where there is some.
  const stands = [...(facts.some((each) => each.is === 'now') ? [] : [{ is: 'now' as const, sum: sum(0), cents: 0, currency, late: 0, old: 0 }]), ...facts]
  const due = everyDue(box).find((each) => each.row?.id === one.id), back = () => go('customers', one.id), town = beside(one), { toast } = useToast(), bad = useUnheard().find((each) => each.row === one.id), rows = useAll('row'), threads = useAll('thread'), calls = useAll('call'), remarks = useAll('remark'), parts = useMemo(() => joinedTo(box, one.id), [box, one, rows]), twin = useMemo(() => (may.join ? twinOf(box, one.table, one.row) : undefined), [box, one, rows, may])
  const stale = useAll('driveitem').filter((each) => each.client === one.id && unopened(each)).length
  const [welcome, setWelcome] = useState(() => takeFirstAdded(one.id)), pages = useMemo(() => pagesOf(box, one.id), [box, one.id, rows]), talks = talksOf(threads, one.id)
  const hasSaid = talks.length > 0 || calls.some((each) => pages.has(each.to) || talks.some((th) => th.id === each.to)) || remarks.some((each) => each.on.of === 'row' && pages.has(each.on.id))
  const empty = !owes && !known.times && !hasSaid
  const waits = useWaits({ of: 'row', id: one.id }), files = <Hatches on={{ of: 'row', id: one.id }} name={one.name} />
  const copyPortalLink = async () => {
    try {
      const got = await box.source?.customerPortal?.link(one.id)
      if (!got?.url) throw new Error()
      await navigator.clipboard?.writeText(got.url).catch(() => {})
      toast({ type: 'success', title: t.portalCopied })
    } catch {
      toast({ type: 'error', title: t.portalFailed })
    }
  }
  return (
    <div className="ws-sheet ws-cust ws-cust-one" data-customer={one.id}>
      <Head title={one.name}>{may.sell ? <Do icon={<Plus aria-hidden="true" />} label={t.newOrder} onClick={() => go('orders', box.put('order', newOrder(box, { who: one.name, row: one.id })).id)} /> : null}<span className="ws-cust-dots"><MoreMenu label={t.more} items={[{ id: 'edit', label: t.change, onSelect: () => go('customers', one.id, 'profile') }, box.source?.customerPortal && { id: 'portal-link', label: t.portalLink, onSelect: () => void copyPortalLink() }, may.write && mayLimit(one, isOwner(box.one('person', box.me))) && { id: 'limit', label: t.credit, onSelect: () => go('customers', one.id, 'limit') }, may.write && { id: 'accounts', label: a.accounts, onSelect: () => go('customers', one.id, 'accounts') }, may.join && { id: 'join', label: t.join, onSelect: () => go('customers', one.id, 'join') }, ...(may.join ? parts.filter(each => !each.joined?.customer?.final).map((each) => ({ id: each.id, label: fill(t.splitOff, { name: rowName(box, each.id) }), onSelect: () => { if (split(box, each)) toast({ type: 'success', title: fill(t.splitDone, { name: rowName(box, each.id) }) }) } })) : []), { id: 'table', label: t.table, onSelect: () => go('tables', one.table.id, 'row', one.id) }]} /></span></Head>
      {phone ? null : <a href={to('customers')} className="ws-cust-back"><ArrowLeft aria-hidden="true" />{t.back}</a>}
      <header className="ws-cust-face"><ContactFace name={one.name} size={56} /><div><span>{[stageName(one.stage, lang), one.kind, town].filter(Boolean).join(' · ')}</span><Reach row={one.id} phone={one.phone} /></div></header>
      {due ? <section className="ws-cust-due"><p>{weighed(reason(due, lang))}</p>{due.why === 'waits' && due.thread ? <Button size="sm" variant="outline" onClick={() => go('inbox', due.thread!.id)}>{t.answer}</Button> : may.speak ? <Button size="sm" variant="outline" onClick={() => go('customers', one.id, due.why === 'unhappy' ? 'came' : 'care')}>{t.write}</Button> : null}</section> : null}
      {stale ? <section className="ws-cust-due"><p>{counted(t.unopened, { n: stale })}</p><Button size="sm" variant="outline" onClick={() => go('client-drive', one.id)}>{t.openDrive}</Button></section> : null}
      {twin ? <section className="ws-cust-due"><p>{fill(t.sameNumber, { name: twin.name })}</p><Button size="sm" variant="outline" onClick={() => go('customers', one.id, 'join')}>{t.joinIt}</Button></section> : null}
      {owes || known.times ? <section className="ws-cust-stats" aria-label={one.name}>
        {sees ? stands.map((each) => <div key={`${each.is} ${each.currency}`} className="ws-cust-stat" data-owes={each.is}><span className="ws-cust-stat-label">{owesWords(each.is, lang)}</span><strong className="ws-cust-stat-value">{each.sum}</strong><span className="ws-cust-stat-sub" data-late={each.late > 0 || undefined}>{each.is === 'ahead' ? t.aheadWhy : each.late > 0 ? <><i className="ws-cust-stat-dot" aria-hidden="true" />{sum(each.late, each.currency)} {t.lateSum}{each.cents > each.late ? ` · ${sum(each.cents - each.late, each.currency)} ${t.soonSum}` : ''}</> : t.nothingLate}</span>{each.old ? <span className="ws-cust-stat-sub" data-owes="old">{oldWords(sum(each.old, each.currency), lang)}</span> : null}</div>)
          : <div className="ws-cust-stat" data-owes="unknown"><span className="ws-cust-stat-label">{owesWords('now', lang)}</span><strong className="ws-cust-stat-value">–</strong><span className="ws-cust-stat-sub">{owesWords('unknown', lang)}</span></div>}
        <div className="ws-cust-stat"><span className="ws-cust-stat-label">{t.boughtAll}</span><strong className="ws-cust-stat-value">{sums(known.spent) || sum(0)}</strong></div>
        <div className="ws-cust-stat"><span className="ws-cust-stat-label">{t.orders}</span><strong className="ws-cust-stat-value">{numbered(known.times)}</strong><span className="ws-cust-stat-sub">{known.last ? fill(t.lastDay, { day: dayOn(known.last) }) : t.never}</span></div>
      </section> : null}
      {welcome ? <div className="ws-cust-moment" aria-hidden="true"><Moment name="new-customer" size={96} onRest={() => setWelcome(false)} /></div> : null}
      <div className="ws-cust-two">
        <div>
          {empty ? <Nothing under scene="welcome" picture="orders" title={t.ordersNone} line={t.careNone}>{may.speak ? <Button size="sm" variant="outline" onClick={() => go('customers', one.id, 'care')}>{t.write}</Button> : null}</Nothing> : <>
            <Owing one={one} sell={may.take} today={today} />
            <Deals one={one} />
            <Said one={one} write={may.speak} />
          </>}
        </div>
        <aside>{waits ? files : null}<TierCard id={one.id} /><PointsPart row={one.id} /><WhoPart row={one.id} /><TradePart row={one.id} write={may.write} /><ThreePart row={one.id} /><RepeatsOf row={one.id} /><AfterBuyer row={one.id} /><About one={one} may={may} />{waits ? null : files}</aside>
      </div>
      <ThreeSheet row={one.id} open={at === 'three'} write={may.write} closeLabel={t.close} />
      <Drawer open={at === 'care' && may.speak} onClose={back} title={t.write} closeLabel={t.close}>{at === 'care' ? <CallForm one={one} onDone={back} /> : null}</Drawer>
      <Drawer open={at === 'came' && may.speak && !!bad} onClose={back} title={t.what2} closeLabel={t.close}>{at === 'came' && bad ? <CallForm one={one} about={bad} onDone={() => go('customers', 'how')} /> : null}</Drawer>
      <Drawer open={at === 'debts' && may.take} onClose={back} title={fill(t.collectFrom, { name: one.name })} closeLabel={t.close}>{at === 'debts' ? <Collect row={one.id} name={one.name} onClose={back} /> : null}</Drawer>
      <Sheet row={one.id} name={one.name} write={may.write} {...(isAt(at) ? { at } : {})} />
      <Drawer open={at === 'points'} onClose={back} title={t.points} closeLabel={t.close}>{at === 'points' ? <PointsBook row={one.id} name={one.name} /> : null}</Drawer>
      <Drawer open={at === 'limit' && may.write} onClose={back} title={t.credit} closeLabel={t.close}>{at === 'limit' ? <Limit one={one} onDone={back} /> : null}</Drawer>
      <Drawer open={at === 'accounts' && may.write} onClose={back} title={a.accounts} closeLabel={t.close}>{at === 'accounts' && may.write ? <Accounts one={one} /> : null}</Drawer>
      <Drawer open={at === 'join' && may.join} onClose={back} title={t.join} closeLabel={t.close}>{at === 'join' ? <JoinUp one={one} compare={compare} /> : null}</Drawer>
      <Drawer open={at === 'profile'} onClose={back} title={one.name} closeLabel={t.close}>{at === 'profile' ? <Profile key={one.id} one={one} may={may} onDone={back} /> : null}</Drawer>
    </div>
  )
}
