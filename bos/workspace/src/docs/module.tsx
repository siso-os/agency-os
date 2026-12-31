// origin: siso build. Docs page module row for `pages.tsx`.
import { FileText } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const docsModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'docs',
  data: ['doc', 'remark', 'past', 'amend', 'row'],
  label: t('Docs', 'Tài liệu'),
  icon: <FileText />,
  page: late(() => import('./docs.tsx')),
  bleed: true,
  asks: askIn(lang, 'docs'),
})
