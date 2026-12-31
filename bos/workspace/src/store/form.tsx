// origin: a partner's screen, taken over as code and set on the box.
// A slip being written, in a drawer: why goods go out, a count, or a load for another store. One search over the stock, the phone's camera or a hand
// scanner, and a line for each product with its number. Taken again it gets one more, so a pile is counted by scanning it. A count shows what should be
// there only once a number is typed: whoever counts writes down what they see. A draft leaves the stock alone.
import { useRef, useState } from 'react'
import { Check, Truck, X } from 'lucide-react'
import { Button, Field, Input, SearchSelect, SegmentedControl, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, ScanMany, SearchPick, best, scanSound, useScanAnywhere, type PickAnswer } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { whatIs } from '../base/code.ts'
import { useNotOne } from '../base/code-words.ts'
import { readNumber } from '../base/number.ts'
import type { Store, StoreLine, StoreSlip } from '../base/model.ts'
import { plainCodeOf } from '../goods/table.tsx'
import { round3 } from '../stock/lots.ts'
import { Picture } from '../base/picture.tsx'
import { Two, many, signed, wrongSays } from './bits.tsx'
import type { Lying } from './lying.ts'
import { doSlip, handIn, hereIn, isWrong, offIn, writeSlip, type Draft } from './slips.ts'
import { mainOf, openStores } from './stores.ts'
import { CountSheet } from '../stock/count-sheet.tsx'
import { applyCounts } from '../stock/count-sheet.ts'
import { CountReview } from '../stock/count-review.tsx'
import { useLineFocus, useSellers, type Stock } from './use.ts'
import { fill, useT, type Said } from './words.ts'

interface Typed { row: string; words: string; n: string; /** What should have been there when the number was typed. */ was?: number }
const read = (typed: string) => { const n = typed.trim() ? readNumber(typed) : NaN; return Number.isFinite(n) && n >= 0 ? round3(n) : NaN }
const codesOf = (one: Lying) => one.code.split(/[,;\n]/).map((code) => code.trim()).filter(Boolean)

function Lines({ stock, what, store, lines, setLines, saveCount, t }: { saveCount: (lines: Typed[]) => void; stock: Stock; what: StoreSlip['do']; store: string; lines: Typed[]; setLines: (change: (all: Typed[]) => Typed[]) => void; t: Said }) {
  const box = useBox(), { toast } = useToast(), search = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null), at = useLineFocus(list), counts = what === 'count', notOne = useNotOne(), coded = stock.all.map((one) => ({ id: one.id, name: one.name, codes: codesOf(one) })), here = (id: string) => hereIn(box, id, store, what === 'carry')
  const take = (id: string, words: string, n: string) => setLines((all) => (all.some((one) => one.row === id) ? all.map((one) => (one.row === id ? { ...one, n: formatNumber((Number.isFinite(read(one.n)) ? read(one.n) : 0) + 1), ...(counts ? { was: one.was ?? here(id) } : {}) } : one)) : [...all, { row: id, words, n, ...(counts ? { was: here(id) } : {}) }]))
  const hear = (code: string) => { const heard = whatIs(coded, code, box.all('batch')); if (!('one' in heard)) throw new Error(notOne(heard, code)); take(heard.one.id, heard.one.name, '1'); return heard.one.name }
  useScanAnywhere((code) => { try { hear(code); scanSound(true) } catch (error) { scanSound(false); toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) } })
  const find = (words: string): PickAnswer[] => best(words, stock.all, (one) => ({ label: one.name, codes: codesOf(one), more: [one.brand] })).slice(0, 20).map((one) => {
    const n = here(one.id), src = one.thing.pictures[0]
    return { value: one.id, label: one.name, hint: [plainCodeOf(one), one.brand].filter(Boolean).join(' · '), codes: codesOf(one), ...(src ? { image: <Picture src={src} className="so-pic" /> } : {}), ...(n === undefined || one.level === undefined ? {} : { meta: n < 0 ? t.ahead : fill(t.hasN, { n: formatNumber(n) }) }), disabled: counts ? (n ?? 0) < 0 : (n ?? 0) <= 0 }
  })
  const pick = (one: PickAnswer) => { at(one.value); take(one.value, one.label, counts ? '' : '1') }
  return (
    <div className="so-goods">
      <div className="so-find"><SearchPick label={t.addGoods} hideLabel placeholder={t.addGoods} find={find} onPick={pick} none={() => t.noGoods} inputRef={search} /><ScanMany onScan={hear} /></div>
      {lines.length ? <ul ref={list} className="so-lines" aria-label={t.lines}>
        {[...lines].reverse().map((line) => { // the last one taken on top, where the eye is
          const has = here(line.row), n = read(line.n), code = stock.byId.get(line.row), diff = counts && Number.isFinite(n) ? round3(n - (has ?? 0)) : undefined
          return (
            <li key={line.row} data-line={line.row}>
              <Two picture={code?.thing.pictures[0] ?? ''} top={line.words} under={<>{code ? plainCodeOf(code) : ''}{diff !== undefined ? <> · {fill(t.should, { n: formatNumber(has ?? 0) })}{diff ? <>{' '}<b className="text-warn">· {signed(diff)}</b></> : null}</> : !counts && has !== undefined ? <> · <span className={Number.isFinite(n) && n > has ? 'text-crit' : undefined}>{fill(t.hasN, { n: formatNumber(has) })}</span></> : null}</>} />
              <Input aria-label={fill(t.howMany, { n: line.words })} placeholder={counts ? t.counts : undefined} value={line.n} inputMode="decimal" autoComplete="off"
                onChange={(event) => { const typed = event.target.value.replace(/[^\d.,]/g, ''); setLines((all) => all.map((one) => (one.row === line.row ? { ...one, n: typed, ...(counts ? { was: one.was ?? here(line.row) } : {}) } : one))) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); search.current?.focus() } }} />
              <Button variant="ghost" size="icon" aria-label={fill(t.remove, { n: line.words })} onClick={() => setLines((all) => all.filter((one) => one.row !== line.row))}><X aria-hidden="true" /></Button>
            </li>
          )
        })}
      </ul> : <p className="so-none">{t.scanHint}</p>}
      {counts ? <CountSheet key={store} all={stock.all.flatMap(one => one.level === undefined ? [] : [{ id: one.id, name: one.name, codes: codesOf(one) }])} lines={lines}
        onLines={hits => saveCount(applyCounts(lines, hits, ({ id, name, n }, previous) => ({ row: id, words: name, n: formatNumber(n), was: previous?.was ?? here(id) })))} /> : null}
    </div>
  )
}
function Which({ label, stores, value, onChange }: { label: string; stores: Store[]; value: string; onChange: (id: string) => void }) {
  // The main store may stand under an empty name, which a choice cannot hold.
  return stores.length > 1 ? <div className="so-which"><span>{label}</span><SegmentedControl label={label} value={`s ${value}`} onValueChange={(next) => onChange(next.slice(2))} options={stores.map((one) => ({ value: `s ${one.id}`, label: one.name }))} /></div> : null
}

export function SlipForm({ what, stock, had, onDone }: { what: StoreSlip['do']; stock: Stock; /** A draft that is taken up again. */ had?: StoreSlip; onDone: (slip: StoreSlip) => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), sellers = useSellers(), stores = openStores(stock.stores), first = mainOf(stock.stores).id
  const [why, setWhy] = useState<NonNullable<StoreSlip['why']>>(had?.why ?? 'back'), [who, setWho] = useState(had?.who ?? ''), [store, setStore] = useState(had?.store ?? first), [to, setTo] = useState(had?.to ?? stores.find((one) => one.id !== first)?.id ?? ''), [note, setNote] = useState(had?.note ?? ''), [wrong, setWrong] = useState('')
  const [lines, setLines] = useState<Typed[]>(() => (had?.lines ?? []).map((one) => ({ row: one.row, words: one.words, n: one.uncounted ? '' : formatNumber(one.n), ...(one.was === undefined ? {} : { was: one.was }) }))), change = (run: (all: Typed[]) => Typed[]) => { setWrong(''); setLines(run) }
  const [checked, setChecked] = useState('')
  const asLine = (one: Typed): StoreLine => ({ row: one.row, words: one.words, ...(what === 'count' && !one.n.trim() ? { n: 0, uncounted: true } : { n: read(one.n) }), ...(one.was === undefined ? {} : { was: one.was }) })
  const read_ = lines.map(asLine), pieces = round3(read_.reduce((n, one) => n + (one.n || 0), 0)), told = read_.length > 0 && read_.every((one) => !one.uncounted && Number.isFinite(one.n))
  const draft: Draft = { do: what, store, lines: read_, ...(what === 'out' ? { why, ...(why === 'back' ? { who } : {}) } : {}), ...(what === 'carry' ? { to } : {}), note }
  const current = what === 'count' ? read_.map(line => {
    const was = hereIn(box, line.row, store) ?? 0
    return line.was !== undefined && was !== line.was ? { ...line, draftWas: line.was, was } : line
  }) : read_
  const moved = current.filter(line => line.draftWas !== undefined), signature = JSON.stringify([store, moved])
  const keep = (next = lines) => {
    const values = next.map(asLine)
    const bad = values.length ? values.find((one) => !Number.isFinite(one.n)) : null; if (bad !== undefined) { setWrong(wrongSays(t, bad ? { why: 'number', line: bad } : { why: 'empty' })); return }
    const slip = writeSlip(box, { ...draft, lines: values }, had?.id); toast({ type: 'success', title: fill(t.saidSaved, { n: slip.number }) }); onDone(slip)
  }
  const finish = () => { const out = doSlip(box, { ...draft, lines: current }, had?.id); if (isWrong(out)) { setWrong(wrongSays(t, out)); return } toast({ type: 'success', title: fill(what === 'carry' ? t.saidSent : t.saidDone, { n: out.slip.number }) }); onDone(out.slip) }
  // Only an owner puts the stock right. Anybody else who counted hands it in.
  const asks = what === 'count' && !stock.owner
  const hand = () => { const out = handIn(box, { ...draft, lines: current }, had?.id); if (isWrong(out)) { setWrong(wrongSays(t, out)); return } toast({ type: 'success', title: fill(t.saidHanded, { n: out.slip.number }) }); onDone(out.slip) }
  const changed = what === 'count' ? offIn({ lines: current.filter(one => Number.isFinite(one.n)) }).length : 0
  const says = what === 'count' ? (changed ? many(changed, asks ? t.handsIn : t.putsRight) : told ? fill(t.putsNone, { n: formatNumber(lines.length) }) : undefined) : pieces ? fill(what === 'carry' ? t.carries : t.takesOut, { n: formatNumber(pieces) }) : undefined
  return (
    <div className="so-form">
      {what === 'out' ? <SegmentedControl label={t.type} value={why} onValueChange={(next) => { setWhy(next as typeof why); setWrong('') }} options={[{ value: 'back', label: t.toSupplier }, { value: 'waste', label: t.waste }, { value: 'own', label: t.own }]} /> : null}
      {what === 'out' && why === 'back' ? <SearchSelect label={t.whichSupplier} placeholder={t.supplierHint} emptyMessage={t.supplierNone} value={who || null} onValueChange={(next) => { setWho(next ?? ''); setWrong('') }} options={[...new Set([...(had?.who ? [had.who] : []), ...sellers])].map((name) => ({ value: name, label: name }))} /> : null}
      <div className="so-whiches"><Which label={what === 'carry' ? t.from : t.store} stores={stores} value={store} onChange={(id) => { setStore(id); setWrong(''); setLines((all) => all.map((one) => ({ ...one, was: undefined }))) }} />{what === 'carry' ? <Which label={t.to} stores={stores} value={to} onChange={(id) => { setTo(id); setWrong('') }} /> : null}</div>
      <Lines stock={stock} what={what} store={store} lines={lines} setLines={change} saveCount={keep} t={t} />
      <CountReview lines={moved} checked={checked === signature} accept={() => setChecked(signature)} />
      <Field label={what === 'out' ? t.reason : t.note} optional>{(own) => <Input {...own} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <ActionFoot stick note={wrong ? <span className="text-crit" role="alert">{wrong}</span> : says}>
        <Button variant="outline" onClick={() => keep()}>{t.saveDraft}</Button>
        <Button disabled={what === 'count' && (read_.some(one => one.uncounted) || (moved.length > 0 && checked !== signature))} onClick={asks ? hand : finish}>{asks ? <><Check aria-hidden="true" />{t.handIn}</> : what === 'carry' ? <><Truck aria-hidden="true" />{t.send}</> : <><Check aria-hidden="true" />{t.finish}</>}</Button>
      </ActionFoot>
    </div>
  )
}
