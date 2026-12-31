// origin: siso build. Evenings live: all of them, and one with who claimed what, what people wrote and what is shown. The one filled button is always the
// next thing to do: begin, take in what people wrote.
import { useMemo, useState } from 'react'
import { ClipboardPaste, Plus, Radio } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Button, Field, Input, StatusBadge, Switch, Textarea, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, DataTable, Drawer, EmptyLine, MoreMenu, PickOne, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { Moment, Scenery } from '../base/art.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Top, Two } from '../base/list.tsx'
import { newId, type Evening, type LiveWord, type Net } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { clock, go, when } from '../base/words.ts'
import { NAMED } from '../marketing/adverts/said.ts'
import { NETS } from '../marketing/post.ts'
import { bring } from '../order-rules/acts.ts'
import { tillOf, type Till } from '../order-rules/pay.ts'
import { readShop } from '../shop/settings.ts'
import { exact } from '../till/said.ts'
import { messageFor } from './message.ts'
import { linesIn, readWord } from './read.ts'
import { buyersOf, isOpen, lapse, longer, MINUTES, MOST, ordersOf, settle, isByHand, take, toLook, wrongEvening, type BuyerIs, type BuyerRow } from './take.ts'
import { Things } from './things.tsx'
import { fill, useLiveWords, type LiveWords } from './words.ts'
import './evening.css'

const TONES: Record<BuyerIs, 'ok' | 'next' | 'warn' | 'crit' | 'quiet'> = { paid: 'ok', part: 'warn', waits: 'next', late: 'crit', back: 'quiet' }, STATES = { plan: 'next', on: 'live', over: 'quiet' } as const, RANK = { on: 0, plan: 1, over: 2 } as const
const TABS = ['buyers', 'comments', 'things'] as const
const linkOf = (key: string) => `${location.origin}/p/${key}`
const useTill = (): Till => { const box = useBox(), orders = useAll('order'), paid = useAll('payment'), bills = useAll('bill'); return useMemo(() => tillOf(box), [box, orders, paid, bills]) }

export default function Live({ id, tab, which }: { id?: string; tab?: string; which?: string }) {
  const t = useLiveWords(), one = useAll('evening').find((each) => each.id === id)
  if (!id || id === 'new') return <All making={id === 'new'} />
  return one ? <One key={one.id} one={one} tab={TABS.find((each) => each === tab) ?? (one.state === 'plan' ? 'things' : 'buyers')} which={which} /> : <NotHere title={t.gone} back={['orders', 'live']} backLabel={t.title} />
}

function All({ making }: { making: boolean }) {
  const t = useLiveWords(), box = useBox(), house = useHouse(), all = useAll('evening'), orders = useAll('order'), till = useTill(), [name, setName] = useState(''), [net, setNet] = useState('facebook')
  const rows = useMemo(() => [...all].sort((a, z) => RANK[a.state] - RANK[z.state] || (z.began ?? z.at) - (a.began ?? a.at)).map((one) => { const theirs = ordersOf(orders, one.id).filter((each) => each.state !== 'cancelled'); return { ...one, claimed: theirs.reduce((n, each) => n + till.order(each).worth, 0), paid: theirs.reduce((n, each) => n + till.order(each).paid, 0) } }), [all, orders, till])
  const make = () => { const made: Evening = { id: newId(), name: name.trim(), ...(net ? { net: net as Net } : {}), state: 'plan', shows: [], said: [], minutes: house.liveSale?.minutes ?? MINUTES, most: house.liveSale?.most ?? MOST, by: box.me, at: Date.now() }; if (!made.name) return; box.put('evening', made); go('orders', 'live', made.id) }
  return (
    <div className="ws-sheet ws-sale ws-live">
      <Head title={t.title}><Do icon={<Plus aria-hidden="true" />} label={t.make} onClick={() => go('orders', 'live', 'new')} /></Head>
      {rows.length ? <DataTable label={t.title} maxHeight="none" rows={rows} rowKey={(each) => each.id} columnFilters={false} memoryKey="evenings" onOpen={(each) => go('orders', 'live', each.id)} empty={{ title: t.none }} columns={[
        { id: 'name', header: t.name, value: (each) => each.name, cell: (each) => <Two mark={<Radio />} top={each.name} under={[each.net ? NAMED[each.net] : '', when(each.began ?? each.at)].filter(Boolean).join(' · ')} /> },
        { id: 'state', header: t.state, phone: 'end', value: (each) => t[each.state], cell: (each) => <StatusBadge tone={STATES[each.state]}>{t[each.state]}</StatusBadge> },
        { id: 'claimed', header: t.claimedSum, numeric: true, phone: 'end', value: (each) => each.claimed, cell: (each) => (each.claimed ? <b>{exact(each.claimed, house.currency)}</b> : '–') },
        { id: 'paid', header: t.paidSum, numeric: true, priority: 2, value: (each) => each.paid, cell: (each) => (each.paid ? exact(each.paid, house.currency) : '–') },
      ]} /> : <Nothing scene="stage-before-show" under title={t.none} line={t.noneWhy}><Button variant="outline" onClick={() => go('orders', 'live', 'new')}>{t.make}</Button></Nothing>}
      <Drawer open={making} onClose={() => go('orders', 'live')} title={t.make} closeLabel={t.close}>
        <form className="ws-live-form" onSubmit={(event) => { event.preventDefault(); make() }}>
          <Field label={t.name}>{(p) => <Input {...p} value={name} maxLength={80} autoFocus placeholder={t.nameLike} onChange={(event) => setName(event.target.value)} />}</Field>
          <PickOne plain showLabel label={t.where} value={net} onChange={setNet} options={[...NETS.filter((each) => each !== 'google').map((each) => ({ value: each as string, label: NAMED[each] })), { value: '', label: t.else }]} />
          <div><Button type="submit" disabled={!name.trim()}>{t.create}</Button></div>
        </form>
      </Drawer>
    </div>
  )
}

function One({ one, tab, which }: { one: Evening; tab: (typeof TABS)[number]; which: string | undefined }) {
  const t = useLiveWords(), box = useBox(), house = useHouse(), { toast } = useToast(), now = useNow(15_000), orders = useAll('order'), till = useTill(), sites = useAll('site'), [open, setOpen] = useState<'take' | 'settings'>(), [justClosed, setJustClosed] = useState(false)
  const rows = useMemo(() => buyersOf(orders, till, one.id, now), [orders, till, one.id, now]), late = rows.filter((each) => each.is === 'late'), sum = (is: BuyerIs[], of: (row: BuyerRow) => number = (row) => row.all) => rows.reduce((n, each) => n + (is.includes(each.is) ? of(each) : 0), 0), money = (n: number) => exact(n, house.currency), asks = toLook(one).length
  const paid = sum(['paid', 'part'], (each) => each.all - Math.max(0, each.owes)), waits = sum(['waits', 'late', 'part'], (each) => Math.max(0, each.owes)), all = paid + waits, stop = wrongEvening(box, one), shop = sites.find((each) => each.kind === 'shop'), set = shop ? readShop(shop.shop) : undefined, noBank = !set?.bank?.trim() && !set?.scan?.account
  const at = (next: (typeof TABS)[number], more?: string) => go('orders', 'live', one.id, next, more), start = () => { if (stop) { toast({ type: 'error', title: t[stop === 'gone' ? 'lost' : stop] }); at('things'); return } box.patch('evening', one.id, { state: 'on', began: one.began ?? Date.now(), ended: undefined }); at('buyers') }
  const picked = tab === 'buyers' ? rows.find((each) => each.order.id === which) : undefined
  return (
    <div className="ws-sheet ws-sale ws-live">
      <Head title={one.name}>
        {one.state === 'on' ? <Do icon={<ClipboardPaste aria-hidden="true" />} label={t.takeIn} onClick={() => setOpen('take')} /> : one.state === 'plan' ? <Do icon={<Radio aria-hidden="true" />} label={t.start} onClick={start} /> : null}
        <MoreMenu items={[...(one.state === 'on' ? [{ id: 'end', label: t.end, onSelect: () => { box.patch('evening', one.id, { state: 'over', ended: Date.now() }); setJustClosed(true) } }] : one.state === 'over' ? [{ id: 'again', label: t.again, onSelect: () => { setJustClosed(false); start() } }] : []), { id: 'settings', label: t.settings, onSelect: () => setOpen('settings') }, ...(one.said.length ? [] : [{ id: 'drop', label: t.drop, onSelect: () => { box.drop('evening', one.id); go('orders', 'live'); toast({ type: 'success', title: one.name, action: { label: t.undo, onClick: () => { box.undo() } } }) } }])]} />
      </Head>
      {one.state === 'over' ? <div className="ws-live-close">{justClosed ? <Moment name="goal-reached" size={64} playKey={one.ended ?? one.id} onRest={() => setJustClosed(false)} /> : <Scenery name="evening-close" width={240} />}<div><b>{money(paid)}</b><span>{t.paidSum}{all ? ` · ${t.claimedSum} ${money(all)}` : ''}</span></div></div> : null}
      {all && one.state !== 'over' ? <Top figure={money(all)} says={t.claimedSum} parts={[{ id: 'paid', sum: paid, shown: money(paid), says: t.is_paid, tone: 'ok' }, { id: 'waits', sum: waits, shown: money(waits), says: t.is_waits, tone: 'info' }]} /> : null}
      {late.length ? <div className="ws-live-bar"><b>{fill(t.lateBar, { n: formatNumber(late.length) })}</b><Button variant="outline" size="sm" onClick={() => { const n = lapse(box, Date.now(), one.id); toast({ type: 'success', title: fill(t.letDone, { n: formatNumber(n) }) }) }}>{t.letAll}</Button></div> : null}
      {noBank && one.state !== 'over' ? <div className="ws-live-bar"><span>{t.noBank}</span><Button variant="outline" size="sm" onClick={() => go('shop')}>{t.toShop}</Button></div> : null}
      <Tabs label={one.name} value={tab} onValueChange={(next) => at(next as typeof tab)} items={[{ value: 'buyers', label: t.buyers, count: rows.filter((each) => each.is !== 'back').length || undefined }, { value: 'comments', label: t.comments, count: asks || undefined }, { value: 'things', label: t.things }]}>
        <TabPanel value="buyers">{tab === 'buyers' ? <Buyers one={one} rows={rows} now={now} /> : null}</TabPanel>
        <TabPanel value="comments">{tab === 'comments' ? <Comments one={one} /> : null}</TabPanel>
        <TabPanel value="things">{tab === 'things' ? <Things one={one} /> : null}</TabPanel>
      </Tabs>
      <Drawer open={!!picked} onClose={() => at('buyers')} title={picked?.order.who ?? ''} closeLabel={t.close}>{picked ? <Buyer key={picked.order.id} row={picked} one={one} now={now} /> : null}</Drawer>
      <Drawer open={open === 'take' && one.state === 'on'} onClose={() => setOpen(undefined)} title={t.takeIn} closeLabel={t.close}><TakeIn one={one} onDone={() => { setOpen(undefined); at('buyers') }} /></Drawer>
      <Drawer open={open === 'settings'} onClose={() => setOpen(undefined)} title={t.settings} closeLabel={t.close}><Setup one={one} /></Drawer>
    </div>
  )
}

const leftSays = (t: LiveWords, { order, is }: BuyerRow, now: number): string => (is !== 'waits' && is !== 'late' ? '' : is === 'late' ? t.is_late : order.evening?.until ? fill(t.left, { n: formatNumber(Math.max(1, Math.round((order.evening.until - now) / 60_000))) }) : t.open)
const holds = (one: Evening, { order }: BuyerRow) => order.lines.map((line) => `${formatNumber(line.count)} × ${one.shows.find((each) => each.id === line.id)?.code ?? line.words}`).join(', ')

function Buyers({ one, rows, now }: { one: Evening; rows: BuyerRow[]; now: number }) {
  const t = useLiveWords()
  if (!rows.length) return <Nothing scene="stage-before-show" under title={t.noBuyers} line={one.state === 'plan' ? t.planWhy : t.noBuyersWhy} />
  return <DataTable label={t.buyers} maxHeight="none" rows={rows} rowKey={(each) => each.order.id} columnFilters={false} onOpen={(each) => go('orders', 'live', one.id, 'buyers', each.order.id)} empty={{ title: t.noBuyers }} columns={[
    { id: 'who', header: t.buyer, value: (each) => each.order.who, cell: (each) => <Two who={each.order.who} top={each.order.who} under={holds(one, each)} /> },
    { id: 'is', header: t.state, sortable: false, phone: 'end', cell: (each) => <StatusBadge tone={TONES[each.is]}>{t[`is_${each.is}`]}</StatusBadge> },
    { id: 'until', header: t.until, sortable: false, priority: 2, cell: (each) => (each.is === 'waits' ? leftSays(t, each, now) : '–') },
    { id: 'told', header: t.told, sortable: false, priority: 2, cell: (each) => (each.order.evening?.told ? `${t.toldAt} ${clock(each.order.evening.told)}` : each.is === 'waits' ? t.notTold : '–') },
    { id: 'sum', header: t.sum, numeric: true, phone: 'end', value: (each) => each.all, cell: (each) => <b>{exact(each.is === 'part' ? each.owes : each.all, each.order.currency)}</b> },
  ]} />
}

function Buyer({ row, one, now }: { row: BuyerRow; one: Evening; now: number }) {
  const t = useLiveWords(), box = useBox(), house = useHouse(), { toast } = useToast(), { order, is } = row, link = order.web ? linkOf(order.web.key) : '', says = messageFor(house, order, link, one, row.owes), wrote = one.said.filter((each) => each.got?.some((got) => got.order === order.id)), open = isOpen(order, { paid: order && row.all - row.owes })
  const copy = () => { void navigator.clipboard?.writeText(says).then(() => { toast({ type: 'success', title: fill(t.copied, { who: order.who }) }); box.quietly(() => box.patch('order', order.id, { evening: { ...order.evening!, told: Date.now() } })) }, () => {}) }
  const letGo = () => { if (!bring(box, order.id, 'cancelled')) toast({ type: 'success', title: fill(t.wentBack, { who: order.who }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return (
    <div className="ws-live-one">
      <div className="ws-live-line"><span><StatusBadge tone={TONES[is]}>{t[`is_${is}`]}</StatusBadge>{is === 'waits' ? <span>{leftSays(t, row, now)}</span> : null}</span><MoreMenu items={[{ id: 'see', label: t.see, onSelect: () => go('orders', order.id) }, ...(open ? [{ id: 'more', label: t.more, onSelect: () => longer(box, order.id, 10) }, { id: 'go', label: t.letGo, onSelect: letGo }] : [])]} /></div>
      {is === 'back' || is === 'late' ? null : <pre>{says}</pre>}
      {wrote.length ? <ul>{wrote.map((each) => <li key={each.id}><q>{each.words}</q><time>{clock(each.at)}</time></li>)}</ul> : null}
      {is === 'late' ? <ActionFoot label={t.owes} value={exact(row.owes, order.currency)}><Button variant="outline" onClick={letGo}>{t.letGo}</Button><Button onClick={() => longer(box, order.id, 10)}>{t.more}</Button></ActionFoot> : is === 'back' || !link ? <div><Button variant="outline" onClick={() => go('orders', order.id)}>{t.see}</Button></div> : <ActionFoot label={t.owes} value={exact(Math.max(0, row.owes), order.currency)}><Button onClick={copy}>{t.copy}</Button></ActionFoot>}
    </div>
  )
}

function Comments({ one }: { one: Evening }) {
  const t = useLiveWords(), [only, setOnly] = useState(true), [at, setAt] = useState<string>(), look = useMemo(() => toLook(one), [one]), said = useMemo(() => one.said.filter((each) => !isByHand(each)), [one.said]), some = only && look.length > 0, codes = new Map(one.shows.map((each) => [each.id, each.code])), rows = useMemo(() => (some ? look : said).toReversed(), [look, said, some]), picked = look.find((each) => each.id === at)
  if (!said.length) return <Nothing scene="stage-before-show" under title={t.noComments} line={one.state === 'plan' ? t.planWhy : t.noBuyersWhy} />
  const came = (each: LiveWord) => each.got?.map(({ show, n, no }) => fill(no ? t[`no_${no}`] : n < 0 ? t.gotBack : t.got, { n: formatNumber(Math.abs(n)), code: codes.get(show) ?? '' })).join(', ')
  return <div className="ws-sale-part">
    {look.length ? <div className="ws-live-pick"><Button size="sm" variant={some ? 'secondary' : 'ghost'} aria-pressed={some} onClick={() => setOnly(true)}>{t.look} {formatNumber(look.length)}</Button><Button size="sm" variant={some ? 'ghost' : 'secondary'} aria-pressed={!some} onClick={() => setOnly(false)}>{t.all} {formatNumber(said.length)}</Button></div> : null}
    <DataTable label={t.comments} maxHeight="none" rows={rows} rowKey={(each) => each.id} columnFilters={false} empty={{ title: t.noLook }} onOpen={(each) => { const order = each.got?.find((got) => got.order)?.order; if (look.includes(each)) setAt(each.id); else if (order) go('orders', 'live', one.id, 'buyers', order) }} columns={[
      { id: 'who', header: t.buyer, sortable: false, cell: (each) => <Two who={each.who} top={each.who} under={each.words} /> },
      { id: 'is', header: t.state, sortable: false, phone: 'end', cell: (each) => <StatusBadge tone={each.got?.some((got) => got.no) ? 'warn' : each.is === 'claim' ? 'ok' : each.is === 'asks' || each.is === 'much' ? 'next' : 'quiet'}>{t[`s_${each.is}`]}</StatusBadge> },
      { id: 'got', header: t.has, sortable: false, priority: 2, cell: (each) => came(each) || '–' },
      { id: 'at', header: t.when, numeric: true, sortable: false, phone: 'end', cell: (each) => clock(each.at) },
    ]} />
    <Drawer open={!!picked} onClose={() => setAt(undefined)} title={picked?.who ?? ''} closeLabel={t.close}>{picked ? <Settle key={picked.id} one={one} word={picked} came={came(picked) ?? ''} onDone={() => setAt(undefined)} /> : null}</Drawer>
  </div>
}
/** A comment nobody but a person can read: write a claim down for them, or say that it is seen to. */
function Settle({ one, word, came, onDone }: { one: Evening; word: LiveWord; came: string; onDone: () => void }) {
  const t = useLiveWords(), box = useBox(), { toast } = useToast(), read = readWord(word.words, one.shows.map((each) => each.code), one).parts[0], missed = word.got?.find((each) => each.no), [show, setShow] = useState(missed?.show ?? one.shows.find((each) => each.code === read?.code)?.id ?? one.shows[0]?.id ?? ''), [many, setMany] = useState(String(missed?.n ?? read?.n ?? 1)), n = Math.trunc(Number(many))
  const give = () => { const got = settle(box, one.id, word.id, { show, n }), some = got.some((each) => each.order); toast({ type: some ? 'success' : 'error', title: some ? fill(t.gave, { who: word.who }) : t.gaveNone }); if (some) onDone() }
  return <div className="ws-live-form">
    <q>{word.words}</q>{came ? <p>{came}</p> : null}
    {one.state === 'on' && one.shows.length ? <><PickOne plain showLabel label={t.thing} value={show} onChange={setShow} options={one.shows.map((each) => ({ value: each.id, label: `${each.code} ${String(Object.values(box.one('row', each.good)?.values ?? {})[0] ?? '')}` }))} />
      <Field label={t.howMany}>{(p) => <Input {...p} inputMode="numeric" value={many} onChange={(event) => setMany(event.target.value)} />}</Field></> : null}
    <div className="ws-live-pick">{one.state === 'on' && one.shows.length ? <Button disabled={!(n > 0 && n < 10_000)} onClick={give}>{t.giveIt}</Button> : null}<Button variant="outline" onClick={() => { settle(box, one.id, word.id); onDone() }}>{t.done}</Button></div>
  </div>
}

function TakeIn({ one, onDone }: { one: Evening; onDone: () => void }) {
  const t = useLiveWords(), box = useBox(), { toast } = useToast(), [text, setText] = useState(''), { comes, left } = useMemo(() => linesIn(text), [text]), had = useMemo(() => new Set(one.said.map((each) => each.id)), [one.said]), codes = one.shows.map((each) => each.code)
  const fresh = comes.filter((each) => !had.has(each.id!)), read = fresh.map((each) => readWord(each.words, codes, one).is), count = (...is: string[]) => read.filter((each) => is.includes(each)).length, n = formatNumber
  const does = () => { const done = take(box, one.id, comes); toast({ type: done.missed ? 'info' : 'success', title: done.fresh ? [fill(t.took, { n: n(done.claims) }), done.missed ? fill(t.missed, { n: n(done.missed) }) : ''].filter(Boolean).join(', ') : t.nothing }); setText(''); onDone() }
  return (
    <div className="ws-live-form">
      <Field label={t.paste} help={t.pasteWhy}>{(p) => <Textarea {...p} rows={12} autoFocus value={text} placeholder={t.pasteLike} onChange={(event) => setText(event.target.value)} />}</Field>
      {comes.length ? <p role="status">{[fill(t.read, { n: n(fresh.length) }), count('claim') ? fill(t.readClaims, { n: n(count('claim')) }) : '', count('asks', 'much') ? fill(t.readAsks, { n: n(count('asks', 'much')) }) : '', comes.length > fresh.length ? fill(t.readAgain, { n: n(comes.length - fresh.length) }) : ''].filter(Boolean).join(' · ')}</p> : null}
      {left.length ? <p data-warn="">{fill(t.readLeft, { n: n(left.length), l: left.slice(0, 3).join(' / ').slice(0, 160) })}</p> : null}
      <div><Button disabled={!fresh.length} onClick={does}>{t.take}</Button></div>
    </div>
  )
}

function Setup({ one }: { one: Evening }) {
  const t = useLiveWords(), box = useBox(), set = (part: Partial<Evening>) => box.patch('evening', one.id, part), whole = (typed: string, most: number, least = 0) => { const n = Math.trunc(Number(typed)); return typed.trim() && Number.isFinite(n) && n >= least && n <= most ? n : undefined }
  return (
    <div className="ws-live-form">
      <Field label={t.name}>{(p) => <Input {...p} defaultValue={one.name} maxLength={80} onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== one.name) set({ name }) }} />}</Field>
      <Field label={t.minutes} help={t.minutesWhy}>{(p) => <Input {...p} inputMode="numeric" defaultValue={one.minutes} onBlur={(event) => { const minutes = whole(event.target.value, 10_080); if (minutes === undefined) event.target.value = String(one.minutes); else if (minutes !== one.minutes) set({ minutes }) }} />}</Field>
      <Field label={t.mostEach} help={t.mostEachWhy}>{(p) => <Input {...p} inputMode="numeric" defaultValue={one.most} onBlur={(event) => { const most = whole(event.target.value, 999, 1); if (most === undefined) event.target.value = String(one.most); else if (most !== one.most) set({ most }) }} />}</Field>
      <Field label={t.strict} help={t.strictWhy}>{(p) => <Switch {...p} label={t.strict} hideLabel checked={!!one.strict} onCheckedChange={(on) => set({ strict: on || undefined })} />}</Field>
    </div>
  )
}
