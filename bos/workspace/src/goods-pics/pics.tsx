// origin: a partner's screen, taken over as code and drawn in our own hand.
// The pictures of the products, in Files: which product has no good one yet, every picture found by any word, and one shelf a product, where a picture is
// brought, put on the product, replaced and taken home.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpToLine, Download, History, ImagePlus, MinusCircle, Package, RefreshCw, Store, Trash2 } from 'lucide-react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu, Sheet, type MoreItem } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { isOn } from '../own/block.ts'
import { OWN } from '../own/find.ts'
import { pageOn } from '../roles/api.ts'
import { Top } from '../base/list.tsx'
import type { Kept } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { count, go, to, when } from '../base/words.ts'
import { sizeWords } from '../files/use-kept.ts'
import { fill } from '../store/words.ts'
import { setValue } from '../fields/values.ts'
import { Bar } from '../base/page-bar.tsx'
import { says, textIn, type Thing } from '../goods/list.ts'
import { kindsOf, kindSays } from '../goods/kinds.ts'
import { needOf } from '../goods/look.ts'
import { FINE, bringBack, byRef, findPics, isPic, picLack, refOf, shelfOf, takeDown, takeName, versionsOf, type Put } from './pics.ts'
import { MOST_RAW, bringPic, bringVersion, downloadPicsZip, takeHome } from './pics-bring.ts'
import { collectPicsForZip, picsZipName } from './pics-zip.ts'
import { usePicsT } from './pics-words.ts'
import { Picture } from '../base/picture.tsx'
import { NoPicture } from './shrink.ts'
import { plainCodeOf } from '../goods/table.tsx'
import { useMayChange, useThings } from '../goods/use.ts'
import '../goods/left.css'
import './pics.css'

const STEP = 60
const across = (one: Kept) => (one.wide && one.high ? `${one.wide} × ${one.high}` : '')
export default function Pics({ id }: { id?: string }) {
  const all = useThings(), one = id ? all.find((each) => each.id === id) : undefined, t = usePicsT()
  if (id && !one) return <NotHere title={t.gone} back={['files', 'products']} backLabel={t.title} />
  return one ? <One key={one.id} one={one} siblings={kindsOf(all, one)} /> : <Every all={all} />
}

function Every({ all }: { all: Thing[] }) {
  const box = useBox(), house = useHouse(), mayRow = useMayChange(), files = useAll('file'), t = usePicsT(), { toast } = useToast(), [tab, setTab] = useState<'lacks' | 'all'>(), [words, setWords] = useState(''), [most, setMost] = useState(STEP), [picked, setPicked] = useState<string[]>([]), [zipping, setZipping] = useState(false)
  const sold = useMemo(() => all.filter((one) => one.table.sell!.picture), [all]), known = useMemo(() => byRef(files), [files]), byId = useMemo(() => new Map(sold.map((one) => [one.id, one])), [sold]), lacking = useMemo(() => sold.flatMap((one) => { const why = picLack(one, known); return why ? [{ one, why }] : [] }), [sold, known]), every = useMemo(() => findPics(files, byId, ''), [files, byId])
  const now = tab ?? (lacking.length ? 'lacks' : 'all'), some = now === 'lacks' ? lacking.filter(({ one }) => says(one, words)) : [], found = useMemo(() => (now === 'all' ? findPics(files, byId, words).sort((a, z) => z.at - a.at) : []), [now, files, byId, words]), n = now === 'lacks' ? some.length : found.length
  const canShopPhotos = isOn(house, 'haravan') && pageOn(box, 'haravan', undefined, OWN) && (sold.length ? sold.some((one) => mayRow(one.table, one.row, one.table.sell!.picture!)) : box.all('table').some((tb) => !!tb.sell?.picture && mayRow(tb, undefined, tb.sell.picture)))
  const whose = (one: Kept) => one.shows!.flatMap((id) => byId.get(id) ?? [])[0], turn = (next: () => void) => { next(); setMost(STEP) }
  const visibleIds = now === 'lacks' ? some.slice(0, most).flatMap(({ one }) => (one.pictures.length ? [one.id] : [])) : [...new Set(found.slice(0, most).flatMap((one) => { const its = whose(one); return its && its.pictures.length ? [its.id] : [] }))]
  const pickedSet = new Set(picked), toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  const pickVisible = () => setPicked((cur) => [...new Set([...cur, ...visibleIds])])
  const zipOfThing = (each: Thing) => { const colour = each.table.sell?.options?.map((fid) => textIn(each.table, each.row, fid)).find((v) => v.trim().length > 0); return { ...each, ...(colour ? { colour } : {}) } }
  const runZip = async () => {
    const chosen = picked.flatMap((id) => byId.get(id) ?? []).map(zipOfThing), planned = collectPicsForZip(chosen, files)
    if (!planned.length) { toast({ type: 'info', title: t.zipNone }); return }
    setZipping(true)
    try {
      const { count: done, skipped } = await downloadPicsZip(box, planned, picsZipName(chosen))
      if (!done) toast({ type: 'error', title: t.zipNone })
      else toast({ type: skipped ? 'info' : 'success', title: fill(skipped ? t.zipSkip : t.zipDone, { n: formatNumber(done), skip: formatNumber(skipped) }) })
    } finally { setZipping(false) }
  }
  return (
    <div className="ws-sheet gd-page">
      <Bar title={t.title} say={t.more} back={{ at: ['files'], label: t.back }} />
      {sold.length ? <Top figure={formatNumber(lacking.length || sold.length)} says={lacking.length ? fill(t.says, { n: formatNumber(sold.length) }) : t.every} /> : null}
      <div className="gi-tools">
        <SegmentedControl label={t.title} value={now} onValueChange={(next) => turn(() => setTab(next as 'all'))} options={[{ value: 'lacks', label: t.lacks, accessory: <span className="gd-n">{formatNumber(lacking.length)}</span> }, { value: 'all', label: t.all, accessory: <span className="gd-n">{formatNumber(every.length)}</span> }]} />
        <SearchInput label={t.find} placeholder={t.find} value={words} onValueChange={(next) => turn(() => setWords(next))} />
        {canShopPhotos ? <a className="ws-quiet" href={to('haravan', 'photos')}><Store aria-hidden="true" />{t.shopPhotos}</a> : null}
      </div>
      {visibleIds.length || picked.length ? (
        <div className="gi-zipbar">
          {visibleIds.length ? <Button size="sm" variant="outline" disabled={zipping} onClick={pickVisible}>{t.pickAll}</Button> : null}
          {picked.length ? <span>{fill(t.pickedCount, { n: formatNumber(picked.length) })}</span> : null}
          {picked.length ? <Button size="sm" disabled={zipping} onClick={() => void runZip()}><Download aria-hidden="true" />{zipping ? t.zipBusy : fill(t.zipPicked, { n: formatNumber(picked.length) })}</Button> : null}
          {picked.length ? <Button size="sm" variant="ghost" disabled={zipping} onClick={() => setPicked([])}>{t.clearPick}</Button> : null}
        </div>
      ) : null}
      {!n ? <StateNotice kind="empty" title={words ? t.nothing : now === 'lacks' ? t.fine : t.empty} />
        : now === 'lacks' ? <ul className="gl-shelf">{some.slice(0, most).map(({ one, why }, at) => { const first = known.get(one.pictures[0] ?? ''); return <li key={one.id}>{one.pictures.length ? <label className="gi-pick"><input type="checkbox" aria-label={fill(t.pickOne, { name: one.name })} checked={pickedSet.has(one.id)} onChange={() => toggle(one.id)} /></label> : null}<Picture src={one.pictures[0]} soon={at < 12} className="gd-pic-row" /><button type="button" className="gl-of" onClick={() => go('files', 'products', one.id)}><span>{one.name}</span><small>{plainCodeOf(one)}</small></button><span className="gl-end"><b>{why === 'few' ? fill(t.few, { n: formatNumber((one.table.sell!.photos ?? 1) - one.pictures.length) }) : t[why]}{why === 'small' && first ? ` · ${across(first)}` : ''}</b></span></li> })}</ul>
          : <ul className="gi-grid">{found.slice(0, most).map((one, at) => { const its = whose(one); return <li key={one.id}><a href={to('files', its ? 'products' : one.id, its?.id ?? '')}><Picture src={refOf(one)} soon={at < 12} /></a><span className="gi-says">{its && its.pictures.length ? <label className="gi-pick"><input type="checkbox" aria-label={fill(t.pickOne, { name: its.name })} checked={pickedSet.has(its.id)} onChange={() => toggle(its.id)} /></label> : null}<span><b>{its?.name ?? one.name}</b><small>{[across(one), one.version ? fill(t.version, { n: one.version.n }) : ''].filter(Boolean).join(' · ')}</small></span></span></li> })}</ul>}
      {n > most ? <Button className="gi-rest" variant="outline" onClick={() => setMost(most + STEP)}>{fill(t.rest, { n: formatNumber(Math.min(STEP, n - most)) })}</Button> : null}
    </div>
  )
}

function One({ one, siblings }: { one: Thing; siblings: Thing[] }) {
  const box = useBox(), files = useAll('file'), t = usePicsT(), { toast } = useToast(), mayRow = useMayChange(), { on, beside } = useMemo(() => shelfOf(one, files), [one, files]), [over, setOver] = useState(false), [busy, setBusy] = useState(false), [seen, setSeen] = useState<string>(), input = useRef<HTMLInputElement>(null), next = useRef<HTMLInputElement>(null), swaps = useRef<Kept>(undefined)
  const field = one.table.sell!.picture!, can = mayRow(one.table, one.row, field), may = (row: Thing['row'], of: string) => { const table = box.one('table', row.table); return !!table && mayRow(table, row, of) }, shown = files.find((each) => each.id === seen), back = { label: t.undo, onClick: () => { box.undo() } }
  // The best of what lies here, offered where the product has none, or one too small to look at closely.
  const lack = picLack(one, byRef(files)), ready = beside[0], better = can && !!ready && (lack === 'none' || (lack === 'small' && Math.min(ready.wide ?? 0, ready.high ?? 0) >= FINE))
  const keep = (refs: string[], say: string) => { setValue(box, one.row, field, refs.length > 1 ? refs : refs[0]); toast({ type: 'success', title: say, action: back }) }
  const wrong = (file: File, error: unknown) => toast({ type: 'error', title: file.name, description: error instanceof NoPicture ? t[error.why] : t.away })
  const work = async (some: readonly File[], run: (file: File) => Promise<Put>) => {
    if (!box.source.keepFile) { toast({ type: 'error', title: t.noHome }); return }
    setBusy(true); let fresh = 0
    try {
      // One after the other: a phone has room for one large picture at a time.
      for (const file of some) {
        if (file.size > MOST_RAW) { toast({ type: 'error', title: file.name, description: t.big }); continue }
        try { const { how, file: now } = await run(file); if (how === 'new') fresh += 1; else toast({ type: how === 'there' ? 'info' : 'success', title: fill(t[`did_${how}`], { name: now.name }) }) } catch (error) { wrong(file, error) }
      }
    } finally { setBusy(false) }
    if (fresh) toast({ type: 'success', title: count(fresh, t.did_new) })
  }
  const bring = (list: FileList | null) => { const some = [...(list ?? [])]; if (some.length) void work(some, (file) => bringPic(box, file, one.id)) }
  const [zipping, setZipping] = useState(false)
  const home = async (file: Kept, n?: number) => { if (!(await takeHome(box, file, takeName(file, one, n)))) toast({ type: 'error', title: t.noTake }) }
  const homeAll = async () => {
    const colour = one.table.sell?.options?.map((fid) => one.row.values[fid]).find((v): v is string => typeof v === 'string' && v.trim().length > 0)
    const packed = { ...one, ...(colour ? { colour } : {}) }
    const planned = collectPicsForZip([packed], files)
    if (!planned.length) { toast({ type: 'info', title: t.zipNone }); return }
    setZipping(true)
    try {
      const { count: done, skipped } = await downloadPicsZip(box, planned, picsZipName([packed]))
      if (!done) toast({ type: 'error', title: t.zipNone })
      else toast({ type: skipped ? 'info' : 'success', title: fill(skipped ? t.zipSkip : t.zipDone, { n: formatNumber(done), skip: formatNumber(skipped) }) })
    } finally { setZipping(false) }
  }
  const menu = (file: Kept | undefined, ref: string, n: number, there: boolean): MoreItem[] => [
    ...(can && there && n > 1 ? [{ id: 'first', label: t.first, icon: <ArrowUpToLine aria-hidden="true" />, onSelect: () => keep([ref, ...one.pictures.filter((each) => each !== ref)], t.did_on) }] : []),
    ...(can && !there ? [{ id: 'use', label: t.use, icon: <ImagePlus aria-hidden="true" />, onSelect: () => keep([...one.pictures, ref], t.did_on) }] : []),
    ...(file ? [{ id: 'take', label: t.take, icon: <Download aria-hidden="true" />, onSelect: () => void home(file, n) }, { id: 'next', label: t.next, icon: <RefreshCw aria-hidden="true" />, onSelect: () => { swaps.current = file; next.current?.click() } }] : []),
    ...(file?.version ? [{ id: 'versions', label: t.versions, icon: <History aria-hidden="true" />, onSelect: () => setSeen(file.id) }] : []),
    ...(can && there ? [{ id: 'off', label: t.off, icon: <MinusCircle aria-hidden="true" />, onSelect: () => keep(one.pictures.filter((each) => each !== ref), t.did_off), separated: true }] : []),
    ...(file && !there ? [{ id: 'bin', label: t.bin, icon: <Trash2 aria-hidden="true" />, onSelect: () => { box.together(() => takeDown(box, file, one.id)); toast({ type: 'success', title: t.did_bin, action: back }) }, separated: true }] : []),
  ]
  const tile = (ref: string, file: Kept | undefined, n: number, there: boolean, extra?: ReactNode) => { const items = menu(file, ref, n, there), need = needOf(file, there && n === 1 ? [...on.slice(1).map((each) => each.file), ...beside] : []); return <li key={ref}><Picture src={ref} name={`${one.name}, ${fill(t.photo, { n })}`} soon={n < 9} /><span className="gi-says"><span><b>{file?.name ?? fill(t.photo, { n })}</b><small>{file ? [across(file), sizeWords(file.size), file.version ? fill(t.version, { n: file.version.n }) : ''].filter(Boolean).join(' · ') : null}</small></span>{items.length ? <MoreMenu label={`${t.more}: ${fill(t.photo, { n })}`} items={items} /> : null}</span>{need ? <p className="gi-need">{fill(t[`need_${need}`], { n: formatNumber(Math.min(file?.wide ?? 0, file?.high ?? 0)), fine: formatNumber(FINE) })}</p> : null}{extra}</li> }
  return (
    <div className="ws-sheet gd-page gi-page" data-over={over || undefined} onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true) } }} onDragLeave={(event) => { if (event.target === event.currentTarget) setOver(false) }} onDrop={(event) => { event.preventDefault(); setOver(false); bring(event.dataTransfer.files) }}>
      <Bar title={t.title} say={t.more} back={{ at: ['files', 'products'], label: t.every_one }} act={{ label: t.add, icon: <ImagePlus aria-hidden="true" />, run: () => input.current?.click(), off: busy }} more={[{ id: 'product', label: t.product, icon: <Package aria-hidden="true" />, onSelect: () => go('goods', one.id) }, ...(on.length ? [{ id: 'zip', label: t.zipAll, icon: <Download aria-hidden="true" />, onSelect: () => void homeAll() }] : [])]} />
      <h1 className="gi-name">{one.name}</h1>
      {siblings.length > 1 ? <div className="gl-switch">{siblings.map((each) => <Button key={each.id} size="sm" variant={each.id === one.id ? 'default' : 'outline'} onClick={() => go('files', 'products', each.id)}>{kindSays(each, siblings)}</Button>)}</div> : null}
      <input ref={input} type="file" accept="image/*" multiple hidden aria-label={t.add} onChange={(event) => { bring(event.target.files); event.target.value = '' }} />
      <input ref={next} type="file" accept="image/*" hidden aria-label={t.next} onChange={(event) => { const file = event.target.files?.[0], was = swaps.current; if (file && was) void work([file], (each) => bringVersion(box, was, each, may)); event.target.value = '' }} />
      {busy ? <p className="gi-busy" role="status">{t.busy}</p> : null}
      {on.length ? <section className="gi-part"><div className="gi-part-head"><h2>{t.on}</h2><Button size="sm" variant="outline" disabled={zipping} onClick={() => void homeAll()}><Download aria-hidden="true" />{zipping ? t.zipBusy : t.zipAll}</Button></div><ul className="gi-grid">{on.map(({ ref, file }, n) => tile(ref, file, n + 1, true))}</ul></section> : null}
      {beside.length ? <section className="gi-part"><h2>{t.beside}</h2><ul className="gi-grid">{beside.map((file, n) => tile(refOf(file), file, on.length + n + 1, false, !n && better ? <Button size="sm" onClick={() => keep([refOf(file), ...one.pictures], t.did_on)}>{on.length ? t.first : t.use}</Button> : undefined))}</ul></section> : null}
      {on.length || beside.length ? null : <StateNotice kind="empty" title={t.empty} why={t.emptyWhy} />}
      <Sheet open={!!shown} onClose={() => setSeen(undefined)} title={t.versions} description={one.name}>{shown ? <ul className="gi-list">{versionsOf(files.filter(isPic), shown).map((file) => <li key={file.id}><Picture src={refOf(file)} className="gd-pic-row" /><span><b>{fill(t.version, { n: file.version?.n ?? 1 })}</b><small>{[file.version?.old ? '' : t.now, when(file.at), across(file)].filter(Boolean).join(' · ')}</small></span><MoreMenu label={`${t.more}: ${fill(t.version, { n: file.version?.n ?? 1 })}`} items={[{ id: 'take', label: t.take, icon: <Download aria-hidden="true" />, onSelect: () => void home(file) }, ...(file.version?.old ? [{ id: 'again', label: t.again, icon: <History aria-hidden="true" />, onSelect: () => { bringBack(box, file, may); setSeen(file.id); toast({ type: 'success', title: t.did_back, action: back }) } }] : [])]} /></li>)}</ul> : null}</Sheet>
    </div>
  )
}
