// origin: siso build. On the page of a product: how long its warranty is, the care that comes back for it, and the pieces of it that are
// not sold as new, each with its own price.
import { useState } from 'react'
import { Pencil, Plus, Sparkles, X } from 'lucide-react'
import { Button, Field, Input, SearchSelect, SegmentedControl, Textarea, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, MoreMenu, Switch } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { newId, type Again, type OwnIs, type Row } from '../base/model.ts'
import { to } from '../base/words.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents, typedCount } from '../base/money-say.ts'
import { useMoney } from '../deliver/use.ts'
import { Picture } from '../base/picture.tsx'
import { whereabouts } from '../stock/goods.ts'
import { asNew, changeOwn, markOwn, OWN_IS, ownIn, type OwnOne } from '../stock/own.ts'
import { stockOf } from '../stock/stock.ts'
import { shelfWord } from '../stock/word.ts'
import { tidyAgain } from './care.ts'
import { Shots } from '../base/shots.tsx'
import { useShots } from '../base/use-shots.ts'
import { PickThing } from './parts.tsx'
import { everySays, ownSays, shelfSays, useT } from './say.ts'
import { monthsFor } from './sold.ts'
import '../deliver/deliver.css'
import './after.css'
import './on.css'

/** The one word that is said of it everywhere. */
export function OnShelf({ row }: { row: Row }) {
  const box = useBox(), { lang } = useHouse(), table = box.one('table', row.table); useAll('trip')
  if (!table || !stockOf(table)) return null
  const word = shelfWord(box, table, row); return !word || word.is === 'here' ? null : <span className="ws-aft-word" data-is={word.is}>{shelfSays(lang, word)}</span>
}
export function AfterGoods({ row, may, mayPrice }: { row: Row; may: boolean; mayPrice: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), [open, setOpen] = useState(false), again = row.after?.again ?? [], months = monthsFor(row), table = box.one('table', row.table)
  useAll('trip'); useAll('piece')
  return (
    <>
      {may || months || again.length ? <section className="sl-piece ws-aft-goods" aria-label={t.title}><header><h2>{t.title}</h2>{may ? <button type="button" onClick={() => setOpen(true)}>{t.change}</button> : null}</header>
        <ul>
          <li><span>{t.warranty}</span><b>{months || t.warrantyNone}</b></li>
          {again.map((one) => <li key={one.id}><span>{one.words}{one.good && box.one('row', one.good) ? <small>{rowName(box, one.good)}</small> : null}</span><b>{everySays(lang, one.months)}</b></li>)}
        </ul>
      </section> : null}
      {table && stockOf(table) ? <OwnPieces row={row} may={may} mayPrice={mayPrice} /> : null}
      <Drawer open={open} onClose={() => setOpen(false)} title={t.title} closeLabel={t.close}>{open ? <AfterForm row={row} onDone={() => setOpen(false)} /> : null}</Drawer>
    </>
  )
}
function AfterForm({ row, onDone }: { row: Row; onDone: () => void }) {
  const box = useBox(), t = useT(), [months, setMonths] = useState(String(monthsFor(row) || '')), [all, setAll] = useState<(Omit<Again, 'months'> & { months: string })[]>(() => (row.after?.again ?? []).map((one) => ({ ...one, months: String(one.months) }))), put = (id: string, part: Partial<(typeof all)[number]>) => setAll((was) => was.map((one) => (one.id === id ? { ...one, ...part } : one)))
  const wrong = (one: string) => !!one.trim() && !(Number.isInteger(typedCount(one)) && typedCount(one) >= 1 && typedCount(one) <= 120), bad = wrong(months) || all.some((one) => wrong(one.months) || !!one.words.trim() !== !!one.months.trim())
  const save = () => {
    if (bad) return
    const n = typedCount(months), again = tidyAgain(all.map((one) => ({ ...one, months: typedCount(one.months) }))), { months: _was, again: _had, ...rest } = row.after ?? {}, after = { ...rest, ...(n && !row.lots ? { months: n } : {}), ...(again.length ? { again } : {}) }
    box.patch('row', row.id, { after: Object.keys(after).length ? after : undefined, ...(row.lots ? { lots: n ? { ...row.lots, months: n } : (({ months: _months, ...lots }) => lots)(row.lots) } : {}), at: Date.now(), by: box.me }); onDone()
  }
  return (
    <form className="ws-dlv-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <Field label={t.warranty} {...(wrong(months) ? { error: '1–120' } : {})}>{(props) => <Input {...props} inputMode="numeric" value={months} placeholder={t.warrantyNone} onChange={(event) => setMonths(event.target.value)} />}</Field>
      <h3 className="ws-dlv-h">{t.again}</h3><p className="ws-dlv-soft">{t.againLine}</p>
      {all.map((one) => <fieldset key={one.id} className="ws-aft-again"><legend className="sr-only">{one.words || t.again}</legend>
        <div className="ws-dlv-pair"><Field label={t.againWords}>{(props) => <Input {...props} value={one.words} placeholder={t.againHint} onChange={(event) => put(one.id, { words: event.target.value })} />}</Field><Field label={t.againEvery} {...(wrong(one.months) ? { error: '1–120' } : {})}>{(props) => <Input {...props} inputMode="numeric" value={one.months} placeholder="6" onChange={(event) => put(one.id, { months: event.target.value })} />}</Field></div>
        <PickThing label={t.againGood} value={one.good ?? ''} onValueChange={(good) => put(one.id, { good: good || undefined } as Partial<(typeof all)[number]>)} only="sold" />
        <label className="ws-dlv-turn"><span>{t.againVisit}</span><Switch checked={!!one.visit} onCheckedChange={(visit) => put(one.id, { visit: visit ? true : undefined } as Partial<(typeof all)[number]>)} label={t.againVisit} /></label>
        <Button type="button" variant="ghost" size="sm" onClick={() => setAll((was) => was.filter((each) => each.id !== one.id))}><X aria-hidden="true" />{t.drop}</Button>
      </fieldset>)}
      <Button type="button" variant="outline" onClick={() => setAll((was) => [...was, { id: newId(), words: '', months: '' }])}><Plus aria-hidden="true" />{t.againAdd}</Button>
      <ActionFoot><Button type="submit" disabled={bad}>{t.save}</Button></ActionFoot>
    </form>
  )
}
function OwnPieces({ row, may, mayPrice }: { row: Row; may: boolean; mayPrice: boolean }) {
  const box = useBox(), t = useT(), all = ownIn(box, row), [open, setOpen] = useState<OwnOne | 'new'>(), said = useShots(all.flatMap((one) => one.own.photos?.slice(0, 1) ?? [])), { lang } = useHouse(), money = useMoney(), { toast } = useToast()
  if (!all.length && !may) return null
  return (
    <section className="sl-piece ws-aft-goods" aria-label={t.own}><header><h2>{t.own}</h2>{may ? <button type="button" onClick={() => setOpen('new')}>{t.ownNew}</button> : null}</header>
      {all.length ? <ul>{all.map((one) => { const shot = one.own.photos?.[0]; return <li key={one.piece.id} data-pic=""><Picture src={shot ? said[shot] ?? (shot.startsWith('kept:') ? undefined : shot) : undefined} />
        <a href={to('after', 'piece', one.piece.id)}><span>{ownSays(lang, one.own.is)} · {one.piece.code}</span><small>{[one.own.fault, one.free ? '' : t.ownKept].filter(Boolean).join(' · ')}</small></a>
        <b data-none={one.own.cents === undefined || undefined}>{one.own.cents === undefined ? t.noPrice : money(one.own.cents)}</b>
        {may ? <MoreMenu label={`${t.more}: ${one.piece.code}`} items={[{ id: 'change', label: t.change, icon: <Pencil aria-hidden="true" />, onSelect: () => setOpen(one) }, one.free && { id: 'new', label: t.ownIsNew, icon: <Sparkles aria-hidden="true" />, onSelect: () => { if (!asNew(box, one.piece.id)) toast({ type: 'error', title: t.gone }) } }]} /> : null}</li> })}</ul> : <p className="ws-dlv-soft">{t.ownLine}</p>}
      <Drawer open={!!open} onClose={() => setOpen(undefined)} title={open && open !== 'new' ? open.piece.code : t.ownNew} closeLabel={t.close}>{open ? <OwnForm key={open === 'new' ? 'new' : open.piece.id} row={row} one={open === 'new' ? undefined : open} mayPrice={mayPrice} onDone={() => setOpen(undefined)} /> : null}</Drawer>
    </section>
  )
}
function OwnForm({ row, one, mayPrice, onDone }: { row: Row; one?: OwnOne | undefined; mayPrice: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang, currency } = useHouse(), had = one?.own, [is, setIs] = useState<OwnIs>(had?.is ?? 'shown'), [fault, setFault] = useState(had?.fault ?? ''), [photos, setPhotos] = useState(had?.photos ?? []), [price, setPrice] = useState(typedOf(had?.cents, currency)), [months, setMonths] = useState(had?.months ? String(had.months) : ''), [code, setCode] = useState(''), [piece, setPiece] = useState(''), [no, setNo] = useState('')
  const here = one ? [] : whereabouts(box, row).filter((each) => each.here && !each.piece.own), cents = typedCents(price, currency), n = typedCount(months)
  const save = () => {
    const mark = { is, fault, photos, ...(cents === undefined ? {} : { cents }), ...(n ? { months: n } : {}) }
    if (one) { if (changeOwn(box, one.piece.id, { ...mark, cents, months: n || undefined } as Parameters<typeof changeOwn>[2])) onDone(); else setNo(t.gone); return }
    const made = markOwn(box, row.id, { ...mark, ...(piece ? { piece } : code.trim() ? { code: code.trim() } : {}) }); if ('ok' in made) setNo(made.why === 'twice' ? t.ownTwice : t.ownGone); else onDone()
  }
  return (
    <form className="ws-dlv-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <SegmentedControl label={t.state} value={is} onValueChange={(to) => setIs(to as OwnIs)} options={OWN_IS.map((value) => ({ value, label: ownSays(lang, value) }))} />
      <Field label={t.ownFault}>{(props) => <Textarea {...props} rows={2} value={fault} placeholder={t.ownFaultHint} onChange={(event) => setFault(event.target.value)} />}</Field>
      <Shots shots={photos} onChange={setPhotos} label={t.photos} />
      {mayPrice ? <div className="ws-dlv-pair"><MoneyBox label={t.ownPrice} value={price} onValueChange={setPrice} currency={currency} /><Field label={t.ownMonths}>{(props) => <Input {...props} inputMode="numeric" value={months} placeholder={String(monthsFor(row) || t.warrantyNone)} onChange={(event) => setMonths(event.target.value)} />}</Field></div> : null}
      {one ? null : here.length ? <SearchSelect label={t.ownWhich} placeholder={t.ownAny} emptyMessage={t.none} value={piece || null} onValueChange={(id) => setPiece(id ?? '')} options={here.map((each) => ({ value: each.piece.id, label: each.piece.code }))} /> : null}
      {one || piece ? null : <Field label={t.ownCode}>{(props) => <Input {...props} value={code} placeholder={t.ownCodeHint} onChange={(event) => setCode(event.target.value)} />}</Field>}
      {no ? <p className="text-crit" role="alert">{no}</p> : cents === undefined && mayPrice ? <p className="ws-dlv-soft">{t.ownNoPrice}</p> : null}
      <ActionFoot><Button type="submit">{t.save}</Button></ActionFoot>
    </form>
  )
}
