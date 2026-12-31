// origin: own build. Navigation entry for News.
import { Newspaper } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const briefingnewsModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'briefingnews',
  label: t('News', 'Tin tức'),
  icon: <Newspaper />,
  page: late(() => import('./briefingnews.tsx')),
  bleed: true,
})
