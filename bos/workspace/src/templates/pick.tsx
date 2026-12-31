// origin: siso build. Where a new table starts: empty, from a sheet, or from a set of linked tables somebody has already thought through.
import { useRef, useState, type CSSProperties } from 'react'
import { Plus, Search, Store, Upload, X } from 'lucide-react'
import { useHouse } from '../base/box.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import type { Tone } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { count, fold, to, words } from '../base/words.ts'
import { LISTED, type Listed } from './list.ts'
import { tryId } from './make.ts'
import { saidIn } from './trial.tsx'

const useT = words(
  { whole: 'A whole business', title: 'New table', line: 'template|templates', empty: 'Empty table', sheet: 'Bring in a sheet', find: 'What do you keep track of?', clear: 'Clear', tables: 'table|tables', none: 'Nothing here is called that' },
  { whole: 'Cả một mô hình', title: 'Bảng mới', line: 'mẫu', empty: 'Bảng trống', sheet: 'Nhập từ tệp', find: 'Bạn cần theo dõi điều gì?', clear: 'Xoá', tables: 'bảng', none: 'Không có mẫu nào tên như vậy' },
)
const useNames = words(
  { customers: 'Customers', work: 'Work', people: 'People', money: 'Money', stock: 'Stock', places: 'Places', food: 'Food', care: 'Care', learning: 'Learning', rules: 'Rules and safety', making: 'Making things', marketing: 'Marketing', events: 'Events', trade: 'Vehicles' },
  { customers: 'Khách hàng', work: 'Công việc', people: 'Nhân sự', money: 'Tiền', stock: 'Kho', places: 'Địa điểm', food: 'Ăn uống', care: 'Y tế', learning: 'Học tập', rules: 'Quy định và an toàn', making: 'Sản xuất', marketing: 'Tiếp thị', events: 'Sự kiện', trade: 'Xe cộ' },
)
const GROUPS = [...new Set(LISTED.map((one) => one.group))]

export default function Pick({ onEmpty, onSheet }: { onEmpty: () => void; onSheet: (file?: File) => void }) {
  const t = useT(), { lang } = useHouse(), [asked, setAsked] = useState(''), page = useRef<HTMLDivElement>(null), names: Partial<Record<string, string>> = useNames(), wanted = fold(asked.trim()).split(/\s+/).filter(Boolean)
  const found = LISTED.filter((one) => { const text = fold([one.name, one.about, ...one.vi, names[one.group], ...one.tables].join(' ')); return wanted.every((word) => text.includes(word)) })
  const jump = (group: string) => page.current?.querySelector(`[data-group="${group}"]`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <div className="ws-sheet ws-kept" ref={page}>
      <Head title={t.title} line={count(LISTED.length, t.line)}><a className="ws-quiet" href={to('begin')}><Store aria-hidden="true" />{t.whole}</a><label className="ws-quiet"><Upload aria-hidden="true" />{t.sheet}<input type="file" accept=".xlsx,.csv,.tsv,.txt,text/csv" className="sr-only" onChange={(event) => { onSheet(event.target.files?.[0]); event.target.value = '' }} /></label><button type="button" className="ws-quiet" onClick={onEmpty}><Plus aria-hidden="true" />{t.empty}</button></Head>
      <div className="ws-kept-find">
        <label className="ws-search"><Search aria-hidden="true" /><input value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => setAsked(event.target.value)} />{asked ? <button type="button" aria-label={t.clear} onClick={() => setAsked('')}><X aria-hidden="true" /></button> : null}</label>
        {wanted.length ? null : <nav>{GROUPS.map((group) => <button key={group} type="button" onClick={() => jump(group)}>{names[group]}</button>)}</nav>}
      </div>
      {found.length ? GROUPS.map((group) => { const some = found.filter((one) => one.group === group); return some.length ? <section key={group} data-group={group}><h2>{names[group]}</h2><div className="ws-table-cards">{some.map((one) => <Card key={one.id} one={one} name={saidIn(one, lang)} about={lang === 'vi' ? one.vi[1] : one.about} tables={count(one.tables.length, t.tables)} />)}</div></section> : null }) : <Nothing scene="finding-nothing" title={t.none} under><button type="button" className="ws-quiet" onClick={() => setAsked('')}>{t.clear}</button></Nothing>}
    </div>
  )
}
function Card({ one, name, about, tables }: { one: Listed; name: string; about: string; tables: string }) {
  return <a href={to('tables', tryId(one.id))}><Mini of={one.mini} icon={one.icon} /><span><Glyph icon={one.icon} size={18} tile /><b>{name}</b><small>{tables}</small></span><p>{about}</p></a>
}
/** The template held far away: its own colours, in the shape it is mostly looked at in. */
function Mini({ of: [kind, ...cols], icon }: { of: Listed['mini']; icon: string }) {
  const tones = cols.flatMap(([tone, n]) => Array.from({ length: Math.min(n, 6) }, () => tone as Tone)), own = icon.split(':')[1] as Tone, seed = [...icon].reduce((n, letter) => n + letter.charCodeAt(0), cols.length), wide = (n: number) => ({ '--w': `${46 + ((seed + n * 23) % 50)}%` }) as CSSProperties, tone = (n: number) => TONE[tones[(n * 5 + seed) % (tones.length || 1)] ?? own]
  if (kind === 'board') return <span className="ws-mini" aria-hidden="true">{cols.map(([name, n], at) => <i key={at} style={TONE[name as Tone]}>{Array.from({ length: Math.min(n, 7) }, (_, row) => <b key={row} style={wide(row + at)} />)}</i>)}</span>
  if (kind === 'calendar') return <span className="ws-mini ws-mini-days" aria-hidden="true">{Array.from({ length: 28 }, (_, day) => <i key={day}>{(day * 7 + seed) % 5 < 2 ? <b style={tone(day)} /> : null}{(day * 3 + seed) % 11 === 0 ? <b style={tone(day + 3)} /> : null}</i>)}</span>
  if (kind === 'diary') return <span className="ws-mini" aria-hidden="true">{[3, 2, 4].map((many, at) => <i key={at} style={tone(at)}>{Array.from({ length: many }, (_, row) => <b key={row} style={{ blockSize: `${10 + ((seed + at * 5 + row * 3) % 3) * 5}%` }} />)}</i>)}</span>
  if (kind === 'timeline') return <span className="ws-mini ws-mini-line" aria-hidden="true">{Array.from({ length: 6 }, (_, row) => <b key={row} style={{ ...tone(row), marginInlineStart: `${(row * 13 + seed * 3) % 22 + row * 7}%`, inlineSize: `${26 + (seed * (row + 3)) % 26}%` }} />)}</span>
  return <span className="ws-mini ws-mini-rows" aria-hidden="true">{Array.from({ length: 6 }, (_, row) => <i key={row}><b style={wide(row)} /><b style={wide(row + 4)} /><b style={tone(row)} /></i>)}</span>
}
