// origin: a partner's screen, taken over as code and set on the box. A purchase written over the whole page: whose goods, the day and the number on their
// invoice on one line, the things, then the rarer money in a fold and a note. The foot says what it comes to, and keeps it as a draft or takes it straight
// into stock. The same form changes a draft.
import { useState } from 'react'
import { X } from 'lucide-react'
import { Button, ConfirmDialog, DateField, Field, Input, SearchSelect, Textarea, formatNumber, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Buy, BuyLine } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { useBoxT } from '../stock/box-say.ts'
import { pieces } from '../stock/boxes.ts'
import { dayAt } from '../fields/values.ts'
import { receive, today, writeBuy, wrongIn } from './acts.ts'
import { sellersOf } from './find.ts'
import { useJump } from './jump.ts'
import { Lines, comesTo, readLine, type Typed } from './lines.tsx'
import { typedOf } from '../base/money-box.tsx'
import { needsRate, noExtras, readExtras, typedExtras, useKnow, type Extras } from './extras.ts'
import { MoreMoney } from './more-money.tsx'
import { fill, sum, typedCount, useT } from './say.ts'
import { sumOf } from './sums.ts'
import type { May } from './use.ts'
import { useK } from './top-say.ts'
import { wrongWords } from './wrong.ts'

const date = (key: string) => (key ? new Date(dayAt(key)) : undefined)
export const typedLines = (buy: Buy | undefined): Typed[] => (buy?.lines ?? []).map((one) => ({ id: one.id, stock: one.stock, colour: one.colour, supplierCode: one.supplierCode, batch: one.batch, words: one.words, ...(one.by ? { by: one.by } : {}), count: formatNumber(one.by ? one.count / one.by : one.count), price: typedOf(one.price === undefined ? undefined : one.price * (one.by ?? 1), buy!.currency), percent: one.percent ? String(one.percent / 100) : '', off: typedOf(one.off, buy!.currency), codes: (one.codes ?? []).join('\n') }))

export function Form({ buy, may, onClose }: { buy?: Buy; may: May; onClose: () => void }) {
  const box = useBox(), t = useT(), k = useK(), b = useBoxT(), house = useHouse(), { toast } = useToast(), currency = buy?.currency ?? house.currency, own = currency === house.currency; useAll('row')
  const [top, setTop] = useState({ from: buy?.from ?? '', day: buy?.day ?? '', due: buy?.due ?? '', bill: buy?.bill ?? '', note: buy?.note ?? '' }), [extras, setExtras] = useState<Extras>(buy ? typedExtras(buy, house.lang) : noExtras)
  const [lines, setLines] = useState<Typed[]>(() => typedLines(buy)), [wrote, setWrote] = useState(false), [asks, setAsks] = useState(false), [wrong, setWrong] = useState('')
  const sellers = sellersOf(box), who = sellers.find((one) => one.id === top.from), change = (part: Partial<typeof top>) => { setTop((was) => ({ ...was, ...part })); setWrote(true) }
  const read = lines.map((one) => readLine(one, currency)), sound = lines.every((one) => typeof comesTo(one, currency) !== 'string'), know = useKnow(top.day || today(), lines), money = readExtras(extras, currency, know), total = sound ? sumOf({ lines: read.filter((one): one is BuyLine => !!one), off: money.off, extra: money.extra, vat: money.vat }).all : null, many = lines.reduce((n, one) => n + pieces(typedCount(one.count), one.by), 0)
  const jumps = useJump(), jump = may.money && total !== null ? jumps(box, box.me, { ...(buy ?? { id: '', number: '', by: box.me, at: 0, steps: [] }), who: '', day: top.day || today(), currency, state: 'in', lines: know.weigh(read as BuyLine[], money.tops, extras.kg), ...money }) : undefined
  const save = (into: boolean) => {
    const bad = lines.find((one) => comesTo(one, currency) === 'percent'), split = lines.find((one) => comesTo(one, currency) === 'split'), found = bad || split ? undefined : wrongIn({ lines: know.weigh(read as BuyLine[], money.tops, extras.kg), tops: money.tops }), blank = needsRate(extras, know), says = blank && may.money ? fill(k.needRate, { n: blank.words || k.plain, c: blank.money }) : bad ? fill(t.badPercent, { n: bad.words }) : split ? `${split.words}: ${fill(b.split, { k: formatNumber(split.by!) })}` : found ? wrongWords(t, found) : ''
    setWrong(says); if (says) return
    const said = { ...(top.from ? { from: top.from } : {}), who: who?.name ?? buy?.who ?? '', day: top.day || today(), due: top.due || undefined, bill: top.bill.trim() || undefined, note: top.note.trim() || undefined, lines: may.money ? know.weigh(read as BuyLine[], money.tops, extras.kg) : read as BuyLine[], ...(may.money ? money : {}) }
    // A draft is kept first and taken in after, so goods that cannot come in leave it as it was typed.
    const kept = buy ? (box.patch('buy', buy.id, said), box.one('buy', buy.id)!) : writeBuy(box, said), stops = into ? receive(box, kept.id) : undefined
    if (stops) { setWrong(wrongWords(t, stops)); if (!buy) go('buying', kept.id, 'edit'); toast({ type: 'error', title: wrongWords(t, stops) }); return }
    toast({ type: 'success', title: fill(into ? t.received : t.saved, { n: kept.number }) }); onClose()
  }
  return (
    <div className="ws-sheet ws-work"><div className="ws-buy-form">
      <Head reference={!!buy} title={buy ? fill(t.editing, { n: buy.number }) : t.new}><Button variant="ghost" size="icon" aria-label={t.back} title={t.back} onClick={() => (wrote && lines.length ? setAsks(true) : onClose())}><X aria-hidden="true" /></Button></Head>
      <div className="ws-buy-top">
        <div><SearchSelect label={t.supplier} placeholder={t.supplierHint} emptyMessage={t.supplierNone} value={top.from || null} onValueChange={(from) => change({ from: from ?? '' })} options={sellers.map((one) => ({ value: one.id, label: one.name }))} /></div>
        <DateField label={t.day} placeholder={t.blank} value={date(top.day)} onChange={(one) => change({ day: one ? toDateKey(one) : '' })} />
        <Field label={t.number}>{(props) => <Input {...props} translate="no" className="notranslate" value={top.bill} maxLength={100} onChange={(event) => change({ bill: event.target.value })} />}</Field>
      </div>
      <Lines lines={lines} setLines={(next) => { setLines(next); setWrote(true); setWrong('') }} money={may.money} currency={currency} own={own} />
      {may.money ? <MoreMoney value={extras} currency={currency} own={own} know={know} lines={lines} onChange={(part) => { setExtras((was) => ({ ...was, ...part })); setWrote(true) }}><DateField label={t.dueDay} value={date(top.due)} onChange={(one) => change({ due: one ? toDateKey(one) : '' })} /></MoreMoney> : null}
      <Field label={t.note} optional>{(props) => <Textarea {...props} value={top.note} maxLength={2000} rows={2} onChange={(event) => change({ note: event.target.value })} />}</Field>
      <ActionFoot stick label={may.money && lines.length ? t.grand : undefined} value={may.money && lines.length ? <span>{total === null ? '—' : sum(total, currency, own)}</span> : undefined} note={wrong ? <span className="text-crit" role="alert">{wrong}</span> : jump ? <span className="text-warn" role="status">{jump.says} {jump.check}</span> : lines.length ? fill(t.count, { n: formatNumber(lines.length), sl: formatNumber(many) }) : undefined}>
        <Button variant="outline" onClick={() => save(false)}>{t.saveDraft}</Button><Button onClick={() => save(true)}>{t.saveIn}</Button>
      </ActionFoot>
      <ConfirmDialog open={asks} onOpenChange={setAsks} variant="danger" title={t.leaveAsk} description={fill(t.leaveWhy, { n: lines.length })} confirmLabel={t.leave} onConfirm={() => { setAsks(false); onClose() }} />
    </div></div>
  )
}
