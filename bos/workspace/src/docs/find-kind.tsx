// origin: siso build. Knowledge search results and quick-starts for `finds-kinds.tsx`.
import { FileText } from 'lucide-react'
import { Glyph } from '../base/glyph.tsx'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { findDocs } from './passages.ts'
import { makeDoc } from './pages.ts'

export const docsFinds = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => findDocs(box, words).map(({ doc, line, worth, at }) => ({
    id: doc.id,
    title: doc.title,
    line,
    icon: <Glyph icon={doc.icon} />,
    href: to('docs', doc.id),
    worth,
    at,
  })),
  starts: [{ id: 'doc', label: t('New note', 'Ghi chú mới'), icon: <FileText />, run: (box) => to('docs', makeDoc(box, { only: [box.me] }).id) }],
})
