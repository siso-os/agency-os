// origin: siso build. The other pages of the partners: words that are ready to send, the page where anybody can ask to join, the list of the month, the terms.
import { useState, type ReactNode } from 'react'
import { Check, ClipboardCopy, Plus } from 'lucide-react'
import { Switch } from '@siso-blocks/bos/desk'
import { Button, DateField, Dialog, DialogContent, DialogHeader, DialogTitle, Field, Input, SearchSelect, SegmentedControl, Textarea, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Rank } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Bust } from '../base/bust.tsx'
import type { KitPiece, PartnerTerms } from '../base/model.ts'
import { routeHref } from '../came/route.ts'
import { shortDay, typedCents } from '../debts/say.ts'
import { isOwner } from '../base/line.ts'
import { formatShare } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { exact, typedSum } from '../till/said.ts'
import { Shown } from '../trade/look.tsx'
import { joinOf, joinSheet } from '../trade/sheet.ts'
import { addKitPiece, setPartnerTerms } from './acts.ts'
import { boardOf, levelsOf, partnersOf } from './engine.ts'
import { fillKitBody, isKitExpired, kitFor } from './links.ts'
import { monthSays, Shield } from './parts.tsx'
import { useCopied } from './use-copied.ts'
import { fill, useT } from './words.ts'

const MOMENTS: KitPiece['moment'][] = ['before', 'at', 'after', 'price']
export function Shelf({ adding, onAdded }: { adding: boolean; onAdded: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [moment, setMoment] = useState<KitPiece['moment']>('before'), [copied, copy] = useCopied(), [said, setSaid] = useState({ title: '', body: '', until: '' }); useAll('kit'); useAll('buyer'); useAll('route')
  const active = partnersOf(box).filter((one) => one.state === 'active' && one.partner.code), [who, setWho] = useState(active[0]?.id ?? ''), one = active.find((each) => each.id === who), route = one?.routes.find((each) => each.id === one.partner.route) ?? one?.routes[0]
  const names = { before: t.mBefore, at: t.mAt, after: t.mAfter, price: t.mPrice }, pieces = kitFor(box, moment, dayKey(Date.now()), true), words = (piece: KitPiece) => fillKitBody(piece, { link: route ? `${location.origin}${routeHref(route.code)}` : location.origin, code: one?.partner.code ?? '', disclosure: t.disclosure })
  const add = () => { if (!said.title.trim() || !said.body.trim()) return; addKitPiece(box, { title: said.title.trim(), moment, kind: 'text', body: said.body.trim(), ...(said.until ? { until: said.until } : {}) }); setSaid({ title: '', body: '', until: '' }); toast({ type: 'success', title: t.saved }); onAdded() }
  return (
    <div className="ws-pr-shelf">
      <p className="ws-pr-soft">{t.shelfLine}</p>
      <div className="ws-pr-tools"><SegmentedControl label={t.when} value={moment} onValueChange={(next) => setMoment(next as KitPiece['moment'])} options={MOMENTS.map((id) => ({ value: id, label: names[id] }))} />{active.length ? <SearchSelect label={t.shelfFor} options={active.map((each) => ({ value: each.id, label: each.name, hint: each.partner.code! }))} value={who} onValueChange={(next) => setWho(next || who)} /> : null}</div>
      {pieces.length ? <ul className="ws-pr-pieces">{pieces.map((piece) => { const old = isKitExpired(piece); return <li key={piece.id} data-old={old || undefined}>
        <div><h2>{piece.title}</h2>{piece.until ? <span>{old ? t.expired : fill(t.validUntil, { day: shortDay(piece.until) })}</span> : null}</div>
        <blockquote>{words(piece)}</blockquote>
        <Button type="button" variant="outline" disabled={old} onClick={() => { copy(piece.id, words(piece)); toast({ type: 'success', title: t.copied }) }}>{copied === piece.id ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{t.copyLine}</Button>
      </li> })}</ul> : <p className="ws-pr-soft">{t.pieceNone}</p>}
      <Dialog open={adding} onOpenChange={(next) => { if (!next) onAdded() }}><DialogContent><DialogHeader><DialogTitle>{t.addPiece}</DialogTitle></DialogHeader><form className="ws-pr-form" onSubmit={(event) => { event.preventDefault(); add() }}>
        <SearchSelect label={t.when} options={MOMENTS.map((id) => ({ value: id, label: names[id] }))} value={moment} onValueChange={(next) => { if (next) setMoment(next as KitPiece['moment']) }} />
        <Field label={t.pieceTitle}>{(part) => <Input {...part} value={said.title} onChange={(event) => setSaid({ ...said, title: event.target.value })} required />}</Field>
        <Field label={t.pieceBody} help={fill(t.pieceHelp, { link: '{link}', code: '{code}' })}>{(part) => <Textarea {...part} rows={4} value={said.body} onChange={(event) => setSaid({ ...said, body: event.target.value })} required />}</Field>
        <DateField label={t.pieceUntil} value={said.until ? new Date(`${said.until}T12:00`) : undefined} onChange={(day) => setSaid({ ...said, until: day ? toDateKey(day) : '' })} />
        <Button type="submit">{t.add}</Button>
      </form></DialogContent></Dialog>
    </div>
  )
}

const JOIN = '/t/join'
export const joinLink = () => `${location.origin}${JOIN}`
export function JoinPage() {
  const box = useBox(), house = useHouse(), t = useT(), owner = isOwner(useMe()), { toast } = useToast(), terms = house.partners ?? { bps: 500 }, open = !!terms.apply?.open, page = joinOf({ ...house, partners: { ...terms, apply: { ...terms.apply, open: true } } })!, [order, setOrder] = useState(typedSum(terms.apply?.avgOrder ?? 0, house.currency)), [note, setNote] = useState(terms.apply?.note ?? '')
  const set = (part: NonNullable<PartnerTerms['apply']>) => box.patch('house', 'house', { partners: { ...terms, apply: { ...terms.apply, ...part } } })
  return (
    <div className="ws-pr-join">
      <div>
        <h2>{open ? t.joinOpen : t.joinShut}</h2><p className="ws-pr-soft">{t.joinWhy}</p>
        {open ? <p className="ws-pr-address">{joinLink().replace(/^https?:\/\//, '')}</p> : null}
        <label className="ws-pr-switch"><span>{t.joinSwitch}</span><Switch label={t.joinSwitch} disabled={!owner} checked={open} onCheckedChange={(next) => set({ open: next || undefined })} /></label>
        <form className="ws-pr-form" onSubmit={(event) => { event.preventDefault(); const cents = typedCents(order, house.currency); set({ avgOrder: cents || undefined, note: note.trim() || undefined }); toast({ type: 'success', title: t.saved }) }}>
          <Field label={t.joinOrder}>{(part) => <Input {...part} disabled={!owner} inputMode="decimal" value={order} onChange={(event) => setOrder(event.target.value)} />}</Field>
          <Field label={t.joinNote}>{(part) => <Textarea {...part} rows={3} disabled={!owner} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
          {owner ? <Button type="submit" variant="outline">{t.save}</Button> : null}
        </form>
      </div>
      <Shown title={t.joinSee} html={joinSheet({ house, href: (at) => `#${at}` }, page).html} className="ws-pr-window" />
    </div>
  )
}

export function MonthList() {
  const box = useBox(), house = useHouse(), t = useT(), owner = isOwner(useMe()), month = dayKey(Date.now()).slice(0, 7), board = boardOf(box, month); useAll('buyer'); useAll('order'); useAll('payment')
  const turn = (on: boolean) => box.patch('house', 'house', { partners: { ...(house.partners ?? { bps: 500 }), board: on || undefined } })
  return (
    <div className="ws-pr-narrow">
      <h2>{fill(t.listTitle, { month: monthSays(month) })}</h2>
      {board.on ? board.entries.length ? <ol className="ws-pr-board">{board.entries.map((one) => <li key={one.partner}><Rank place={one.place} size={44} /><Bust name={box.one('row', one.partner)?.values.name?.toString() ?? one.label} size={44} /><b>{one.label}</b><strong>{one.customers}</strong></li>)}</ol> : <p className="ws-pr-soft">{t.listEmpty}</p> : null}
      <label className="ws-pr-switch"><span>{t.listOn}<small>{board.on ? t.listNote : t.listOff}</small></span><Switch label={t.listOn} disabled={!owner} checked={board.on} onCheckedChange={turn} /></label>
    </div>
  )
}

export function Terms() {
  const box = useBox(), house = useHouse(), t = useT(), owner = isOwner(useMe()), { toast } = useToast(), had = house.partners ?? { bps: 500 }, levels = levelsOf(box), v = (cents: number) => exact(cents, house.currency)
  const [said, setSaid] = useState({ bps: String(had.bps / 100), hold: String(had.holdDays ?? 0), day: String(had.payDay ?? 5), min: typedSum(had.minPay ?? 0, house.currency), lead: String(had.holdLeadDays ?? 60), off: String((had.codeOffBps ?? 0) / 100) }), [tax, setTax] = useState(!!had.needTax)
  const whole = (words: string, least: number, most: number, or: number) => { const n = Math.round(Number(words.replace(',', '.'))); return Number.isFinite(n) && words.trim() ? Math.max(least, Math.min(most, n)) : or }, part = (words: string, most: number, or: number) => { const n = Math.round(Number(words.replace(',', '.')) * 100); return Number.isFinite(n) && words.trim() ? Math.max(0, Math.min(most, n)) : or }
  const save = () => {
    const { needTax: _t, before: _b, ...keep } = had
    setPartnerTerms(box, { ...keep, bps: part(said.bps, 10_000, had.bps), holdDays: whole(said.hold, 0, 365, had.holdDays ?? 0), payDay: whole(said.day, 1, 28, had.payDay ?? 5), minPay: typedCents(said.min, house.currency) || 0, holdLeadDays: whole(said.lead, 1, 730, 60), codeOffBps: part(said.off, 5_000, 0), ...(tax ? { needTax: true as const } : {}) })
    toast({ type: 'success', title: t.saved })
  }
  const line = (key: keyof typeof said, label: string, unit: ReactNode) => <label key={key}><span>{label}</span><Input disabled={!owner} inputMode="decimal" value={said[key]} onChange={(event) => setSaid({ ...said, [key]: event.target.value })} /><span>{unit}</span></label>
  return (
    <div className="ws-pr-narrow">
      <p className="ws-pr-soft">{t.termsLine}</p>
      {levels.length ? <section className="ws-pr-part"><h2>{t.levels}</h2><ul className="ws-pr-levels">{levels.map((one) => { const need = one.need, list = need ? [need.customers !== undefined && fill(t.nCustomers, { n: need.customers }), need.sold !== undefined && fill(t.nSold, { sum: v(need.sold) }), need.months !== undefined && fill(t.nMonths, { n: need.months }), need.course && t.nCourse].filter(Boolean).join(', ') : ''; return <li key={one.id}><Shield levels={levels} level={one} size={56} /><span className="ws-pr-two"><b>{one.name}</b><span>{list ? fill(t.levelNeed, { list }) : t.levelFirst}</span></span><strong>{formatShare(one.bps / 100)}</strong></li> })}</ul></section> : null}
      <form className="ws-pr-terms" onSubmit={(event) => { event.preventDefault(); save() }}>
        {line('bps', t.rateLabel, t.uPercent)}{line('day', t.payDayLabel, t.uDayOf)}{line('hold', t.holdLabel, t.uDays)}{line('min', t.minPayLabel, house.currency)}{line('lead', t.holdLeadLabel, t.uDays)}{line('off', t.codeOffLabel, t.uPercent)}
        {(box.pack?.taxLookup || had.needTax) && <label className="ws-pr-switch"><span>{t.needTaxLabel}</span><Switch label={t.needTaxLabel} disabled={!owner} checked={tax} onCheckedChange={setTax} /></label>}
        {owner ? <Button type="submit">{t.save}</Button> : null}
      </form>
      <p className="ws-pr-soft">{t.termsNote}</p>
    </div>
  )
}
