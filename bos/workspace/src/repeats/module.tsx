// origin: siso build. Navigation entry for Repeating bills.
import { Repeat } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const repeats = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'repeats',
  label: t('Repeating bills', 'Hoá đơn định kỳ'),
  icon: <Repeat />,
  page: late(() => import('./repeats.tsx')),
  bleed: true,
  asks: askIn(lang, 'repeats'),
})
