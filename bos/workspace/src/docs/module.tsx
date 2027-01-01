// origin: siso build. Docs page module row for `pages.tsx`.
import { BookOpen } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const docsModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'docs',
  data: ['doc', 'remark', 'past', 'amend', 'row', 'file'],
  label: t('Knowledge', 'Kiến thức'),
  short: t('Knowledge', 'Kiến thức'),
  icon: <BookOpen />,
  instead: 'ways',
  page: late(() => import('./docs.tsx')),
  bleed: true,
  asks: askIn(lang, 'docs'),
})
