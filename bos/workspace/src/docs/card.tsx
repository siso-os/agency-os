// origin: siso build. A page as a card: its cover, its name and who wrote on it last.
import { Who } from '../agents/face.tsx'
import { usePeople } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Doc } from '../base/model.ts'
import { Ground } from '../base/parts.tsx'
import { to, when, words } from '../base/words.ts'

const useT = words({ untitled: 'Untitled' }, { untitled: 'Chưa đặt tên' })
export function DocCard({ doc, line }: { doc: Doc; line?: string }) {
  const t = useT(), by = usePeople().get(doc.by)
  return <a className="ws-card" href={to('docs', doc.id)}><Ground cover={doc.cover} icon={doc.icon ?? 'FileText'} at={doc.coverAt} deep /><Glyph icon={doc.icon} size={18} tile /><b>{doc.title || t.untitled}</b>{line ? <p>{line}</p> : null}<small>{by ? <Who person={by} size={18} /> : null}{when(doc.at)}</small></a>
}
