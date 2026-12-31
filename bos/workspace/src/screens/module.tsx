// origin: siso build. Navigation entry for Screens.
import { PanelsTopLeft } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const screens = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'screens',
  label: t('Screens', 'Màn hình'),
  icon: <PanelsTopLeft />,
  page: late(() => import('./screens.tsx')),
  bleed: true,
  asks: askIn(lang, 'screens'),
})
