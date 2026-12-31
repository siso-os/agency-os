// origin: siso build. The module row of Post views.
import { Eye } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const postViews = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'post-views',
  label: t('Post views', 'Lượt xem bài'),
  icon: <Eye />,
  page: late(() => import('./post-views.tsx')),
  bleed: true,
  deep: () => 0,
})
