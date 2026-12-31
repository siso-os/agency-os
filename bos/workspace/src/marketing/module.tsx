// origin: siso build. Marketing page module row for `pages.tsx`.
import { Target } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const marketingModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'marketing',
  label: t('Marketing', 'Marketing'),
  icon: <Target />,
  page: late(() => import('./lead.tsx')),
  bleed: true,
})
