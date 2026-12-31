// origin: a partner's screen, taken over as code and set on the box. Old addresses that go on working: where each leads, how often somebody still comes by it, one more, and many at once.
import { useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, FileUp, Trash2 } from 'lucide-react'
import { ActionFoot, best, DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, Field, Input, SearchInput, StateNotice, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { newId, type Moved } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { numbered } from '../till/said.ts'
import { dayKey } from '../fields/values.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import { lead } from './mend.ts'
import { lastUse, pathOf, readList, usesOf, wrongMoved, type MovedStop } from './moved.ts'
import { BASE, pageAt } from './pages.ts'
import { movedStop, useT } from './say.ts'
import { readAddresses, useAnswers, type Shop } from './use-found.ts'
import { PickPage } from './words.tsx'

const inBase = (path: string) => `${BASE}/${path}`
/** What a page is called where an address of ours is meant, else the address itself. */
const callsIt = (shop: Shop, to: string) => (shop.stand && to.startsWith(BASE) ? shop.pages.find((one) => one.id === pageAt(shop.pages, to, shop.stand!.langs))?.name : undefined) ?? to
export function Olds({ shop, today, may }: { shop: Shop; today: string; may: boolean }) {
  const t = useT(), all = useAll('moved'), [q, setQ] = useState(''), since = dayKey(Date.parse(`${today}T12:00:00`) - 27 * 86_400_000), many = all.reduce((n, one) => n + usesOf(one, since), 0)
  if (!all.length) return <Nothing under scene="all-done" title={t.noOlds} line={t.noOldsLine}>{may ? <Button onClick={() => go('found', 'old', 'new')}>{t.add}</Button> : null}</Nothing>
  const some = [...all].sort((a, z) => usesOf(z, since) - usesOf(a, since) || z.at - a.at), rows = q.trim() ? best(q.trim(), some, (one) => ({ label: one.from, more: [one.to, callsIt(shop, one.to)] })) : some
  const columns: DeskColumn<Moved>[] = [
    { id: 'from', header: t.old, sortable: true, value: (one) => one.from, cell: (one) => <span className="ws-fd-two"><b>{one.from}</b><small><ArrowRight aria-hidden="true" />{callsIt(shop, one.to)}</small></span> },
    { id: 'used', header: t.used, sortable: true, numeric: true, phone: 'end', value: (one) => usesOf(one, since), cell: (one) => <b className="ws-fd-at">{numbered(usesOf(one, since))}</b> },
    { id: 'last', header: t.last, sortable: true, priority: 2, value: (one) => lastUse(one) ?? '', cell: (one) => { const last = lastUse(one); return <span className="text-muted-foreground">{last ? day(last) : t.neverUsed}</span> } },
  ]
  return (
    <div className="ws-fd-part">
      <Top figure={numbered(many)} says={t.came} />
      {all.length > 8 ? <div className="dk-tools" role="group" aria-label={t.olds}><SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} /></div> : null}
      {rows.length ? <DataTable<Moved> label={t.olds} columns={columns} rows={rows} rowKey={(one) => one.id} columnFilters={false} state="ready" onOpen={(one) => go('found', 'old', one.id)} /> : <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" onClick={() => setQ('')}>{t.clear}</Button>} />}
    </div>
  )
}
function Leads({ shop, value, onChange, stop }: { shop: Shop; value: string; onChange: (to: string) => void; stop: MovedStop | undefined }) {
  const t = useT(), { lang } = useHouse(), page = shop.stand && value ? pageAt(shop.pages, value, shop.stand.langs) ?? '' : '', wrong = stop && stop !== 'from' && stop !== 'twice' && stop !== 'answers' ? { error: movedStop(lang === 'vi', stop) } : {}
  return <Field label={t.leads} {...wrong}>{() => <PickPage shop={shop} value={page} empty={t.pick} onChange={(id) => { const one = shop.pages.find((each) => each.id === id); if (one) onChange(inBase(one.path)) }} />}</Field>
}
export function AddOld({ shop, onDone }: { shop: Shop; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), answers = useAnswers(), [from, setFrom] = useState(''), [to, setTo] = useState(''), [stop, setStop] = useState<MovedStop>()
  const add = (event: FormEvent) => { event.preventDefault(); const old = pathOf(from) ?? from, wrong = wrongMoved({ from: old, to }, box.all('moved'), answers); if (wrong) return setStop(wrong); lead(box, { from: old, to }); toast({ type: 'success', title: t.added, action: { label: t.undo, onClick: () => { box.undo() } } }); onDone() }
  return (
    <form className="ws-fd-form" onSubmit={add}>
      <Field label={t.addOld} {...(stop === 'from' || stop === 'twice' || stop === 'answers' ? { error: movedStop(lang === 'vi', stop) } : {})}>{(part) => <Input {...part} value={from} autoFocus autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder={t.addOldHint} onChange={(event) => { setFrom(event.target.value); setStop(undefined) }} />}</Field>
      <Leads shop={shop} value={to} stop={stop} onChange={(next) => { setTo(next); setStop(undefined) }} />
      <ActionFoot stick><Button type="submit">{t.add}</Button></ActionFoot>
    </form>
  )
}
export function OldOne({ one, shop, may, onDone }: { one: Moved; shop: Shop; may: boolean; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), answers = useAnswers(), [stop, setStop] = useState<MovedStop>(), undo = { label: t.undo, onClick: () => { box.undo() } }, last = lastUse(one)
  const set = (to: string) => { const wrong = wrongMoved({ from: one.from, to }, box.all('moved').filter((each) => each.id !== one.id), answers); setStop(wrong); if (!wrong && to !== one.to) { box.patch('moved', one.id, { to }); toast({ type: 'success', title: t.changed, action: undo }) } }
  return (
    <div className="ws-fd-form">
      {may ? <Leads shop={shop} value={one.to} stop={stop} onChange={set} /> : <p>{callsIt(shop, one.to)}</p>}
      <dl className="ws-fd-facts"><div><dt>{t.used}</dt><dd>{numbered(usesOf(one))}</dd></div><div><dt>{t.last}</dt><dd>{last ? day(last) : t.neverUsed}</dd></div></dl>
      {may ? <p><button type="button" className="ws-quiet" onClick={() => { onDone(); box.drop('moved', one.id); toast({ type: 'success', title: t.removedOld, action: undo }) }}><Trash2 aria-hidden="true" />{t.remove}</button></p> : null}
    </div>
  )
}
export function ListOld({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), answers = useAnswers(), [text, setText] = useState(''), all = useAll('moved'), lines = useMemo(() => (text.trim() ? readList(cellsOf(text), all, answers) : []), [text, all, answers]), good = lines.filter((one) => !one.stop), bad = lines.filter((one) => one.stop)
  const add = () => { box.together(() => { const now = Date.now(); for (const { from, to } of good) box.put('moved', { id: newId(), from, to, by: box.me, at: now }) }); toast({ type: 'success', title: fill(t.addedMany, { n: numbered(good.length) }), action: { label: t.undo, onClick: () => { box.undo() } } }); onDone() }
  return (
    <div className="ws-fd-form">
      <p className="ws-fd-soft">{t.listLine}</p>
      <Textarea aria-label={t.list} rows={6} value={text} placeholder={t.listHint} spellCheck={false} onChange={(event) => setText(event.target.value)} />
      <label className="ws-fd-file"><FileUp aria-hidden="true" /><span>{t.choose}</span><input type="file" className="sr-only" accept=".csv,.tsv,.txt,.xlsx" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void readAddresses(file).then(setText, () => toast({ type: 'error', title: t.broken })) }} /></label>
      {bad.length ? <section className="ws-fd-sect"><h2>{`${t.stays} ${numbered(bad.length)}`}</h2><ul className="ws-fd-looks">{bad.slice(0, 50).map((one, n) => <li key={n}><span className="ws-fd-two"><b>{one.from || '–'}</b><small>{movedStop(lang === 'vi', one.stop!)}</small></span></li>)}</ul></section> : null}
      <ActionFoot stick><Button disabled={!good.length} onClick={add}>{fill(t.bringList, { n: numbered(good.length) })}</Button></ActionFoot>
    </div>
  )
}
