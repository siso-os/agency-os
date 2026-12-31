// origin: siso build. The module row of Day report: menu, page and asks.
import { ClipboardList } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const daily = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'daily',
  label: t('Day report', 'Báo cáo ngày'),
  short: t('Report', 'Báo cáo'),
  icon: <ClipboardList />,
  page: late(() => import('./daily.tsx')),
  deep: ([at, who]) => Number(at !== 'all' && !!who),
  bleed: true,
  asks: askIn(lang, 'daily'),
})
