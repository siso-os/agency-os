// origin: siso build. Numbers page module row for `pages.tsx`.
import { ChartNoAxesCombined } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const tabbed = (...tabs: string[]) => ([first, ...more]: string[]) => (!first || tabs.includes(first) ? 0 : 1 + more.length)

export const numbersModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'numbers',
  label: t('Reports', 'Báo cáo'),
  icon: <ChartNoAxesCombined />,
  page: late(() => import('./numbers.tsx')),
  deep: tabbed('board', 'wall'),
  bleed: true,
})
