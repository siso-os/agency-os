// origin: siso build. The first page of a business with nothing in it yet asks what it is: its website, one of a few that stand ready, or an empty start.
import { ArrowRight, FileText, Package, Table2, Upload } from 'lucide-react'
import { PagePicture } from '../base/art.tsx'
import { useBox } from '../base/box.ts'
import { go, to, words } from '../base/words.ts'
import { makeDoc } from '../docs/pages.ts'
import { CustomizeMark } from '../dress/index.ts'
import { useHas } from '../modules.tsx'
import { AskWebsite } from '../website/ask.tsx'
import { READY } from './list.ts'
import { ReadyCard } from './card.tsx'

const useT = words(
  { ask: 'What is your business?', near: 'Start from one like yours', all: 'All of them', empty: 'Or start with nothing', page: 'A page', table: 'A table', goods: 'Your products', file: 'A file you have' },
  { ask: 'Bạn kinh doanh gì?', near: 'Bắt đầu từ mẫu gần giống', all: 'Xem tất cả', empty: 'Hoặc bắt đầu từ trang trống', page: 'Một trang', table: 'Một bảng', goods: 'Sản phẩm của bạn', file: 'Tệp bạn đã có' },
)
export default function BeginHere() {
  const t = useT(), box = useBox(), has = useHas()
  return (
    <div className="ws-trade-here">
      <header><div><h1>{t.ask}</h1><CustomizeMark /></div><AskWebsite bare /></header>
      <section aria-labelledby="ws-near"><h2 id="ws-near">{t.near}<a href={to('begin')}>{t.all}<ArrowRight aria-hidden="true" /></a></h2><div className="ws-trade-wall">{READY.slice(0, 8).map((one) => <ReadyCard key={one.id} one={one} />)}</div></section>
      <section aria-labelledby="ws-nothing"><h2 id="ws-nothing">{t.empty}</h2>
        <p>{has('goods') ? <a href={to('goods')}><PagePicture id="goods" icon={<Package aria-hidden="true" />} size={28} />{t.goods}</a> : null}{has('files') ? <a href={to('files')}><PagePicture id="files" icon={<Upload aria-hidden="true" />} size={28} />{t.file}</a> : null}{has('tables') ? <a href={to('tables')}><PagePicture id="tables" icon={<Table2 aria-hidden="true" />} size={28} />{t.table}</a> : null}{has('docs') ? <button type="button" onClick={() => go('docs', makeDoc(box).id)}><PagePicture id="docs" icon={<FileText aria-hidden="true" />} size={28} />{t.page}</button> : null}</p></section>
    </div>
  )
}
