// origin: siso build. Navigation entry for Making.
import { Hammer } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const makingModule = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'making',
  label: t('Making', 'Sản xuất'),
  icon: <Hammer />,
  page: late(() => import('./making.tsx')),
  bleed: true,
})
