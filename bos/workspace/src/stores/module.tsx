// origin: own build. Navigation entry for Stores.
import { askIn } from '../asks-late.ts'
import { Store } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

export const storesModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'stores',
  mark: 'stores', asks: askIn(lang, 'stores'),
  label: t('Stores', 'Cửa hàng'),
  icon: <Store />,
  page: late(() => import('./stores.tsx')),
  bleed: true,
})
