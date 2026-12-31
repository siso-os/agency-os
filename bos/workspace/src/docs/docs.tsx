// origin: siso build. The docs module: the tree beside whatever is open, and every page as a card when none is.
import { useState, type DragEvent } from 'react'
import { FileUp, Undo2 } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { late } from '../base/late.ts'
import { useAll, useBox } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { Head } from '../base/parts.tsx'
import { go, when, words } from '../base/words.ts'
import { DocPage } from './doc.tsx'
import { fetchDoc } from './pages.ts'
import { Tree } from './tree.tsx'
import type { Visit } from './passages.ts'
import { Wall } from './wall.tsx'
import './docs.css'

const New = late(() => import('./begin.tsx')), Versions = late(() => import('./versions.tsx')), WRITING = /\.(md|markdown|txt|html?|docx)$/i
const useT = words(
  { thrown: 'Thrown away', thrownLine: 'Pages stay here until you put them back.', none: 'Nothing is thrown away.', back: 'Put back', untitled: 'Untitled', drop: 'Let go to make a page of it', cannot: 'That file could not be read. Markdown, Word, HTML and plain text can.' },
  { thrown: 'Thùng rác', thrownLine: 'Trang ở đây cho đến khi bạn khôi phục.', none: 'Thùng rác trống.', back: 'Khôi phục', untitled: 'Chưa đặt tên', drop: 'Thả ra để tạo trang', cannot: 'Không đọc được tệp này. Dùng Markdown, Word, HTML hoặc văn bản thường.' },
)
export default function Docs({ path: [id, what] }: { path: string[] }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [drawn, setDrawn] = useState<string | null>(null), [over, setOver] = useState(false), at = id ?? '', inPage = id && id !== 'bin' && id !== 'new' ? id : null
  const [visit] = useState<Visit>(() => ({ query: '', top: 0, list: 0 }))
  const take = async (files: File[]) => {
    const { bring, canBring } = await import('./bring.ts'), good = files.filter(canBring)
    if (!good.length) return void (files.length && toast({ type: 'error', title: t.cannot }))
    try { const [first] = await bring(box, good, inPage); if (first) go('docs', first.id) } catch { toast({ type: 'error', title: t.cannot }) }
  }
  // A picture dropped on a page is the editor's; a file with writing in it becomes a page.
  const writing = (event: DragEvent) => [...event.dataTransfer.items].some((one) => one.kind === 'file' && !/^(image|video|audio)\//.test(one.type))
  return (
    <div className="ws-docs" data-tree={drawn === at ? 'open' : undefined} data-over={over || undefined} onDragOver={(event) => { if (writing(event)) { event.preventDefault(); setOver(true) } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false) }} onDropCapture={(event) => { setOver(false); const files = [...event.dataTransfer.files]; if (files.some((one) => WRITING.test(one.name))) { event.preventDefault(); event.stopPropagation(); void take(files) } }}>
      <Tree current={id ?? null} /><button type="button" className="ws-veil" tabIndex={-1} aria-hidden="true" onClick={() => setDrawn(null)} />
      {id === 'bin' ? <Bin /> : id === 'new' ? <New /> : id && what === 'versions' ? <Versions key={id} id={id} /> : id ? <DocPage passage={visit.selected === id ? visit.passage : undefined} id={id} onTree={() => setDrawn(at)} /> : <Wall visit={visit} onTree={() => setDrawn(at)} onBring={(files) => void take(files)} />}
      {over ? <div className="ws-letgo" aria-hidden="true"><FileUp /><b>{t.drop}</b></div> : null}
    </div>
  )
}
function Bin() {
  const box = useBox(), t = useT(), docs = useAll('doc').filter((one) => one.bin && !box.one('doc', one.parent)?.bin).sort((a, z) => z.bin! - a.bin!)
  return <div className="ws-sheet"><Head title={t.thrown} line={docs.length ? t.thrownLine : t.none} /><ul className="ws-lines">{docs.map((one) => <li key={one.id}><Glyph icon={one.icon} size={18} tile /><b>{one.title || t.untitled}</b><small>{when(one.bin!)}</small><button type="button" className="ws-quiet" onClick={() => { fetchDoc(box, one.id); go('docs', one.id) }}><Undo2 aria-hidden="true" />{t.back}</button></li>)}</ul></div>
}
