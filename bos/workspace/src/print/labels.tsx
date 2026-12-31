// origin: siso build. Labels from a table: which rows, on which sheet or roll, and what stands on each. What is shown is what is printed.
import { useMemo, useState } from 'react'
import { ArrowLeft, Download, Printer, Search } from 'lucide-react'
import { formatNumber, Select, StateNotice } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, useOne } from '../base/box.ts'
import type { Table } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Do } from '../base/do.tsx'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import { late } from '../base/late.ts'
import { before, goBack } from '../base/turn.ts'
import { to, words } from '../base/words.ts'
import { ownStuff, STUFF, type Own, type Stuff } from './labels.ts'
import { BATCH, chosenFor, codeFields, labelsOf, lastUsed, lineFields, PAGE, PIECE, priceFields, thingsIn, type Chosen, type Thing } from './onto.ts'
import { linesFor, writeTags } from '../goods-prices/tags.ts'
import { askedFor, MOST_OF, pickedIn, pricedIn } from './picked.ts'
import { setsLabels } from '../roles/rights.ts'

const Preview = late(() => import('./labels-shown.tsx'))
const useT = words(
  { back: 'Back', title: 'Labels', print: 'Print', save: 'Save PDF', gone: 'This is not here any more.', empty: 'Nothing here to label yet', on: 'Sheet or roll', last: 'Used last', a4: 'Sheets, A4', letter: 'Sheets, US Letter', roll: 'Label printer, one at a time', own: 'A size of your own', wide: 'Width, mm', tall: 'Height, mm', left: 'From the left, mm', top: 'From the top, mm', gapX: 'Between, across, mm', gapY: 'Between, down, mm', paper: 'Paper', wrong: 'No label of this size fits on the paper.', what: 'What stands on it', price: 'Price', batch: 'Batch', until: 'Best before', code: 'Code', none: 'No code', ofBatch: 'Batch number', ofPiece: 'Number of each piece', ofPage: 'Link to its page', look: 'Looks like', auto: 'What suits it', bars: 'Bars', square: 'Square', from: 'First free label on the sheet', which: 'Which, and how many', one: 'One each', all: 'As many as there are', clear: 'None', find: 'Find', here: 'here', more: '{n} more. Find them by name.', many: 'How many of {name}', most: 'Only the first {n} go into one file. Print the rest after them.', labels: 'labels', label: 'label', pages: 'sheets', page: 'sheet', edges: 'Print the edges too, for a trial on plain paper' },
  { back: 'Quay lại', title: 'Nhãn', print: 'In', save: 'Lưu PDF', gone: 'Mục này không còn nữa.', empty: 'Chưa có gì để in nhãn', on: 'Tờ hoặc cuộn nhãn', last: 'Dùng gần đây', a4: 'Tờ A4', letter: 'Tờ US Letter', roll: 'Máy in nhãn, từng cái một', own: 'Kích thước riêng', wide: 'Rộng, mm', tall: 'Cao, mm', left: 'Cách lề trái, mm', top: 'Cách lề trên, mm', gapX: 'Khe ngang, mm', gapY: 'Khe dọc, mm', paper: 'Giấy', wrong: 'Không có nhãn nào cỡ này vừa tờ giấy.', what: 'Trên nhãn có', price: 'Giá', batch: 'Lô', until: 'Dùng trước', code: 'Mã', none: 'Không có mã', ofBatch: 'Số lô', ofPiece: 'Số riêng từng chiếc', ofPage: 'Liên kết đến trang', look: 'Kiểu mã', auto: 'Tự chọn', bars: 'Mã vạch', square: 'Mã vuông', from: 'Nhãn trống đầu tiên trên tờ', which: 'Mục nào, bao nhiêu nhãn', one: 'Mỗi mục một', all: 'Theo số đang có', clear: 'Bỏ hết', find: 'Tìm', here: 'đang có', more: 'Còn {n} mục. Tìm theo tên.', many: 'Số nhãn của {name}', most: 'Một tệp chỉ chứa {n} nhãn đầu. Hãy in phần còn lại sau.', labels: 'nhãn', label: 'nhãn', pages: 'tờ', page: 'tờ', edges: 'In cả viền nhãn, để thử trên giấy thường' },
)
const MOST = 40, LARGEST = 5_000
const OWN: Own = { on: 'roll', wide: 60, tall: 40, left: 5, top: 10, gapX: 0, gapY: 0 }

export default function LabelsPage({ table: id, picked }: { table: string; /** Which rows, and how many of each (`picked.ts`). */ picked?: string }) {
  const t = useT(), table = useOne('table', id)
  return table ? <Labels key={`${id}/${picked ?? ''}`} table={table} {...(picked ? { picked } : {})} /> : <NotHere title={t.gone} back={['tables']} backLabel={t.back} />
}
function Labels({ table, picked }: { table: Table; picked?: string }) {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), rows = useAll('row'), trips = useAll('trip'), also = useMemo(() => askedFor(picked ?? ''), [picked]), things = useMemo(() => thingsIn(box, table, undefined, also), [box, table, rows, trips, also])
  const [wish, setWish] = useState(() => { const all = chosenFor(box, table, things, house.paper?.size === 'Letter' ? '5160' : 'L7160'), asks = picked === undefined ? undefined : pricedIn(picked); return asks && priceFields(table).some((one) => one.id === asks) ? { ...all, price: asks } : all }), [first, setFrom] = useState(1), used = lastUsed(box, table), sized = wish.own ?? OWN, keep = (part: Partial<typeof wish>) => setWish({ ...wish, ...part })
  const [asked, setAsked] = useState(''), [edges, setEdges] = useState(false), [begun] = useState(() => (picked === undefined ? undefined : pickedIn(picked, things))), [many, setMany] = useState<Record<string, number>>(() => begun ?? Object.fromEntries(things.slice(0, 500).map((one) => [one.id, 1])))
  const stuff: Stuff | undefined = wish.on === 'own' ? ownStuff(sized) : STUFF.find((one) => one.id === wish.on) ?? STUFF[0], place = stuff ? stuff.across * stuff.down : 1, from = Math.min(place, Math.max(1, first)) - 1
  const page = `${location.origin}${location.pathname}`, way = (row: string) => `${page}${to('tables', table.id, 'row', row)}`, every = useMemo(() => labelsOf(box, table, things, many, wish, house.lang, way), [box, table, things, many, wish, house.lang, page]), labels = useMemo(() => every.slice(0, LARGEST), [every])
  const sheets = stuff ? Math.ceil((labels.length + (stuff.on === 'roll' ? 0 : from)) / place) : 0, how = { look: wish.look, from, ...(edges ? { edges } : {}) }, ready = !!stuff && labels.length > 0
  // The page may have stood open since yesterday: names and prices are read anew at the press, and what was put on paper is written down as it stood there.
  const file = async (as: 'save' | 'print') => {
    const here = await import('./here.ts'), now = box.one('table', table.id) ?? table, fresh = thingsIn(box, now, undefined, also), out = labelsOf(box, now, fresh, many, wish, house.lang, way).slice(0, LARGEST); if (!out.length) return
    let left = LARGEST; const some = fresh.map((one) => { const n = Math.min(left, Math.max(0, Math.floor(many[one.id] ?? 0))); left -= n; return { row: one.row.id, n } }), tags = me.access === 'guest' ? null : linesFor(box, now, wish.price, some)
    keepIt(); await here.labelsOut(out, stuff!, how, { title: `${table.name}, ${t.title.toLowerCase()}`, by: house.name, lang: house.lang }, as)
    if (tags && wish.price) writeTags(box, now, wish.price, tags)
  }
  /** What was printed is how the business prints them from now on. Somebody who may not set that prints as they like, once. */
  const keepIt = () => {
    const { labels: had } = table, now: Chosen = { ...wish, on: stuff!.id, used: [stuff!.id, ...(had?.used ?? []).filter((one) => one !== stuff!.id)].slice(0, 4), at: had?.at ?? 0 }
    if (setsLabels(box, me, table.id) && !same(now, had)) box.quietly(() => box.patch('table', table.id, { labels: { ...now, at: Date.now() } }))
  }
  const pick = (all: Thing[], n: (one: Thing) => number) => setMany(Object.fromEntries(all.map((one) => [one.id, n(one)]).filter(([, one]) => one)))
  const found = [...things].sort((a, z) => Number(!!begun?.[z.id]) - Number(!!begun?.[a.id])).filter((one) => fold(`${one.name} ${one.batch ?? ''}`).includes(fold(asked))), counted = things.some((one) => one.here !== undefined), batches = things.some((one) => one.batch), dates = things.some((one) => one.until), pieces = things.some((one) => one.pieces?.length), prices = priceFields(table), own = (part: Partial<Own>) => keep({ own: { ...sized, ...part } })
  const had = used.flatMap((id) => STUFF.find((one) => one.id === id) ?? []), home = box.one('row', picked) ? to('tables', table.id, 'row', picked) : to('tables', table.id)
  if (!things.length) return <div className="ws-print"><header><a data-up="" className="ws-quiet" href={to('tables', table.id)}><ArrowLeft aria-hidden="true" />{t.back}</a></header><StateNotice kind="empty" title={t.empty} /></div>
  return (
    <div className="ws-print">
      <header data-wide="">
        <a data-up="" className="ws-quiet" href={home} onClick={(event) => { if (before()) { event.preventDefault(); goBack(home) } }}><ArrowLeft aria-hidden="true" />{t.back}</a>
        <div>
          <button type="button" className="ws-quiet" disabled={!ready} onClick={() => void file('print')}><Printer aria-hidden="true" /><span>{t.print}</span></button>
          <Do icon={<Download aria-hidden="true" />} label={t.save} disabled={!ready} onClick={() => void file('save')} />
        </div>
      </header>
      <div className="ws-print-labels">
        <form onSubmit={(event) => event.preventDefault()}>
          <h1>{t.title}</h1>
          <label>{t.on}<Select className="ws-box" value={wish.on} onChange={(event) => keep({ on: event.target.value })}>
            {used.length ? <optgroup label={t.last}>{used.map((id) => (id === 'own' ? <option key={id} value={id}>{t.own}: {near(sized.wide)} × {near(sized.tall)} mm</option> : had.filter((one) => one.id === id).map(sort)))}</optgroup> : null}
            {([['A4', t.a4], ['Letter', t.letter], ['roll', t.roll]] as const).map(([on, label]) => <optgroup key={on} label={label}>{STUFF.filter((one) => one.on === on && !had.includes(one)).map(sort)}</optgroup>)}
            {used.includes('own') ? null : <option value="own">{t.own}</option>}</Select></label>
          {wish.on === 'own' ? <div className="ws-print-own">
            <label data-all="">{t.paper}<Select className="ws-box" value={sized.on} onChange={(event) => own({ on: event.target.value as Own['on'] })}><option value="roll">{t.roll}</option><option value="A4">A4</option><option value="Letter">US Letter</option></Select></label>
            {(['wide', 'tall', ...(sized.on === 'roll' ? [] : ['left', 'top', 'gapX', 'gapY'] as const)] as const).map((one) => <label key={one}>{t[one]}<input className="ws-box" type="number" inputMode="decimal" min={0} max={400} step="0.1" value={sized[one]} onChange={(event) => own({ [one]: Number(event.target.value) })} /></label>)}
            {stuff ? null : <p data-bad="">{t.wrong}</p>}
          </div> : null}
          {stuff && stuff.on !== 'roll' ? <label data-line="">{t.from}<input className="ws-box" type="number" inputMode="numeric" min={1} max={place} value={first} onChange={(event) => setFrom(Number(event.target.value) || 1)} /></label> : null}
          <fieldset><legend>{t.what}</legend>
            <div className="ws-print-ticks">
              {prices.map((one) => <Tick key={one.id} on={wish.price === one.id} label={prices.length > 1 ? one.name : t.price} set={(on) => keep({ price: on ? one.id : undefined })} />)}
              {batches ? <Tick on={wish.batch} label={t.batch} set={(on) => keep({ batch: on })} /> : null}
              {dates ? <Tick on={wish.until} label={t.until} set={(on) => keep({ until: on })} /> : null}
              {lineFields(table).slice(0, 12).map((one) => <Tick key={one.id} on={wish.lines.includes(one.id)} label={one.name} set={(on) => keep({ lines: on ? [...wish.lines, one.id] : wish.lines.filter((id) => id !== one.id) })} />)}
            </div>
          </fieldset>
          <label>{t.code}<Select className="ws-box" value={wish.code ?? ''} onChange={(event) => keep({ code: event.target.value || undefined })}>
            <option value="">{t.none}</option>{codeFields(table).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}{batches ? <option value={BATCH}>{t.ofBatch}</option> : null}{pieces ? <option value={PIECE}>{t.ofPiece}</option> : null}<option value={PAGE}>{t.ofPage}</option></Select></label>
          {wish.code && wish.code !== PAGE ? <div className="ws-two" role="radiogroup" aria-label={t.look}>{(['auto', 'bars', 'qr'] as const).map((one) => <button key={one} type="button" role="radio" aria-checked={wish.look === one} aria-pressed={wish.look === one} onClick={() => keep({ look: one })}>{one === 'auto' ? t.auto : one === 'bars' ? t.bars : t.square}</button>)}</div> : null}
          <fieldset><legend>{t.which}</legend>
            <div className="ws-print-quick"><button type="button" className="ws-quiet" onClick={() => pick(things, () => 1)}>{t.one}</button>{counted ? <button type="button" className="ws-quiet" onClick={() => pick(things, (one) => one.here ?? 0)}>{t.all}</button> : null}<button type="button" className="ws-quiet" onClick={() => setMany({})}>{t.clear}</button></div>
            {things.length > 8 ? <label className="ws-print-find"><Search aria-hidden="true" /><input type="search" value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => setAsked(event.target.value)} /></label> : null}
            <ul className="ws-print-rows">{found.slice(0, MOST).map((one) => <li key={one.id} data-none={many[one.id] ? undefined : ''}><label><span><b>{one.name}</b>{one.batch || one.here !== undefined ? <small>{[one.batch, one.here === undefined ? '' : `${formatNumber(one.here)} ${t.here}`].filter(Boolean).join(' · ')}</small> : null}</span><input className="ws-box" type="number" inputMode="numeric" min={0} max={MOST_OF} aria-label={t.many.replace('{name}', [one.name, one.batch].filter(Boolean).join(' '))} value={many[one.id] ?? 0} onChange={(event) => setMany({ ...many, [one.id]: Math.min(MOST_OF, Math.max(0, Math.floor(Number(event.target.value) || 0))) })} /></label></li>)}</ul>
            {found.length > MOST ? <p>{t.more.replace('{n}', formatNumber(found.length - MOST))}</p> : null}
          </fieldset>
          <Tick on={edges} label={t.edges} set={setEdges} />
        </form>
        <section aria-label={t.title}>
          <p className="ws-print-sum"><b>{formatNumber(labels.length)}</b> {labels.length === 1 ? t.label : t.labels}{stuff && stuff.on !== 'roll' && labels.length ? <>, <b>{formatNumber(sheets)}</b> {sheets === 1 ? t.page : t.pages}</> : null}</p>
          {every.length > LARGEST ? <p className="ws-print-note" data-bad="">{t.most.replace('{n}', formatNumber(LARGEST))}</p> : null}
          {ready ? <Preview labels={labels} stuff={stuff} how={how} name={t.title} /> : null}
        </section>
      </div>
    </div>
  )
}
const sort = (one: Stuff) => <option key={one.id} value={one.id}>{one.on === 'roll' ? one.name : `${one.name}: ${one.across * one.down} × ${size(one)}`}</option>
const near = (n: number) => formatNumber(Math.round(n * 10) / 10), size = (one: Stuff) => `${near(one.wide)} × ${near(one.tall)} mm`
function Tick({ on, label, set }: { on: boolean; label: string; set: (on: boolean) => void }) { return <label className="ws-print-tick"><input type="checkbox" checked={on} onChange={(event) => set(event.target.checked)} /><span>{label}</span></label> }
