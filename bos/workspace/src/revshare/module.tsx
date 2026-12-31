// origin: siso build. The module row of Revenue share.
import { ChartPie } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const revshare = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'revshare',
  label: t('Revenue share', 'Chia doanh thu'),
  icon: <ChartPie />,
  page: late(() => import('./revshare.tsx')),
  bleed: true,
  deep: ([at]) => (!at || at === 'sales' || at === 'rates' ? 0 : 1),
})
