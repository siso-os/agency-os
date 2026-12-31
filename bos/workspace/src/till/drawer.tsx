// origin: siso build. The drawer: opened with what is in it, cash in and out with a reason, and counted at the end. What it should hold comes from
// the sales; nobody types it.
import { useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowUpToLine, Check, ChevronRight, Lock, Minus, Plus, Printer, Receipt } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { called } from '../base/called.ts'
import { isOwner } from '../base/line.ts'
import { isWrittenNumber, readNumber } from '../base/number.ts'
import { Do, DoLink } from '../base/do.tsx'
import { Marked } from '../base/marked.tsx'
import type { Drawer, DrawerEnd } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, count, go, to, when, words } from '../base/words.ts'
import { cents, major } from '../money/sums.ts'
import { stopSays } from '../order-rules/say.ts'
import { wayWords } from '../order-rules/words.ts'
import { closeDrawer, lastCount, moveCash, openDrawer } from './acts.ts'
import { countNotes, notesOf } from './cash.ts'
import { dayOf, differs, expectedIn, tillsOf } from './drawer.ts'
import { recount } from './recount.ts'
import { exact, fill, useT } from './said.ts'
import { RollButton } from './roll.tsx'
import { daySlip } from './slip.ts'
import { SlipView } from './slip.tsx'
import { Keys, SumField } from './sum.tsx'
import { Unsent } from './unsent.tsx'
import { printSlip, useHere, useKept, useTillAction } from './use.ts'

const Tills = () => { const t = useT(), tills = tillsOf(useHouse()), [here, setHere] = useHere(); return tills.length > 1 ? <div className="ws-layers" role="group" aria-label={t.which}>{tills.map((one) => <button key={one} type="button" aria-pressed={one === here} onClick={() => setHere(one)}>{one}</button>)}</div> : null }
/** The difference, in words and never as a bare figure. */
const gapWords = (end: Pick<DrawerEnd, 'count' | 'expected'>, currency: string, t: ReturnType<typeof useT>) => { const { how, by } = differs(end); return how === 'none' ? t.right : fill(t[how], { sum: exact(by, currency) }) }

/** Opening it, in the sheet beside the counter. `then`: where it goes on once it is open. */
export function Open({ then }: { then?: 'pay' }) {
  const save = useTillAction(), box = useBox(), t = useT(), house = useHouse(), { currency } = house, [here] = useHere(), { toast } = useToast(), owner = isOwner(useMe())
  useAll('drawer')
  const last = owner ? lastCount(box, here) : undefined, [typed, setTyped] = useState(''), [invalid, setInvalid] = useState(false), [busy, setBusy] = useState(false), float = cents(typed, currency)
  const open = (event: FormEvent) => { event.preventDefault()
    if (busy) return
    if (!isWrittenNumber(typed.trim()) || (!float && readNumber(typed) !== 0)) { setInvalid(true); return }
    setBusy(true)
    void save(draft => openDrawer(draft, here, float), done => { if (typeof done === 'string') toast({ type: 'error', title: stopSays(done, house.lang) }); else go('till', ...(then ? [then] : [])) }, 'online').finally(() => setBusy(false))
  }
  return (
    <form className="ws-pos-form" onSubmit={open}>
      <div className="ws-pos-open-note"><Marked id="paySafe" icon={null} size={32} /><p className="ws-pos-note">{t.openWhy}</p></div>
      <Unsent />
      <Tills />
      <SumField id="ws-till-float" label={t.float} unit={currency} value={typed} onValue={setTyped} start />
      {invalid && (!isWrittenNumber(typed.trim()) || (!float && readNumber(typed) !== 0)) ? <p role="alert">{t.enterFloat}</p> : null}
      {last !== undefined && (!typed || float !== last) ? <button type="button" className="ws-quiet" onClick={() => setTyped(major(last, currency))}><Check aria-hidden="true" />{fill(t.last, { sum: exact(last, currency) })}</button> : null}
      <Keys value={typed} onValue={setTyped} unit={currency} />
      <div className="ws-pos-foot"><Button type="submit" disabled={busy} className="ws-pos-main text-base">{float ? fill(t.openWith, { sum: exact(float, currency) }) : t.openEmpty}</Button></div>
      {owner ? <Days /> : null}
    </form>
  )
}

function Move({ drawer, dir }: { drawer: Drawer; dir: 'in' | 'out' }) {
  const save = useTillAction(), t = useT(), { lang } = useHouse(), { toast } = useToast(), [typed, setTyped] = useState(''), [why, setWhy] = useState(''), [bank, setBank] = useState(false), amount = cents(typed, drawer.currency), Mark = dir === 'in' ? ArrowDownToLine : ArrowUpToLine, label = dir === 'in' ? t.put : t.take
  return <Pop label={label} align="end" className="ws-till-move" trigger={<button type="button" className="ws-till-act"><Mark aria-hidden="true" /><span>{label}</span></button>}>{(close) => (
    <form onSubmit={(event) => { event.preventDefault(); if (!amount || !why.trim()) return; void save(draft => moveCash(draft, drawer.id, dir, amount, why, bank ? 'bank' : undefined), stop => { if (stop) toast({ type: 'error', title: stopSays(stop, lang) }); else { setTyped(''); setWhy(''); setBank(false); close() } }) }}>
      <SumField id="ws-till-move" label={label} unit={drawer.currency} value={typed} onValue={setTyped} start />
      <label className="ws-till-in"><span>{t.whyMove}</span><input className="ws-box" value={why} placeholder={dir === 'in' ? t.whyIn : t.whyOut} autoComplete="off" onChange={(event) => setWhy(event.target.value)} /></label>
      {dir === 'out' ? <label className="ws-till-tick"><input type="checkbox" checked={bank} onChange={(event) => { setBank(event.target.checked); if (event.target.checked && !why.trim()) setWhy(t.toBank) }} /><span>{t.toBank}</span></label> : null}
      <Keys value={typed} onValue={setTyped} unit={drawer.currency} />
      <Do type="submit" icon={<Check aria-hidden="true" />} label={t.keep} disabled={!amount || !why.trim()} />
    </form>)}</Pop>
}

const useRecountT = words(
  { same: 'Added up again from {n} entries: still right.', moved: 'Cash entries came in after it was closed: {sum}. By the book it should now have held {now}.' },
  { same: 'Đã cộng lại từ {n} khoản: vẫn khớp.', moved: 'Có khoản tiền mặt vào sổ sau khi kết ca: {sum}. Theo sổ, két đáng lẽ phải có {now}.' },
)
function Days({ but }: { but?: string }) {
  const t = useT(), closed = useAll('drawer').filter((one) => one.closed && one.id !== but).sort((a, z) => z.closed!.at - a.closed!.at).slice(0, 40)
  return closed.length ? <section className="ws-till-days"><h2>{t.days}</h2><ul>{closed.map((one) => <li key={one.id}><a href={to('till', 'drawer', one.id)}><b>{when(one.at)}</b><span>{one.till}</span><em data-tone={differs(one.closed!).how === 'none' ? undefined : 'warn'}>{gapWords(one.closed!, one.currency, t)}</em><strong>{exact(one.closed!.count, one.currency)}</strong><ChevronRight aria-hidden="true" /></a></li>)}</ul></section> : null
}

export function Day({ drawer }: { drawer?: Drawer }) {
  const box = useBox(), t = useT(), r = useRecountT(), house = useHouse(), me = useMe(); useAll('payment'); useAll('order'); useAll('drawer')
  if (!drawer) return <NotHere title={t.dayGone} back={['till']} backLabel={t.toSell} />
  const day = dayOf(box, drawer), sum = (n: number) => exact(n, drawer.currency), names = wayWords(house.lang), end = drawer.closed, who = (id: string) => called(box.one('person', id)), gap = end && differs(end), gave = day.ways.reduce((n, one) => n + one.back, 0)
  const mayCount = isOwner(me) || drawer.by === box.me
  if (!mayCount) return <div className="ws-sheet"><div className="ws-till-page"><a className="ws-quiet" href={to('till')}>{t.toSell}</a><h1>{drawer.till}</h1><p>{t.opened} {clock(drawer.at)} · {t.openedBy} {who(drawer.by)}</p></div></div>
  const again = recount(drawer, day.payments)
  const rows: [string, number][] = [[t.start, drawer.float], [t.cashSales, day.cashIn], [t.cashBack, -day.cashBack], ...drawer.moves.map((one): [string, number] => [one.why, one.dir === 'in' ? one.amount : -one.amount])]
  const facts = <>
    <section className="ws-till-facts"><h2>{t.took}</h2><dl>{day.ways.map((one) => <div key={one.way}><dt>{names[one.way]}</dt><dd>{sum(one.in)}</dd></div>)}{day.things ? <div><dt>{t.oldOnes}</dt><dd>{day.things < 0 ? '−' : ''}{sum(Math.abs(day.things))}</dd></div> : null}{gave ? <div><dt>{t.back_}</dt><dd>−{sum(gave)}</dd></div> : null}{day.rounding ? <div><dt>{t.rounding}</dt><dd>{day.rounding < 0 ? '−' : ''}{sum(Math.abs(day.rounding))}</dd></div> : null}{day.tax ? <div data-faint=""><dt>{t.tax}</dt><dd>{sum(day.tax)}</dd></div> : null}</dl>{day.ways.length || day.things ? null : <p className="ws-none">{t.noSales}</p>}</section>
    <section className="ws-till-facts"><h2 className="ws-till-safe"><Marked id="paySafe" icon={null} size={20} quiet />{t.inDrawer}</h2><dl>{rows.filter(([, n], at) => n || !at).map(([label, n], at) => <div key={at}><dt>{label}</dt><dd>{n < 0 ? '−' : ''}{sum(Math.abs(n))}</dd></div>)}<div data-all=""><dt>{t.shouldBe}</dt><dd>{sum(end ? end.expected : day.expected)}</dd></div>{end ? <div><dt>{t.counted}</dt><dd>{sum(end.count)}</dd></div> : null}</dl>{again ? <small data-tone={again.moved ? 'warn' : 'ok'} data-recount={again.moved}>{again.moved ? fill(r.moved, { sum: `${again.moved < 0 ? '−' : '+'}${sum(Math.abs(again.moved))}`, now: sum(again.expected) }) : fill(r.same, { n: String(again.many) })}</small> : null}</section>
  </>
  return (
    <div className="ws-sheet"><div className="ws-till-page">
      <a className="ws-quiet" data-up="" href={end ? to('till', 'drawer') : to('till')}><ArrowLeft aria-hidden="true" />{end ? t.drawer : t.toSell}</a>
      <header><h1>{drawer.till}</h1><p>{end ? `${when(drawer.at)} · ${t.openedBy} ${who(drawer.by)} · ${t.closedBy} ${who(end.by)}` : `${t.opened} ${clock(drawer.at)} · ${t.openedBy} ${who(drawer.by)}`}</p>
        <div>{end ? <><button type="button" className="ws-till-act" onClick={() => printSlip()}><Printer aria-hidden="true" /><span>{t.printDay}</span></button><RollButton slip={daySlip(house, drawer, day, house.lang, who)} /></> : <><Move drawer={drawer} dir="in" /><Move drawer={drawer} dir="out" /><DoLink icon={<Lock aria-hidden="true" />} label={t.count_} href={to('till', 'drawer', 'count')} /></>}</div></header>
      {end ? null : <Unsent drawer={drawer} />}
      {end ? null : <Tills />}
      <div className="ws-till-day" data-closed={end ? '' : undefined}>
        <section className="ws-till-sum"><p>{end ? t.counted : t.sold}</p><strong data-long={sum(end ? end.count : day.sold).length > 9 || undefined}>{sum(end ? end.count : day.sold)}</strong><small data-tone={gap && gap.how !== 'none' ? 'warn' : gap ? 'ok' : undefined}>{end ? gapWords(end, drawer.currency, t) : null}</small>{end?.why ? <small>{end.why}</small> : null}<a className="ws-quiet" href={to('till', 'sales', drawer.id)}><Receipt aria-hidden="true" />{count(day.sales.length, t.saleForms)}{end ? ` · ${sum(day.sold)}` : ''}</a></section>
        {facts}
        {end ? <SlipView of={daySlip(house, drawer, day, house.lang, who)} /> : null}
      </div>
      <Days but={drawer.id} />
    </div></div>
  )
}

export function Count({ drawer }: { drawer: Drawer }) {
  const save = useTillAction(), box = useBox(), t = useT(), house = useHouse(), { currency } = drawer, { toast } = useToast(), [notes, setNotes] = useState<Record<string, number>>({}), [typed, setTyped] = useState<string>(), [why, setWhy] = useState(''), kept = useKept()
  useAll('payment')
  const all = notesOf(currency), counted = typed === undefined ? countNotes(notes) : cents(typed, currency), some = typed === undefined ? Object.values(notes).some((n) => n > 0) : isWrittenNumber(typed.trim()) && (counted > 0 || readNumber(typed) === 0), expected = expectedIn(box, drawer), end = { count: counted, expected }, gap = differs(end), sum = (n: number) => exact(n, currency), waits = kept.some((one) => one.by === box.me && !one.why)
  const set = (value: number, n: number) => { setTyped(undefined); setNotes({ ...notes, [value]: Math.max(0, Math.min(99_999, Math.trunc(n) || 0)) }) }
  const close = (event: FormEvent) => { event.preventDefault(); if (!some || waits || (gap.how !== 'none' && !why.trim())) return; const someNotes = Object.fromEntries(Object.entries(notes).filter(([, n]) => n > 0)); void save(draft => closeDrawer(draft, drawer.id, { count: counted, ...(typed === undefined ? { notes: someNotes } : {}), why }), stop => { if (stop) toast({ type: 'error', title: stopSays(stop, house.lang) }); else go('till', 'drawer', drawer.id) }, 'online') }
  const heap = (label: string, note: boolean) => { const own = all.filter((one) => one.note === note); return own.length ? <section><h2>{label}</h2><ul>{own.map(({ cents: value }) => { const n = notes[value] ?? 0, name = sum(value).replace(/[.,]00(?=\D*$)/, ''); return <li key={value}><b>{name}</b><div className="ws-till-step" role="group" aria-label={name}><button type="button" aria-label={t.less1} disabled={!n} onClick={() => set(value, n - 1)}><Minus aria-hidden="true" /></button><input inputMode="numeric" aria-label={`${t.count} ${name}`} value={n || ''} placeholder="0" onFocus={(event) => event.target.select()} onChange={(event) => set(value, Number(event.target.value))} /><button type="button" aria-label={t.more1} onClick={() => set(value, n + 1)}><Plus aria-hidden="true" /></button></div><span>{n ? sum(value * n) : ''}</span></li> })}</ul></section> : null }
  return (
    <form className="ws-till-back" data-count="" onSubmit={close}>
      <section>
        <a className="ws-quiet" data-up="" href={to('till', 'drawer')}><ArrowLeft aria-hidden="true" />{t.drawer}</a>
        <h1>{t.countTitle}</h1>
        <div>{heap(t.notes, true)}{heap(t.coins, false)}</div>
      </section>
      <aside>
        <p className="ws-till-safe"><Marked id="paySafe" icon={null} size={24} quiet />{t.counted}</p>
        <strong data-long={sum(counted).length > 9 || undefined}>{sum(counted)}</strong>
        {some ? <small data-tone={gap.how === 'none' ? 'ok' : 'warn'} role="status">{gapWords(end, currency, t)} {t.shouldBe}: {sum(expected)}</small> : null}
        <label className="ws-till-in"><span>{t.orSum}</span><input className="ws-box" inputMode="decimal" autoComplete="off" value={typed ?? ''} placeholder={major(0, currency)} onChange={(event) => setTyped(event.target.value || undefined)} /></label>
        {some && (gap.how !== 'none' || !isOwner(box.one('person', box.me))) ? <label className="ws-till-in"><span>{t.whyDiff}</span><input className="ws-box" value={why} autoComplete="off" onChange={(event) => setWhy(event.target.value)} /></label> : null}
        <Do type="submit" icon={<Lock aria-hidden="true" />} label={t.close} disabled={!some || waits || (gap.how !== 'none' && !why.trim())} />
        <small>{waits ? t.mustSend : t.closeWhy}</small>
      </aside>
    </form>
  )
}
