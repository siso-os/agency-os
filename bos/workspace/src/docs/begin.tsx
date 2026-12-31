// origin: siso build. Where a page starts: a few templates under an empty one, all of them on a page of their own.
import { Plus } from 'lucide-react'
import { useBox, useHouse } from '../base/box.ts'
import type { Doc } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { Ground, Head } from '../base/parts.tsx'
import { count, go, to, words } from '../base/words.ts'
import { makeDoc } from './pages.ts'
import { beginFrom, newFrom } from './start.ts'
import { TEMPLATES, inLang, type Template } from './templates.ts'

const useT = words(
  { title: 'New page', line: 'template|templates', blank: 'Blank page', all: 'All of them', start: 'Start from', every: 'Every day', project: 'Projects', customer: 'Customers', people: 'People', house: 'Running the place', handbook: 'A whole handbook', pages: 'page|pages', more: 'more' },
  { title: 'Trang mới', line: 'mẫu', blank: 'Trang trống', all: 'Tất cả', start: 'Bắt đầu từ', every: 'Hằng ngày', project: 'Dự án', customer: 'Khách hàng', people: 'Nhân sự', house: 'Vận hành', handbook: 'Cả một cuốn sổ tay', pages: 'trang', more: 'mẫu nữa' },
)
const FIRST = ['meeting', 'plan', 'how', 'decision', 'proposal'], first = FIRST.flatMap((id) => TEMPLATES.filter((one) => one.id === id)), GROUPS = [...new Set(TEMPLATES.map((one) => one.group))]

/** Under a page nobody has written on yet. */
export function Begin({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const box = useBox(), { lang } = useHouse(), t = useT()
  return <div className="ws-begin"><h2>{t.start}</h2><div>{first.map((one) => <button key={one.id} type="button" onClick={() => { beginFrom(box, doc, one, lang); onDone() }}><Glyph icon={one.icon} size={18} tile /><span>{inLang(one, lang)[0]}<small>{inLang(one, lang)[1]}</small></span></button>)}<a href={to('docs', 'new')}><Glyph icon="Layers:neutral" size={18} tile /><span>{t.all}<small>{TEMPLATES.length - first.length} {t.more}</small></span></a></div></div>
}
function Card({ one }: { one: Template }) {
  const box = useBox(), { lang } = useHouse(), t = useT(), [name, line] = inLang(one, lang)
  return <button type="button" onClick={() => go('docs', newFrom(box, one, lang).id)}><Ground cover={one.cover} icon={one.icon ?? 'FileText'} deep /><Glyph icon={one.icon} size={16} tile /><b>{name}</b><small>{line}</small>{one.inside ? <em>{count(one.inside.length + 1, t.pages)}</em> : null}</button>
}
const Blank = () => { const box = useBox(), t = useT(); return <button type="button" onClick={() => go('docs', makeDoc(box).id)}><span className="ws-ground"><Plus aria-hidden="true" /></span><b>{t.blank}</b></button> }
/** The row on the first page of Docs. */
export function Starts() {
  const t = useT(), book = TEMPLATES.find((one) => one.inside)!
  return <section className="ws-block"><h2>{t.start}<a href={to('docs', 'new')}>{t.all}</a></h2><div className="ws-starts"><Blank />{[book, ...first].map((one) => <Card key={one.id} one={one} />)}</div></section>
}
export default function Every() {
  const t = useT()
  return (
    <div className="ws-sheet">
      <Head title={t.title} line={count(TEMPLATES.length, t.line)} />
      {[...GROUPS].sort((a, z) => Number(z === 'handbook') - Number(a === 'handbook')).map((group, n) => <section key={group} className="ws-block"><h2>{t[group]}</h2><div className="ws-starts">{n ? null : <Blank />}{TEMPLATES.filter((one) => one.group === group).map((one) => <Card key={one.id} one={one} />)}</div></section>)}
    </div>
  )
}
