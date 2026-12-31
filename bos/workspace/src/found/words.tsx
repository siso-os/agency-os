// origin: a partner's screen, taken over as code and set on the box. The words people should find the shop by: where each stands, how that went, and when to look again.
import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, ExternalLink, FileUp, Trash2 } from 'lucide-react'
import { ActionFoot, best, DataTable, PickOne, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, DateBox, Field, formatNumber, Input, SearchInput, StateNotice, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { usePhone } from '../base/turn.ts'
import { newId, type Phrase } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { numbered } from '../till/said.ts'
import { dayKey } from '../fields/values.ts'
import { Line } from './line.tsx'
import { pageAt } from './pages.ts'
import { bareWords, isDue, lastOf, movedBy, sorted, stood, wrongWords, type Console, type PhraseStop } from './phrase.ts'
import { kindSays, phraseStop, useT } from './say.ts'
import { readStandings, type Shop } from './use-found.ts'

const placeSays = (at: number | null | undefined) => (at === undefined ? '' : at === null ? '–' : formatNumber(at))
function Moved({ by }: { by: number | undefined }) { return by ? <span className="ws-fd-moved" data-way={by > 0 ? 'up' : 'down'}>{by > 0 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}{formatNumber(Math.abs(by))}</span> : null }
const changedOf = ({ pages }: Shop, one: Phrase) => { const at = pages.find((each) => each.id === one.page)?.at; return at ? dayKey(at) : undefined }
export function Phrases({ shop, today, may }: { shop: Shop; today: string; may: boolean }) {
  const t = useT(), all = useAll('phrase'), [q, setQ] = useState(''), [only, setOnly] = useState<'' | 'due' | 'up' | 'down'>(''), names = useMemo(() => new Map(shop.pages.map((one) => [one.id, one.name])), [shop])
  if (!all.length) return <Nothing under scene="finding-nothing" title={t.noPhrases} line={t.noPhrasesLine}>{may ? <Button onClick={() => go('found', 'words', 'new')}>{t.addWords}</Button> : null}</Nothing>
  const fits = { due: (one: Phrase) => isDue(one, today, changedOf(shop, one)), up: (one: Phrase) => (movedBy(one) ?? 0) > 0, down: (one: Phrase) => (movedBy(one) ?? 0) < 0 }, front = all.filter((one) => { const at = lastOf(one)?.at; return typeof at === 'number' && at <= 10 }).length
  const part = (id: 'due' | 'up' | 'down', says: string, tone: 'warn' | 'ok' | 'crit') => { const n = all.filter(fits[id]).length; return { id, sum: n, shown: numbered(n), says, tone, go: () => setOnly(only === id ? '' : id) } }
  const some = all.filter((one) => !only || fits[only](one)).sort((a, z) => (lastOf(a)?.at ?? 999) - (lastOf(z)?.at ?? 999) || (a.words < z.words ? -1 : 1)), rows = q.trim() ? best(q.trim(), some, (one) => ({ label: one.words, more: [names.get(one.page ?? '') ?? ''] })) : some
  const columns: DeskColumn<Phrase>[] = [
    { id: 'words', header: t.phrases, sortable: true, value: (one) => one.words, cell: (one) => <span className="ws-fd-two"><b>{one.words}</b><small>{names.get(one.page ?? '') ?? t.noPage}</small></span> },
    { id: 'line', header: t.time, sortable: false, priority: 2, value: () => '', cell: (one) => <Line stands={one.stands} label={`${one.words}: ${t.time}`} /> },
    { id: 'moved', header: t.moved, sortable: true, numeric: true, priority: 2, value: (one) => movedBy(one) ?? 0, cell: (one) => <Moved by={movedBy(one)} /> },
    { id: 'at', header: t.place, sortable: true, numeric: true, phone: 'end', value: (one) => lastOf(one)?.at ?? 999, cell: (one) => <b className="ws-fd-at">{placeSays(lastOf(one)?.at)}</b> },
    { id: 'day', header: t.looked, sortable: true, priority: 3, value: (one) => lastOf(one)?.day ?? '', cell: (one) => { const last = lastOf(one); return <span className={fits.due(one) ? 'text-warn' : 'text-muted-foreground'}>{last ? day(last.day) : t.never}</span> } },
  ]
  return (
    <div className="ws-fd-part">
      <Top figure={numbered(front)} says={fill(t.onFirst, { n: numbered(all.length) })} parts={[part('up', t.up, 'ok'), part('down', t.down, 'crit'), part('due', t.due, 'warn')]} apart />
      <div className="dk-tools" role="group" aria-label={t.phrases}><SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} /></div>
      {rows.length ? <DataTable<Phrase> label={t.phrases} columns={columns} rows={rows} rowKey={(one) => one.id} columnFilters={false} state="ready" onOpen={(one) => go('found', 'words', one.id)} /> : <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" onClick={() => { setQ(''); setOnly('') }}>{t.clear}</Button>} />}
    </div>
  )
}
export function PickPage({ shop, value, onChange, disabled, empty }: { shop: Shop; value: string; onChange: (id: string) => void; disabled?: boolean; empty: string }) {
  const t = useT(), { lang } = useHouse()
  return <PickOne label={t.which} value={value} onChange={onChange} disabled={disabled} empty={empty} options={shop.pages.map((one) => ({ value: one.id, label: one.name, hint: kindSays(lang === 'vi', one.kind) }))} />
}
export function PhraseView({ one, shop, today, may }: { one: Phrase; shop: Shop; today: string; may: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), vi = lang === 'vi', phone = usePhone(), { toast } = useToast(), last = lastOf(one), [at, setAt] = useState(''), [stop, setStop] = useState<PhraseStop>(), undo = { label: t.undo, onClick: () => { box.undo() } }, all = [...one.stands].sort((a, z) => (a.day < z.day ? 1 : -1)), [whole, setWhole] = useState(false)
  const keep = (place: number | null) => { const got = stood(one, { day: today, at: place, from: 'typed', by: box.me }, today); if ('stop' in got) return setStop(got.stop); box.patch('phrase', one.id, { stands: got.stands }); setAt(''); setStop(undefined); toast({ type: 'success', title: t.kept, action: undo }) }
  const send = (event: FormEvent) => { event.preventDefault(); const n = Number(at.trim().replace(',', '.')); if (!at.trim() || !Number.isFinite(n)) return setStop('place'); keep(n) }
  return (
    <div className="ws-fd-page">
      <Top figure={last ? placeSays(last.at) : '–'} says={last ? <span className="ws-fd-since">{last.at === null ? t.notThere : `${t.place.toLowerCase()}, ${day(last.day)}`}<Moved by={movedBy(one)} /></span> : t.never} line={isDue(one, today, changedOf(shop, one)) ? t.dueLine : undefined} />
      <Line stands={one.stands} wide={phone ? 360 : 720} high={phone ? 200 : 240} large label={`${one.words}: ${t.time}`} />
      {may ? <form className="ws-fd-look" onSubmit={send}>
        <Field label={t.today} {...(stop ? { error: phraseStop(vi, stop) } : {})}>{(part) => <Input {...part} inputMode="decimal" autoComplete="off" value={at} onChange={(event) => { setAt(event.target.value); setStop(undefined) }} />}</Field>
        <Button type="submit">{t.keep}</Button><Button type="button" variant="outline" onClick={() => keep(null)}>{t.notAmong}</Button>
        <a className="ws-quiet" href={`https://www.google.com/search?q=${encodeURIComponent(one.words)}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t.lookUp}</a>
      </form> : null}
      <Field label={t.which}>{() => <PickPage shop={shop} value={one.page ?? ''} disabled={!may} empty={t.noPage} onChange={(page) => box.patch('phrase', one.id, { page: page || undefined })} />}</Field>
      {all.length ? <section className="ws-fd-sect"><h2>{t.history}</h2><ul className="ws-fd-looks">{(whole ? all : all.slice(0, 6)).map((each) => <li key={each.day}><span>{day(each.day)}</span><small>{[each.shown ? fill(t.seen, { n: numbered(each.shown) }) : '', each.taps ? fill(t.tapped, { n: numbered(each.taps) }) : ''].filter(Boolean).join(', ')}</small><b>{placeSays(each.at)}</b></li>)}</ul>{all.length > 6 && !whole ? <button type="button" className="ws-quiet" onClick={() => setWhole(true)}>{`${t.all} ${numbered(all.length)}`}</button> : null}</section> : null}
      {may ? <p><button type="button" className="ws-quiet" onClick={() => { go('found', 'words'); box.drop('phrase', one.id); toast({ type: 'success', title: t.removedWords, action: undo }) }}><Trash2 aria-hidden="true" />{t.remove}</button></p> : null}
    </div>
  )
}
export function AddWords({ shop, onDone }: { shop: Shop; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), [said, setSaid] = useState(''), [page, setPage] = useState(''), [stop, setStop] = useState<PhraseStop>()
  const add = (event: FormEvent) => {
    event.preventDefault(); const lines = [...new Map(said.split('\n').map((one) => [bareWords(one), one.replace(/\s+/g, ' ').trim()])).values()].filter(Boolean), had = box.all('phrase'), fresh = lines.filter((one) => !wrongWords(one, had)); if (!fresh.length) return setStop(wrongWords(lines[0] ?? '', had) ?? 'empty')
    box.together(() => { for (const words of fresh) box.put('phrase', { id: newId(), words, ...(page ? { page } : {}), stands: [], by: box.me, at: Date.now() }) }); onDone()
  }
  return (
    <form className="ws-fd-form" onSubmit={add}>
      <Field label={t.phrases} help={t.addWordsHint} {...(stop ? { error: phraseStop(lang === 'vi', stop) } : {})}>{(part) => <Textarea {...part} rows={4} autoFocus value={said} onChange={(event) => { setSaid(event.target.value); setStop(undefined) }} />}</Field>
      <Field label={t.which}>{() => <PickPage shop={shop} value={page} onChange={setPage} empty={t.noPage} />}</Field>
      <ActionFoot stick><Button type="submit">{t.addWords}</Button></ActionFoot>
    </form>
  )
}
/** A file of the search console: words we follow get their place for its day, and the others may be followed too. A day somebody wrote down already stays. */
export function FromFile({ shop, today, onDone }: { shop: Shop; today: string; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), had = useAll('phrase'), [got, setGot] = useState<Console>(), [wrong, setWrong] = useState(''), [on, setOn] = useState(''), [also, setAlso] = useState<string[]>([])
  const open = async (file?: File) => { if (!file) return; try { const all = await readStandings(file); setWrong(all ? '' : t.notRead); setGot(all); setAlso([]); setOn(all?.day && all.day <= today ? all.day : today) } catch { setGot(undefined); setWrong(t.broken) } }
  const { ours, others } = useMemo(() => (got ? sorted(got.all, had) : { ours: [], others: [] }), [got, had]), look = (one: { at: number | null; shown: number; taps: number }) => ({ day: on, at: one.at, from: 'file' as const, shown: one.shown, taps: one.taps, by: box.me })
  const fresh = ours.flatMap(({ id, seen }) => { const one = had.find((each) => each.id === id)!, next = stood(one, look(seen), today); return 'stop' in next || one.stands.some((each) => each.day === on) ? [] : [{ id, stands: next.stands }] }), n = fresh.length + also.length
  const bring = () => {
    box.together(() => {
      for (const one of fresh) box.patch('phrase', one.id, { stands: one.stands })
      for (const seen of others.filter((one) => also.includes(one.words))) { const page = seen.page && shop.stand ? pageAt(shop.pages, seen.page, shop.stand.langs) : undefined; box.put('phrase', { id: newId(), words: seen.words, ...(page ? { page } : {}), stands: [look(seen)], by: box.me, at: Date.now() }) }
    })
    toast({ type: 'success', title: fill(t.brought, { n: numbered(n) }), action: { label: t.undo, onClick: () => { box.undo() } } }); onDone()
  }
  return (
    <div className="ws-fd-form">
      {got ? null : <p className="ws-fd-soft">{t.fileLine}</p>}
      <label className="ws-fd-file"><FileUp aria-hidden="true" /><span>{got ? t.another : t.choose}</span><input type="file" className="sr-only" accept=".zip,.csv,.tsv,.xlsx" onChange={(event) => { void open(event.target.files?.[0]); event.target.value = '' }} /></label>
      {wrong ? <p className="ws-fd-wrong" role="alert">{wrong}</p> : null}
      {got ? <>
        <Field label={t.fileDay}>{(part) => <DateBox {...part} max={today} value={on} onChange={(event) => { if (event.target.value) setOn(event.target.value) }} />}</Field>
        <p className="ws-fd-big"><b>{fill(t.ofOurs, { n: numbered(ours.length) })}</b>{ours.length > fresh.length ? <span>{fill(t.skipped, { n: numbered(ours.length - fresh.length) })}</span> : null}</p>
        {others.length ? <fieldset className="ws-fd-others"><legend>{t.others}</legend>{others.slice(0, 20).map((one) => <label key={one.words}><input type="checkbox" checked={also.includes(one.words)} onChange={(event) => setAlso(event.target.checked ? [...also, one.words] : also.filter((each) => each !== one.words))} /><span>{one.words}</span><b>{placeSays(one.at)}</b></label>)}</fieldset> : null}
        <ActionFoot stick {...(n ? {} : { note: t.nothingNew })}><Button disabled={!n} onClick={bring} lang={lang}>{fill(t.bringDo, { n: numbered(n) })}</Button></ActionFoot>
      </> : null}
    </div>
  )
}
